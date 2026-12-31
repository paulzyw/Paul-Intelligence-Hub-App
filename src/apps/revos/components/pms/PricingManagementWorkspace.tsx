import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copy,
  FileCheck2,
  Globe,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X
} from 'lucide-react';
import {
  approvePricingVersionBackend,
  archivePricingVersionBackend,
  createPricingVersionBackend,
  deleteDraftVersionBackend,
  getPmsAdminDataBackend,
  initializeDraftScaffoldBackend,
  invalidatePublicCacheBackend,
  mutatePricingConfigBackend,
  publishPricingVersionBackend,
  reconcilePmsSourceDataBackend,
  restoreVersionAsDraftBackend,
  revertVersionToDraftBackend,
  syncMissingCatalogPresentationsBackend,
  updateGovernanceSettingsBackend,
  validatePricingVersionBackend,
  withdrawPricingPublicationBackend,
  type PmsAdminOverviewData,
  type PmsGovernanceSettings,
  type ReconciliationReportResult,
  type ValidationReportResult
} from '../../services/pmsAdminService';
import { PmsEnterpriseUoamsPanel } from './PmsEnterpriseUoamsPanel';
import { PmsCopyBenefitsContentPanel } from './PmsCopyBenefitsContentPanel';
import { PmsEfmeReconciliationPreviewPanel } from './PmsEfmeReconciliationPreviewPanel';
import { PmsOffersMonetaryPanel } from './PmsOffersMonetaryPanel';
import { PmsOverviewHistoryPanel } from './PmsOverviewHistoryPanel';
import {
  PmsReconciliationStatusBadge,
  PmsValidationStatusBadge,
  PmsVersionStatusBadge
} from './PmsTypesAndBadges';
import { PmsValidationGovernanceAuditPanel } from './PmsValidationGovernanceAuditPanel';
import {
  ApproveVersionModal,
  CreateVersionModal,
  PublishVersionModal,
  WithdrawPublicationModal
} from './PmsWorkflowModals';

type PmsSubTab = 'overview' | 'offers' | 'enterprise' | 'copy' | 'efme' | 'validation';

interface PricingManagementWorkspaceProps {
  onPricingUpdated?: () => void;
}

export const PricingManagementWorkspace: React.FC<PricingManagementWorkspaceProps> = ({
  onPricingUpdated
}) => {
  const [data, setData] = useState<PmsAdminOverviewData | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<PmsSubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const [lastValidationReport, setLastValidationReport] = useState<ValidationReportResult | null>(null);
  const [lastReconcileReport, setLastReconcileReport] = useState<ReconciliationReportResult | null>(null);

  const [createModalSourceId, setCreateModalSourceId] = useState<string | null | undefined>(undefined);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);

  const loadWorkspace = useCallback(async (targetVersionId?: string | null) => {
    setLoading(true);
    setBannerError(null);
    try {
      const res = await getPmsAdminDataBackend(targetVersionId, true);
      setData(res);
      setSelectedVersionId(res.selected_version_id);
    } catch (err: any) {
      setBannerError(err?.message || 'Unable to load Pricing Management workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace(null);
  }, [loadWorkspace]);

  const handleSelectVersion = async (versionId: string) => {
    setLastValidationReport(null);
    setLastReconcileReport(null);
    await loadWorkspace(versionId);
  };

  const runActionWithResult = async (
    fn: () => Promise<string | void>,
    refreshVersionId?: string | null
  ): Promise<boolean> => {
    setBusyAction(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const msg = await fn();
      if (msg) setBannerSuccess(msg);
      await loadWorkspace(refreshVersionId !== undefined ? refreshVersionId : selectedVersionId);
      if (onPricingUpdated) onPricingUpdated();
      return true;
    } catch (err: any) {
      setBannerError(err?.message || 'PMS operation failed.');
      return false;
    } finally {
      setBusyAction(false);
    }
  };

  const runAction = async (
    fn: () => Promise<string | void>,
    refreshVersionId?: string | null
  ): Promise<void> => {
    await runActionWithResult(fn, refreshVersionId);
  };

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-8 text-center space-y-2">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-sm font-semibold text-text-primary">Loading RevOS Pricing Management System...</p>
        <p className="text-xs text-text-secondary">
          Synchronizing governed pricing versions, EFME role limits, and UOAMS enterprise capabilities.
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-bg-surface p-8 text-center space-y-3">
        <AlertTriangle size={24} className="text-rose-500 mx-auto" />
        <h3 className="text-sm font-bold text-text-primary">Failed to Initialize Pricing Management</h3>
        <p className="text-xs text-text-secondary max-w-md mx-auto">
          {bannerError || 'Verify your active Super Admin session and Supabase Edge Function deployment.'}
        </p>
        <button
          type="button"
          onClick={() => void loadWorkspace(null)}
          className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const perms = new Set(data.granted_permissions || []);
  const hasPerm = (code: string) => perms.has(code);

  const bundle = data.selected_bundle;
  const version = bundle?.version || null;
  const isEditable = Boolean(version && (version.status === 'DRAFT' || version.status === 'VALIDATED'));

  const activePublishedVer = data.active_publication
    ? data.versions.find((v) => v.id === data.active_publication?.pricing_version_id) || null
    : null;

  const canCreateDraft = hasPerm('pms.create_version');
  const canEditDraft = hasPerm('pms.edit_draft');
  const canEditOffers = canEditDraft;
  const canEditCopy = canEditDraft;
  const canManageFaqs = hasPerm('pms.manage_content');
  const canEditEnterprise = canEditDraft;
  const canReconcile = hasPerm('pms.reconcile');
  const canValidate = hasPerm('pms.validate');
  const canApprove = hasPerm('pms.approve');
  const canPublish = hasPerm('pms.publish');
  const canWithdraw = hasPerm('pms.withdraw');
  const canViewAudit = hasPerm('pms.view_audit');
  const canConfigureGov = hasPerm('pms.manage_settings');

  const revisionGuard = version?.revision_number;
  const liveFreeEnt = data.live_efme.entitlements.find((e) => e.id === 'ENT-010');
  const rawLiveFreeDays = liveFreeEnt?.role_values?.free_user?.value_numeric;
  const liveFreeValidityDays =
    rawLiveFreeDays !== null &&
    rawLiveFreeDays !== undefined &&
    Number.isFinite(Number(rawLiveFreeDays)) &&
    Number(rawLiveFreeDays) >= 1
      ? Math.round(Number(rawLiveFreeDays))
      : null;

  return (
    <>
    <div className="space-y-5">
      {/* Top Workspace Control Header */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-text-primary">RevOS Pricing Management System</h2>
              {activePublishedVer ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold">
                  <Globe size={12} />
                  <span>Live Publication: {activePublishedVer.version_code}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] font-semibold">
                  <AlertTriangle size={12} />
                  <span>No Active Public Publication</span>
                </span>
              )}
            </div>
            <p className="text-xs text-text-secondary">
              Central authority for RevOS commercial offers, USD/multi-currency rates, plan messaging, and live EFME/UOAMS alignment.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading || busyAction}
              onClick={() => void loadWorkspace(selectedVersionId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            {canCreateDraft && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setCreateModalSourceId(selectedVersionId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Copy size={13} />
                <span>Clone / New Draft</span>
              </button>
            )}
            {canWithdraw && data.active_publication && activePublishedVer && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setWithdrawModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/15"
              >
                <Ban size={13} />
                <span>Withdraw Live</span>
              </button>
            )}
          </div>
        </div>

        {/* Version Selector & Lifecycle Workflow Actions */}
        {version && (
          <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={version.id}
                onChange={(e) => void handleSelectVersion(e.target.value)}
                disabled={loading || busyAction}
                className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs font-mono font-semibold text-text-primary focus:outline-none focus:border-accent"
              >
                {data.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.version_code} — {v.version_name} ({v.status})
                  </option>
                ))}
              </select>
              <PmsVersionStatusBadge status={version.status} />
              <PmsValidationStatusBadge status={version.validation_status} />
              <PmsReconciliationStatusBadge status={version.reconciliation_status} />
              <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                rev #{version.revision_number}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canValidate && (version.status === 'DRAFT' || version.status === 'VALIDATED') && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    void runAction(async () => {
                      const rep = await validatePricingVersionBackend(version.id, 'PRE_APPROVAL');
                      setLastValidationReport(rep);
                      setLastReconcileReport((rep as any).reconciliation || null);
                      return rep.validation_status === 'PASSED'
                        ? `Validation passed for ${version.version_code}.`
                        : `Validation flagged ${rep.summary.errors} blocking error(s).`;
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-600 dark:text-sky-400 text-xs font-semibold hover:bg-sky-500/15 disabled:opacity-50"
                >
                  <ShieldCheck size={13} />
                  <span>Validate Draft</span>
                </button>
              )}

              {canApprove && version.status === 'VALIDATED' && version.validation_status === 'PASSED' && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setApproveModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-semibold hover:bg-indigo-500/15 disabled:opacity-50"
                >
                  <FileCheck2 size={13} />
                  <span>Approve</span>
                </button>
              )}

              {canPublish && (version.status === 'APPROVED' || version.status === 'SCHEDULED') && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setPublishModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 size={13} />
                  <span>Publish / Schedule</span>
                </button>
              )}

              {canEditDraft && ['VALIDATED', 'APPROVED', 'SCHEDULED'].includes(version.status) && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    void runAction(async () => {
                      await revertVersionToDraftBackend(version.id, 'Reopened for editing from PMS Console.');
                      return `Version ${version.version_code} reverted to DRAFT.`;
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-50"
                >
                  <RotateCcw size={13} />
                  <span>Reopen Draft</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Feedback Banners */}
      {bannerError && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-600 dark:text-rose-400">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button type="button" onClick={() => setBannerError(null)} className="p-1">
            <X size={14} />
          </button>
        </div>
      )}

      {bannerSuccess && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-700 dark:text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{bannerSuccess}</span>
          </div>
          <button type="button" onClick={() => setBannerSuccess(null)} className="p-1">
            <X size={14} />
          </button>
        </div>
      )}

      {/* 6 Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {(
          [
            { id: 'overview', label: 'Overview & History' },
            { id: 'offers', label: 'Offers & Monetary Rules' },
            { id: 'enterprise', label: 'Enterprise & UOAMS' },
            { id: 'copy', label: 'Copy, Benefits & FAQ' },
            { id: 'efme', label: 'EFME Sync & Preview' },
            { id: 'validation', label: 'Validation, Policy & Audit' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeSubTab === tab.id
                ? 'bg-accent text-slate-950'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-Tab Views */}
      {activeSubTab === 'overview' && (
        <PmsOverviewHistoryPanel
          versions={data.versions}
          accountPlans={data.account_plans}
          activePublication={data.active_publication}
          selectedVersionId={selectedVersionId}
          selectedBundle={bundle}
          busyAction={busyAction}
          canCreate={canCreateDraft}
          canDelete={canEditDraft}
          canArchive={canEditDraft}
          canRestore={canCreateDraft}
          onSelectVersion={(id) => void handleSelectVersion(id)}
          onOpenCreateModal={(cloneFromId) => setCreateModalSourceId(cloneFromId ?? null)}
          onJumpToTab={(tab) => setActiveSubTab(tab)}
          onDeleteDraft={(vId, vCode, vStatus) =>
            runAction(async () => {
              await deleteDraftVersionBackend(vId);
              return vStatus === 'SUPERSEDED'
                ? `Superseded version "${vCode}" permanently deleted.`
                : `Draft "${vCode}" deleted.`;
            }, vId === selectedVersionId ? null : selectedVersionId)
          }
          onArchiveVersion={(vId, vCode) =>
            runAction(async () => {
              await archivePricingVersionBackend(vId, 'Archived via PMS Console.');
              return `Version "${vCode}" archived.`;
            })
          }
          onRestoreAsDraft={(vId, vCode) =>
            runAction(async () => {
              const res = await restoreVersionAsDraftBackend({ pricing_version_id: vId });
              setSelectedVersionId(res.version.id);
              return `Restored "${vCode}" into draft "${res.version.version_code}".`;
            })
          }
        />
      )}

      {bundle && version && activeSubTab === 'offers' && (
        <PmsOffersMonetaryPanel
          version={version}
          accountPlans={data.account_plans}
          planConfigs={bundle.plan_configs}
          offers={bundle.offers}
          isEditable={isEditable}
          canEdit={canEditOffers}
          busyAction={busyAction}
          liveFreeValidityDays={liveFreeValidityDays}
          onInitializeScaffold={() =>
            runAction(async () => {
              const res = await initializeDraftScaffoldBackend(version.id);
              const s = res.scaffold_summary;
              return `Initialized ${s.added_plan_configs} plan(s), ${s.added_offers} offer(s), and ${s.added_feature_ids.length} feature row(s).`;
            })
          }
          onSaveOffer={(offerId, patch) =>
            runAction(async () => {
              await mutatePricingConfigBackend({
                pricing_version_id: version.id,
                expected_revision_number: revisionGuard,
                entity_type: 'PRICE_OFFER',
                operation: 'UPDATE',
                entity_id: offerId,
                data: patch
              });
              return 'Commercial pricing offer saved.';
            })
          }
        />
      )}

      {bundle && version && activeSubTab === 'enterprise' && (
        <PmsEnterpriseUoamsPanel
          version={version}
          accountPlans={data.account_plans}
          enterpriseConfig={bundle.enterprise_config}
          capabilities={bundle.enterprise_capabilities}
          liveUoams={data.live_uoams}
          isEditable={isEditable}
          canEdit={canEditEnterprise}
          busyAction={busyAction}
          onSaveEnterpriseConfig={(id, patch) =>
            runAction(async () => {
              await mutatePricingConfigBackend({
                pricing_version_id: version.id,
                expected_revision_number: revisionGuard,
                entity_type: 'ENTERPRISE_PRICING',
                operation: 'UPDATE',
                entity_id: id,
                data: patch
              });
              return 'Enterprise per-seat configuration saved.';
            })
          }
          onSaveCapability={(op, id, payloadData) =>
            runActionWithResult(async () => {
              await mutatePricingConfigBackend({
                pricing_version_id: version.id,
                expected_revision_number: revisionGuard,
                entity_type: 'ORG_CAPABILITY',
                operation: op,
                entity_id: id,
                data: payloadData
              });
              return `Enterprise capability ${op.toLowerCase()}d.`;
            })
          }
        />
      )}

      {bundle && version && activeSubTab === 'copy' && (
        <PmsCopyBenefitsContentPanel
          version={version}
          accountPlans={data.account_plans}
          planConfigs={bundle.plan_configs}
          benefitProfiles={bundle.benefit_profiles}
          pageContents={bundle.page_contents}
          isEditable={isEditable}
          canEditCopy={canEditCopy}
          canManageFaqs={canManageFaqs}
          busyAction={busyAction}
          liveFreeValidityDays={liveFreeValidityDays}
          onSavePlanConfig={(id, patch) =>
            runAction(async () => {
              await mutatePricingConfigBackend({
                pricing_version_id: version.id,
                expected_revision_number: revisionGuard,
                entity_type: 'PLAN_PRESENTATION',
                operation: 'UPDATE',
                entity_id: id,
                data: patch
              });
              return 'Plan display metadata and CTA saved.';
            })
          }
          onSaveBenefit={(op, id, payloadData) =>
            runActionWithResult(async () => {
              await mutatePricingConfigBackend({
                pricing_version_id: version.id,
                expected_revision_number: revisionGuard,
                entity_type: 'BENEFIT_PROFILE',
                operation: op,
                entity_id: id,
                data: payloadData
              });
              return `Plan benefit ${op.toLowerCase()}d.`;
            })
          }
          onSavePageContent={(op, id, payloadData) =>
            runActionWithResult(async () => {
              await mutatePricingConfigBackend({
                pricing_version_id: version.id,
                expected_revision_number: revisionGuard,
                entity_type: 'PAGE_CONTENT',
                operation: op,
                entity_id: id,
                data: payloadData
              });
              return `Public content block ${op.toLowerCase()}d.`;
            })
          }
        />
      )}

      {bundle && version && activeSubTab === 'efme' && (
        <PmsEfmeReconciliationPreviewPanel
          bundle={bundle}
          accountPlans={data.account_plans}
          liveEfme={data.live_efme}
          lastReconcileReport={lastReconcileReport}
          isEditable={isEditable}
          canEdit={canEditCopy}
          canReconcile={canReconcile}
          busyAction={busyAction}
          onRunReconcile={(scope) =>
            runAction(async () => {
              const rep = await reconcilePmsSourceDataBackend(version.id, scope);
              setLastReconcileReport(rep);
              return `Source reconciliation (${scope}) completed with status ${rep.reconciliation_status}.`;
            })
          }
          onSyncMissingCatalog={() =>
            runAction(async () => {
              const res = await syncMissingCatalogPresentationsBackend(version.id);
              if (canReconcile) {
                const rep = await reconcilePmsSourceDataBackend(version.id, 'ALL');
                setLastReconcileReport(rep);
              } else {
                setLastReconcileReport(null);
              }
              const s = res.sync_summary;
              return `Synced ${s.added_feature_ids.length} missing feature(s) and ${s.added_entitlement_ids.length} entitlement(s).`;
            })
          }
          onUpdateFeaturePresentation={(id, payloadData) =>
            runAction(async () => {
              await mutatePricingConfigBackend({
                pricing_version_id: version.id,
                expected_revision_number: revisionGuard,
                entity_type: 'FEATURE_PRESENTATION',
                operation: 'UPDATE',
                entity_id: id,
                data: payloadData
              });
              return 'Feature matrix presentation updated.';
            })
          }
          onUpdateEntitlementPresentation={(id, payloadData) =>
            runAction(async () => {
              await mutatePricingConfigBackend({
                pricing_version_id: version.id,
                expected_revision_number: revisionGuard,
                entity_type: 'ENTITLEMENT_PRESENTATION',
                operation: 'UPDATE',
                entity_id: id,
                data: payloadData
              });
              return 'Entitlement display rule updated.';
            })
          }
        />
      )}

      {bundle && version && activeSubTab === 'validation' && (
        <PmsValidationGovernanceAuditPanel
          version={version}
          governanceSettings={data.governance_settings}
          validationReport={lastValidationReport}
          canValidate={canValidate}
          canEditGovernance={canConfigureGov}
          canViewAudit={canViewAudit}
          canInvalidateCache={canPublish}
          busyAction={busyAction}
          onRunValidation={() =>
            runAction(async () => {
              const rep = await validatePricingVersionBackend(version.id, 'PRE_APPROVAL');
              setLastValidationReport(rep);
              setLastReconcileReport((rep as any).reconciliation || null);
              return rep.validation_status === 'PASSED'
                ? 'Validation passed cleanly.'
                : `Validation completed with ${rep.summary.errors} blocking error(s).`;
            })
          }
          onSaveGovernance={(patch: Partial<PmsGovernanceSettings>) =>
            runAction(async () => {
              await updateGovernanceSettingsBackend(patch);
              return 'PMS governance settings saved.';
            })
          }
          onInvalidateCache={() =>
            runAction(async () => {
              await invalidatePublicCacheBackend();
              return 'Public pricing cache invalidated.';
            })
          }
        />
      )}

    </div>

      {/* Governance Workflow Modals */}
      <CreateVersionModal
        open={createModalSourceId !== undefined}
        versions={data.versions}
        defaultCurrency={data.governance_settings.default_currency_code}
        initialCloneSourceId={createModalSourceId}
        busy={busyAction}
        onClose={() => setCreateModalSourceId(undefined)}
        onSubmit={async (payload) => {
          setBusyAction(true);
          setBannerError(null);
          try {
            const created = await createPricingVersionBackend(payload);
            setCreateModalSourceId(undefined);
            setBannerSuccess(`Created draft version "${created.version.version_code}".`);
            await loadWorkspace(created.version.id);
          } catch (err: any) {
            setBannerError(err?.message || 'Failed creating draft version.');
          } finally {
            setBusyAction(false);
          }
        }}
      />

      <ApproveVersionModal
        open={approveModalOpen}
        version={version}
        requireMakerChecker={data.governance_settings.require_maker_checker}
        busy={busyAction}
        onClose={() => setApproveModalOpen(false)}
        onConfirm={async (comment) => {
          if (!version) return;
          setBusyAction(true);
          setBannerError(null);
          try {
            await approvePricingVersionBackend(version.id, comment, version.revision_number);
            setApproveModalOpen(false);
            setBannerSuccess(`Approved pricing version "${version.version_code}".`);
            await loadWorkspace(version.id);
          } catch (err: any) {
            setBannerError(err?.message || 'Approval failed.');
          } finally {
            setBusyAction(false);
          }
        }}
      />

      <PublishVersionModal
        open={publishModalOpen}
        version={version}
        activePublication={data.active_publication}
        activePublishedVersionCode={activePublishedVer?.version_code}
        busy={busyAction}
        onClose={() => setPublishModalOpen(false)}
        onConfirm={async (payload) => {
          if (!version) return;
          setBusyAction(true);
          setBannerError(null);
          try {
            const res = await publishPricingVersionBackend({
              pricing_version_id: version.id,
              ...payload
            });
            setPublishModalOpen(false);
            setBannerSuccess(
              res.scheduled
                ? `Scheduled "${version.version_code}" for future release.`
                : `Published "${version.version_code}" live to /pricing.`
            );
            await loadWorkspace(version.id);
            if (onPricingUpdated) onPricingUpdated();
          } catch (err: any) {
            setBannerError(err?.message || 'Publication failed.');
          } finally {
            setBusyAction(false);
          }
        }}
      />

      <WithdrawPublicationModal
        open={withdrawModalOpen}
        versionCode={activePublishedVer?.version_code || 'LIVE'}
        busy={busyAction}
        onClose={() => setWithdrawModalOpen(false)}
        onConfirm={async (reason) => {
          setBusyAction(true);
          setBannerError(null);
          try {
            const res = await withdrawPricingPublicationBackend({
              publication_id: data.active_publication?.id,
              pricing_version_id: activePublishedVer?.id,
              withdrawal_reason: reason
            });
            setWithdrawModalOpen(false);
            setBannerSuccess(`Withdrew publication "${res.version.version_code}". Public /pricing now shows unavailable state.`);
            await loadWorkspace(res.version.id);
            if (onPricingUpdated) onPricingUpdated();
          } catch (err: any) {
            setBannerError(err?.message || 'Withdrawal failed.');
          } finally {
            setBusyAction(false);
          }
        }}
      />
    </>
  );
};
