import React, { useState } from 'react';
import { RefreshCw, ShieldAlert, Eye, Monitor, Smartphone, Lock, Check, Minus } from 'lucide-react';
import {
  computeAnnualPreview,
  formatPmsMoney,
  type LiveEfmeSnapshot,
  type PmsAccountPlan,
  type PmsVersionBundle,
  type ReconciliationReportResult
} from '../../services/pmsAdminService';
import { PmsReconciliationStatusBadge, formatPmsTimestamp } from './PmsTypesAndBadges';

interface PmsEfmeReconciliationPreviewPanelProps {
  bundle: PmsVersionBundle;
  accountPlans: PmsAccountPlan[];
  liveEfme: LiveEfmeSnapshot;
  lastReconcileReport: ReconciliationReportResult | null;
  isEditable: boolean;
  canEdit: boolean;
  canReconcile: boolean;
  busyAction: boolean;
  onRunReconcile: (scope: 'ALL' | 'EFME' | 'FEATURE_CATALOG' | 'UOAMS') => Promise<void>;
  onSyncMissingCatalog?: () => Promise<void>;
  onUpdateFeaturePresentation: (id: string, data: Record<string, any>) => Promise<void>;
  onUpdateEntitlementPresentation: (id: string, data: Record<string, any>) => Promise<void>;
}

export const PmsEfmeReconciliationPreviewPanel: React.FC<PmsEfmeReconciliationPreviewPanelProps> = ({
  bundle,
  accountPlans,
  liveEfme,
  lastReconcileReport,
  isEditable,
  canEdit,
  canReconcile,
  busyAction,
  onRunReconcile,
  onSyncMissingCatalog,
  onUpdateFeaturePresentation,
  onUpdateEntitlementPresentation
}) => {
  const readOnly = !isEditable || !canEdit;
  const [previewViewport, setPreviewViewport] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');
  const [previewBilling, setPreviewBilling] = useState<'MONTHLY' | 'ANNUAL_AUTO' | 'ANNUAL_MANUAL'>('ANNUAL_AUTO');

  const liveFeatureMap = new Map(liveEfme.features.map((f) => [f.id, f]));
  const liveEntitlementMap = new Map(liveEfme.entitlements.map((e) => [e.id, e]));
  const categoryById = new Map(bundle.feature_categories.map((c) => [c.id, c]));

  const latestLog = bundle.reconciliation_logs[0] as any;
  const findings =
    lastReconcileReport?.findings ||
    (Array.isArray(latestLog?.findings)
      ? latestLog.findings
      : Array.isArray(latestLog?.discrepancy_details)
        ? latestLog.discrepancy_details
        : []);

  const planById = new Map(accountPlans.map((p) => [p.id, p]));
  const existingFeatureIds = new Set(bundle.feature_presentations.map((fp) => fp.feature_id));
  const missingCustomerFeatures = liveEfme.customer_features.filter(
    (f) => !existingFeatureIds.has(f.id)
  );
  const existingEntitlementIds = new Set(
    bundle.entitlement_presentations.map((ep) => ep.entitlement_id)
  );
  const missingEntitlementCount = liveEfme.customer_entitlements.filter(
    (e) => !existingEntitlementIds.has(e.id)
  ).length;
  const totalMissingCatalogCount = missingCustomerFeatures.length + missingEntitlementCount;

  return (
    <div className="space-y-6">
      {/* 1. Live Source Reconciliation Header */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-bold text-text-primary">
                Live EFME, Feature Catalog & UOAMS Reconciliation
              </h3>
              <PmsReconciliationStatusBadge
                status={lastReconcileReport?.reconciliation_status || bundle.version.reconciliation_status}
              />
            </div>
            <p className="text-xs text-text-secondary">
              Hybrid Model: Commercial prices are governed by {bundle.version.version_code}; feature matrix eligibility and quota numbers sync live from EFME at request time. Last EFME read: {formatPmsTimestamp(liveEfme.fetched_at)}.
            </p>
          </div>

          {canReconcile && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void onRunReconcile('ALL')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <RefreshCw size={13} className={busyAction ? 'animate-spin' : ''} />
                <span>Reconcile All Sources</span>
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void onRunReconcile('EFME')}
                className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent"
              >
                EFME Only
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void onRunReconcile('UOAMS')}
                className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent"
              >
                UOAMS Only
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-border bg-bg-primary p-3">
            <p className="text-text-secondary">Live EFME Feature Catalog</p>
            <p className="mt-1 font-bold text-text-primary tabular-nums">
              {liveEfme.customer_features.length} Customer Features · {liveEfme.excluded_internal_feature_ids.length} Internal Locked ({liveEfme.excluded_internal_feature_ids.join(', ')})
            </p>
          </div>
          <div className="rounded-lg border border-border bg-bg-primary p-3">
            <p className="text-text-secondary">Live EFME Entitlements</p>
            <p className="mt-1 font-bold text-text-primary tabular-nums">
              {liveEfme.customer_entitlements.length} Public Quotas · {liveEfme.hidden_internal_entitlement_ids.length} Rate Limits Hidden ({liveEfme.hidden_internal_entitlement_ids.join(', ')})
            </p>
          </div>
          <div className="rounded-lg border border-border bg-bg-primary p-3">
            <p className="text-text-secondary">Latest Check Findings</p>
            <p className="mt-1 font-bold text-text-primary tabular-nums">
              {findings.length} Discrepancies / Notices
            </p>
          </div>
        </div>

        {findings.length > 0 && (
          <div className="rounded-lg border border-border overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-bg-primary border-b border-border text-text-secondary">
                <tr>
                  <th className="py-2 px-3 font-semibold">Severity</th>
                  <th className="py-2 px-3 font-semibold">Source</th>
                  <th className="py-2 px-3 font-semibold">Entity</th>
                  <th className="py-2 px-3 font-semibold">Finding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {findings.map((f: any, idx: number) => (
                  <tr key={`${f.code}-${idx}`}>
                    <td className="py-2 px-3 font-semibold">
                      <span
                        className={
                          f.severity === 'ERROR'
                            ? 'text-rose-600 dark:text-rose-400'
                            : f.severity === 'WARNING'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-sky-600 dark:text-sky-400'
                        }
                      >
                        {f.severity}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-text-secondary">{f.source_system}</td>
                    <td className="py-2 px-3 font-mono text-text-primary">{f.entity_id}</td>
                    <td className="py-2 px-3 text-text-secondary">{f.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. Live Feature Presentation Matrix */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              Feature Presentation & Matrix Visibility ({bundle.feature_presentations.length} Features)
            </h3>
            <p className="text-xs text-text-secondary">
              Plan eligibility columns reflect live Dynamic Feature Access Control Matrix values read-only. PA-001 and PA-002 are permanently locked hidden.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!readOnly && onSyncMissingCatalog && totalMissingCatalogCount > 0 && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void onSyncMissingCatalog()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <RefreshCw size={13} className={busyAction ? 'animate-spin' : ''} />
                <span>
                  Sync Missing Features ({missingCustomerFeatures.length > 0 ? missingCustomerFeatures.length : totalMissingCatalogCount})
                </span>
              </button>
            )}
            {readOnly && (
              <span className="inline-flex items-center gap-1 text-xs text-text-secondary">
                <Lock size={12} /> Read-only
              </span>
            )}
          </div>
        </div>

        <div className="overflow-x-auto overflow-y-auto max-h-[420px] custom-scrollbar-vertical custom-scrollbar-horizontal-neutral">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-bg-primary border-b border-border text-text-secondary">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Feature ID</th>
                <th className="py-2.5 px-3 font-semibold">Public Display Name</th>
                <th className="py-2.5 px-3 font-semibold">Category</th>
                <th className="py-2.5 px-3 text-center font-semibold">Free</th>
                <th className="py-2.5 px-3 text-center font-semibold">Pro</th>
                <th className="py-2.5 px-3 text-center font-semibold">Elite</th>
                <th className="py-2.5 px-3 text-center font-semibold">Ent</th>
                <th className="py-2.5 px-3 text-center font-semibold">Public Visible</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {bundle.feature_presentations.map((fp) => {
                const live = liveFeatureMap.get(fp.feature_id);
                const cat = fp.category_id ? categoryById.get(fp.category_id) : null;
                const isInternalLocked = fp.feature_id === 'PA-001' || fp.feature_id === 'PA-002' || live?.is_internal_admin_only;

                return (
                  <tr
                    key={fp.id}
                    className={isInternalLocked ? 'bg-rose-500/5 opacity-80' : 'hover:bg-bg-primary/40'}
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-text-primary whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{fp.feature_id}</span>
                        {isInternalLocked && (
                          <span title="Internal administrative feature permanently locked hidden">
                            <ShieldAlert size={12} className="text-rose-500" />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      {!readOnly && !isInternalLocked ? (
                        <input
                          type="text"
                          defaultValue={fp.display_name}
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val && val !== fp.display_name) {
                              void onUpdateFeaturePresentation(fp.id, { display_name: val });
                            }
                          }}
                          className="w-full min-w-[180px] rounded border border-border bg-bg-primary px-2 py-1 text-xs text-text-primary"
                        />
                      ) : (
                        <span className="text-text-primary font-medium">{fp.display_name}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {!readOnly && !isInternalLocked ? (
                        <select
                          value={fp.category_id || ''}
                          onChange={(e) =>
                            void onUpdateFeaturePresentation(fp.id, { category_id: e.target.value })
                          }
                          className="rounded border border-border bg-bg-primary px-2 py-1 text-xs text-text-primary"
                        >
                          {bundle.feature_categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.category_name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-text-secondary">{cat?.category_name || '—'}</span>
                      )}
                    </td>
                    {(['free_user', 'paid_user', 'super_paid_user', 'enterprise_user'] as const).map((rk) => {
                      const enabled = live?.role_eligibility?.[rk];
                      return (
                        <td key={rk} className="py-2.5 px-3 text-center">
                          {enabled ? (
                            <Check size={14} className="inline text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Minus size={14} className="inline text-text-secondary opacity-40" />
                          )}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-center">
                      {isInternalLocked ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-rose-600 dark:text-rose-400">
                          <Lock size={10} /> Locked Hidden
                        </span>
                      ) : (
                        <input
                          type="checkbox"
                          disabled={readOnly || busyAction}
                          checked={fp.is_visible && fp.is_customer_facing}
                          onChange={(e) =>
                            void onUpdateFeaturePresentation(fp.id, {
                              is_customer_facing: e.target.checked,
                              is_visible: e.target.checked
                            })
                          }
                          className="rounded border-border accent-accent"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Live Entitlement Presentation Matrix */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border">
          <h3 className="text-sm font-bold text-text-primary">
            Entitlement & Quota Presentation ({bundle.entitlement_presentations.length} Quotas)
          </h3>
          <p className="text-xs text-text-secondary">
            Quota quantities are read live from EFME role_entitlement_matrix. Internal rate limits (ENT-008 RPM, ENT-009 RPD) remain internal-only.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-primary border-b border-border text-text-secondary">
              <tr>
                <th className="py-2.5 px-3 font-semibold">ID</th>
                <th className="py-2.5 px-3 font-semibold">Public Label</th>
                <th className="py-2.5 px-3 font-semibold">Free</th>
                <th className="py-2.5 px-3 font-semibold">Pro</th>
                <th className="py-2.5 px-3 font-semibold">Elite</th>
                <th className="py-2.5 px-3 font-semibold">Enterprise</th>
                <th className="py-2.5 px-3 text-center font-semibold">Visible</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {bundle.entitlement_presentations.map((ep) => {
                const live = liveEntitlementMap.get(ep.entitlement_id);
                const isRateLimit = ep.entitlement_id === 'ENT-008' || ep.entitlement_id === 'ENT-009';

                return (
                  <tr key={ep.id} className={isRateLimit ? 'bg-bg-primary/60 opacity-75' : 'hover:bg-bg-primary/40'}>
                    <td className="py-2.5 px-3 font-mono font-semibold text-text-primary">{ep.entitlement_id}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium text-text-primary">{ep.display_name}</span>
                      {ep.enterprise_scaling_note && (
                        <p className="text-[11px] text-text-secondary">{ep.enterprise_scaling_note}</p>
                      )}
                    </td>
                    {(['free_user', 'paid_user', 'super_paid_user', 'enterprise_user'] as const).map((rk) => (
                      <td key={rk} className="py-2.5 px-3 tabular-nums text-text-primary">
                        {live?.role_values?.[rk]?.display_value || '—'}
                      </td>
                    ))}
                    <td className="py-2.5 px-3 text-center">
                      {isRateLimit ? (
                        <span className="text-[10px] font-mono text-text-secondary">Internal Rate Limit</span>
                      ) : (
                        <input
                          type="checkbox"
                          disabled={readOnly || busyAction}
                          checked={ep.is_visible && !ep.is_internal_only}
                          onChange={(e) =>
                            void onUpdateEntitlementPresentation(ep.id, {
                              is_internal_only: !e.target.checked,
                              is_visible: e.target.checked
                            })
                          }
                          className="rounded border-border accent-accent"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Authenticated Draft Public Preview (Never exposes unpublished draft on public API) */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Eye size={16} className="text-accent" />
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Draft Public Preview — {bundle.version.version_code} ({bundle.version.status})
              </h3>
              <p className="text-xs text-text-secondary">
                Authenticated internal preview combining this draft's prices with live EFME entitlements. Unpublished drafts are never exposed on get-public-pricing.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-bg-primary p-0.5 text-xs">
              {(['MONTHLY', 'ANNUAL_AUTO', 'ANNUAL_MANUAL'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setPreviewBilling(b)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    previewBilling === b ? 'bg-accent text-slate-950 font-semibold' : 'text-text-secondary'
                  }`}
                >
                  {b === 'MONTHLY' ? 'Monthly' : b === 'ANNUAL_AUTO' ? '12-Mo Auto' : '12-Mo Manual'}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-lg border border-border bg-bg-primary p-0.5">
              <button
                type="button"
                onClick={() => setPreviewViewport('DESKTOP')}
                className={`p-1.5 rounded ${
                  previewViewport === 'DESKTOP' ? 'bg-accent text-slate-950' : 'text-text-secondary'
                }`}
                title="Desktop preview"
              >
                <Monitor size={14} />
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('MOBILE')}
                className={`p-1.5 rounded ${
                  previewViewport === 'MOBILE' ? 'bg-accent text-slate-950' : 'text-text-secondary'
                }`}
                title="Mobile preview"
              >
                <Smartphone size={14} />
              </button>
            </div>
          </div>
        </div>

        <div className="p-5 bg-bg-primary/40 flex justify-center">
          <div
            className={`w-full rounded-xl border border-border bg-bg-primary p-5 space-y-5 transition-all ${
              previewViewport === 'MOBILE' ? 'max-w-sm' : 'max-w-full'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
              <span className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400">
                DRAFT PREVIEW — NOT PUBLIC
              </span>
              <span className="text-[11px] text-text-secondary tabular-nums">
                {bundle.version.currency_code} · {liveEfme.customer_features.filter((f) => f.id !== 'PA-001' && f.id !== 'PA-002').length} Public Features
              </span>
            </div>

            <div
              className={`grid gap-4 ${
                previewViewport === 'MOBILE' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
              }`}
            >
              {[...bundle.plan_configs]
                .filter((cfg) => cfg.is_visible)
                .sort((a, b) => Number(a.display_order) - Number(b.display_order))
                .map((cfg) => {
                  const plan = planById.get(cfg.plan_id);
                  const planOffers = bundle.offers
                    .filter((o) => o.plan_id === cfg.plan_id && o.is_available !== false)
                    .sort((a, b) => Number(a.display_order) - Number(b.display_order));
                  const monthly = planOffers.find((o) => o.offer_code.endsWith('_MONTHLY'));
                  const targetOffer =
                    plan?.plan_code === 'FREE'
                      ? planOffers.find((o) => o.offer_code === 'FREE_ACCESS')
                      : plan?.plan_code === 'ENTERPRISE'
                        ? planOffers.find((o) => o.offer_code === 'ENTERPRISE_PER_SEAT')
                        : previewBilling === 'MONTHLY'
                          ? monthly
                          : previewBilling === 'ANNUAL_AUTO'
                            ? planOffers.find((o) => o.offer_code.endsWith('_ANNUAL_AUTO'))
                            : planOffers.find((o) => o.offer_code.endsWith('_ANNUAL_MANUAL'));

                  // Use non-promotional list baseline (reference_monthly_price) for 12-month prepaid math,
                  // matching publicPricingService.ts and workflowService.ts.
                  const monthlyBaseline =
                    monthly &&
                    monthly.reference_monthly_price !== null &&
                    monthly.reference_monthly_price !== undefined &&
                    Number(monthly.reference_monthly_price) > 0
                      ? Number(monthly.reference_monthly_price)
                      : targetOffer &&
                          targetOffer.reference_monthly_price !== null &&
                          targetOffer.reference_monthly_price !== undefined &&
                          Number(targetOffer.reference_monthly_price) > 0
                        ? Number(targetOffer.reference_monthly_price)
                        : monthly
                          ? Number(monthly.price_amount)
                          : 0;

                  const annualPreview =
                    monthlyBaseline > 0 && targetOffer && targetOffer.billing_model === 'PREPAID_TERM'
                      ? computeAnnualPreview(monthlyBaseline, Number(targetOffer.price_amount))
                      : null;

                  const hasMonthlyPromo =
                    Boolean(targetOffer) &&
                    targetOffer?.billing_model === 'SUBSCRIPTION' &&
                    Number(targetOffer?.discount_percentage ?? 0) > 0 &&
                    targetOffer?.reference_monthly_price !== null &&
                    targetOffer?.reference_monthly_price !== undefined &&
                    Number(targetOffer.reference_monthly_price) > Number(targetOffer.price_amount);

                  const planMaxAnnualDiscount = planOffers
                    .filter((o) => o.billing_interval === 'ANNUAL' && Number(o.discount_percentage ?? 0) > 0)
                    .reduce((max, o) => Math.max(max, Number(o.discount_percentage ?? 0)), 0);

                  const benefits = [...bundle.benefit_profiles]
                    .filter((b) => b.plan_id === cfg.plan_id && b.is_visible)
                    .sort((a, b) => Number(a.display_order) - Number(b.display_order));

                  return (
                    <div
                      key={cfg.id}
                      className={`rounded-xl border p-4 bg-bg-surface flex flex-col justify-between space-y-4 ${
                        cfg.highlighted ? 'border-accent' : 'border-border'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-text-primary">{cfg.display_name}</h4>
                          {cfg.display_badge && (
                            <span className="shrink-0 px-2 py-0.5 rounded bg-accent/15 text-accent text-[10px] font-semibold">
                              {cfg.display_badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-secondary leading-relaxed">{cfg.short_description}</p>

                        <div className="pt-2 tabular-nums">
                          {plan?.plan_code === 'FREE' ? (
                            <p className="text-2xl font-bold text-text-primary">
                              {formatPmsMoney(targetOffer?.price_amount ?? 0, targetOffer?.currency_code || bundle.version.currency_code)}
                              <span className="text-xs font-normal text-text-secondary">
                                {' '}
                                /{' '}
                                {(() => {
                                  const liveDays = liveEntitlementMap.get('ENT-010')?.role_values?.free_user?.value_numeric;
                                  return liveDays !== null && liveDays !== undefined && Number(liveDays) >= 1
                                    ? Math.round(Number(liveDays))
                                    : cfg.validity_days || 7;
                                })()}{' '}
                                days
                              </span>
                            </p>
                          ) : plan?.plan_code === 'ENTERPRISE' ? (
                            <div>
                              <p className="text-2xl font-bold text-text-primary">
                                {bundle.enterprise_config && bundle.enterprise_config.indicative_price_per_seat > 0
                                  ? formatPmsMoney(
                                      bundle.enterprise_config.indicative_price_per_seat,
                                      bundle.enterprise_config.currency_code
                                    )
                                  : 'Custom Quote'}
                                {bundle.enterprise_config && bundle.enterprise_config.indicative_price_per_seat > 0 && (
                                  <span className="text-xs font-normal text-text-secondary">
                                    {' '}
                                    / seat / {bundle.enterprise_config.reference_period === 'YEAR' ? 'yr' : 'mo'}
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-text-secondary">
                                Min {bundle.enterprise_config?.minimum_term_months || 24} months{' '}
                                {bundle.enterprise_config?.prepaid_required === false ? 'term' : 'prepaid'}
                              </p>
                            </div>
                          ) : targetOffer ? (
                            <div>
                              <div className="flex items-baseline gap-1.5 flex-wrap">
                                <p className="text-2xl font-bold text-text-primary">
                                  {formatPmsMoney(targetOffer.price_amount, targetOffer.currency_code)}
                                  <span className="text-xs font-normal text-text-secondary">
                                    {targetOffer.billing_interval === 'MONTHLY' ? ' / mo' : ' / 12 mo prepaid'}
                                  </span>
                                </p>
                                {hasMonthlyPromo && (
                                  <>
                                    <span className="text-xs font-medium text-text-secondary line-through tabular-nums">
                                      {formatPmsMoney(
                                        Number(targetOffer.reference_monthly_price),
                                        targetOffer.currency_code
                                      )}
                                    </span>
                                    <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 tabular-nums">
                                      {Number(targetOffer.discount_percentage)}% OFF
                                    </span>
                                  </>
                                )}
                              </div>
                              {targetOffer.billing_interval === 'MONTHLY' && planMaxAnnualDiscount > 0 && (
                                <p className="mt-1 text-[11px] text-text-secondary">
                                  Save {planMaxAnnualDiscount}% on 12-month prepaid
                                </p>
                              )}
                              {annualPreview && (
                                <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                                  Save {formatPmsMoney(annualPreview.annualSavings, targetOffer.currency_code)} ({annualPreview.actualDiscountPct}%)
                                  <span className="text-text-secondary font-normal">
                                    {' '}
                                    · {formatPmsMoney(annualPreview.effectiveMonthly, targetOffer.currency_code)}/mo equiv.
                                  </span>
                                </p>
                              )}
                            </div>
                          ) : null}
                        </div>

                        <ul className="pt-2 space-y-1.5 text-[11px] text-text-secondary">
                          {benefits.map((b) => (
                            <li key={b.id} className="flex items-start gap-1.5">
                              <Check size={12} className="text-emerald-500 shrink-0 mt-0.5" />
                              <span>{b.benefit_title}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-2 border-t border-border flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-text-primary">{cfg.cta_label}</span>
                        <span className="font-mono text-text-secondary text-right shrink-0">
                          {cfg.cta_route || '(Paddle Pending)'}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
