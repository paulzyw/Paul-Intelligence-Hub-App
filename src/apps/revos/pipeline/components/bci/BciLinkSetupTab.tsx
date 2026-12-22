import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Unlink
} from 'lucide-react';
import { FeatureGate } from '../../../components/FeatureGate';
import {
  BciAuthoritativeFinancialSummary,
  BciCustomerIdentity,
  BciIntegrationRecord,
  BciStalenessInfo,
  EligibleVeBusinessCaseItem
} from '../../../types/pipeline';
import {
  formatAuthoritativeMoney,
  formatAuthoritativePayback,
  formatAuthoritativePercent,
  formatBciDateTime,
  getBcStatusPresentation
} from './bciFormatters';

export interface BciLinkSetupTabProps {
  canEdit: boolean;
  featureAllowed: boolean;
  roleLabel: string;
  customer: BciCustomerIdentity;
  integration: BciIntegrationRecord | null;
  staleness: BciStalenessInfo | null;
  eligibleCases: EligibleVeBusinessCaseItem[];
  excludedCount: number;
  loadingDiscovery: boolean;
  savingSelection: boolean;
  extracting: boolean;
  selectorOpen: boolean;
  errorMessage: string | null;
  onToggleEnabled: (nextEnabled: boolean) => void;
  onDiscoverEligible: () => void;
  onOpenSelector: () => void;
  onCloseSelector: () => void;
  onSelectBusinessCase: (bc: EligibleVeBusinessCaseItem) => void;
  onClearSelection: () => void;
  onExtractIntelligence: () => void;
  onRefreshIntelligence: () => void;
  onDismissError: () => void;
  onSwitchToPreviewTab: () => void;
}

const renderFinancialPreviewRow = (preview?: BciAuthoritativeFinancialSummary | null) => {
  if (!preview || preview.calculation_status !== 'valid') {
    return (
      <div className="text-[11px] text-amber-400">
        Authoritative financial calculation run unavailable — Value narrative and qualitative drivers remain usable.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-border/60 font-mono tabular-nums">
      <div>
        <div className="text-[10px] text-text-secondary">ROI</div>
        <div className="text-xs font-bold text-text-primary">
          {formatAuthoritativePercent(preview.roi)}
        </div>
      </div>
      <div>
        <div className="text-[10px] text-text-secondary">NPV</div>
        <div className="text-xs font-bold text-text-primary">
          {formatAuthoritativeMoney(preview.npv, preview.currency)}
        </div>
      </div>
      <div>
        <div className="text-[10px] text-text-secondary">Payback</div>
        <div className="text-xs font-bold text-text-primary">
          {formatAuthoritativePayback(preview.payback_period)}
        </div>
      </div>
      <div>
        <div className="text-[10px] text-text-secondary">Total Benefits</div>
        <div className="text-xs font-bold text-emerald-400">
          {formatAuthoritativeMoney(preview.total_benefits, preview.currency)}
        </div>
      </div>
      <div>
        <div className="text-[10px] text-text-secondary">TCO</div>
        <div className="text-xs font-bold text-text-primary">
          {formatAuthoritativeMoney(preview.total_cost_of_ownership, preview.currency)}
        </div>
      </div>
    </div>
  );
};

export const BciLinkSetupTab: React.FC<BciLinkSetupTabProps> = ({
  canEdit,
  featureAllowed,
  roleLabel,
  customer,
  integration,
  staleness,
  eligibleCases,
  excludedCount,
  loadingDiscovery,
  savingSelection,
  extracting,
  selectorOpen,
  errorMessage,
  onToggleEnabled,
  onDiscoverEligible,
  onOpenSelector,
  onCloseSelector,
  onSelectBusinessCase,
  onClearSelection,
  onExtractIntelligence,
  onRefreshIntelligence,
  onDismissError,
  onSwitchToPreviewTab
}) => {
  const isEnabled = Boolean(integration?.is_enabled);
  const selectedBcId = integration?.ve_business_case_id || null;
  const hasExtracted = Boolean(
    integration?.extracted_at &&
      integration?.extracted_intelligence &&
      Object.keys(integration.extracted_intelligence).length > 0
  );
  const isBusy = savingSelection || extracting;

  const selectedMetaFromList = eligibleCases.find(
    (item) => item.business_case_id === selectedBcId
  );
  const selectedStatus = getBcStatusPresentation(
    integration?.business_case_status || selectedMetaFromList?.business_case_status
  );
  const extractedIntel = (integration?.extracted_intelligence || {}) as Record<string, any>;
  const reliabilityWarning =
    staleness?.reliability_warning ||
    selectedMetaFromList?.reliability_warning ||
    extractedIntel?.reliability_warning ||
    (integration?.business_case_status === 'in_review' ||
    integration?.business_case_status === 'draft'
      ? `Selected business case is in "${integration.business_case_status}" status and has not been formally approved.`
      : null);

  const showSelector = isEnabled && (!selectedBcId || selectorOpen);

  return (
    <div className="space-y-4 pt-3">
      {/* Mode & Toggle Row */}
      <div className="bg-bg-primary border border-border rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-text-primary">
              Active Reasoning Mode:
            </span>
            <span
              className={`text-xs font-semibold ${
                isEnabled && featureAllowed ? 'text-accent' : 'text-text-secondary'
              }`}
            >
              {isEnabled && featureAllowed
                ? 'Business Case-Enhanced Pipeline Assessment'
                : 'Standard Pipeline Assessment'}
            </span>
          </div>
          <p className="text-xs text-text-secondary leading-relaxed">
            Optionally anchor PADF, SWOT, TOWS, Formal Risks, and Winning Strategies in an eligible Value Engineering business case for this customer.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {featureAllowed ? (
            <label
              className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                canEdit && !isBusy
                  ? 'cursor-pointer hover:border-accent/50 text-text-primary'
                  : 'cursor-not-allowed opacity-60 text-text-secondary'
              }`}
            >
              <input
                type="checkbox"
                checked={isEnabled}
                disabled={!canEdit || isBusy}
                onChange={(e) => onToggleEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)] rounded cursor-pointer disabled:cursor-not-allowed"
              />
              <span>Include Business Case Intelligence</span>
            </label>
          ) : (
            <FeatureGate featureId="PIPE-006" asInline>
              <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-secondary whitespace-nowrap shrink-0">
                <Lock className="h-3.5 w-3.5 text-amber-400" />
                <span>Include Business Case Intelligence</span>
              </span>
            </FeatureGate>
          )}
        </div>
      </div>

      {/* Role Upgrade Notice when PIPE-006 is gated */}
      {!featureAllowed && (
        <div className="p-4 bg-bg-primary border border-amber-500/35 rounded-xl flex items-start gap-3">
          <Lock className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-text-secondary space-y-1">
            <div className="font-semibold text-text-primary">
              Business Case Intelligence requires Paid User or higher ({roleLabel})
            </div>
            <p className="leading-relaxed">
              Your account can continue running <span className="text-text-primary font-medium">Standard Pipeline Assessment</span> without interruption. Upgrade your plan to link Value Engineering business cases.
            </p>
          </div>
        </div>
      )}

      {/* Read-only Manager Notice */}
      {!canEdit && featureAllowed && (
        <div className="p-3 bg-bg-primary border border-border rounded-xl text-xs text-text-secondary">
          View-only access: you can inspect the linked business case and extracted intelligence, but only deal editors can modify links or extract intelligence.
        </div>
      )}

      {/* Error Recovery Banner (State E) */}
      {errorMessage && (
        <div className="p-4 bg-bg-primary border border-red-500/40 rounded-xl flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-xs font-bold text-red-400">
                Business Case Integration Error
              </div>
              <p className="text-xs text-text-secondary leading-relaxed">{errorMessage}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isEnabled && (
              <button
                type="button"
                onClick={onDiscoverEligible}
                disabled={loadingDiscovery || isBusy}
                className="px-3 py-1.5 rounded-lg bg-bg-surface border border-border text-xs font-semibold text-text-primary hover:border-accent/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={onDismissError}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* State A: Disabled */}
      {!isEnabled && featureAllowed && (
        <div className="p-4 bg-bg-primary/60 border border-border/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-text-secondary leading-relaxed">
            Integration is currently disabled. Pipeline Assessment will execute in{' '}
            <span className="font-semibold text-text-primary">Standard Mode</span> using your opportunity context and PADF evidence with zero changes to scoring or prompts.
          </div>
          <Link
            to="/product/revos/value-engineering"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accent-hover transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Value Engineering</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Enabled States B & C */}
      {isEnabled && featureAllowed && (
        <div className="space-y-4">
          {/* Read-only Customer Isolation Identity Strip */}
          <div className="px-4 py-3 bg-bg-primary border border-border/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-text-secondary">Customer Scope (Read-Only):</span>
              <span className="font-bold text-text-primary">
                {customer.customer_name || 'Unknown Customer'}
              </span>
              {customer.customer_id && (
                <>
                  <span aria-hidden="true" className="text-text-secondary">·</span>
                  <span className="font-mono text-[11px] text-text-secondary">
                    ID: {customer.customer_id}
                  </span>
                </>
              )}
            </div>
            <span className="text-[11px] text-text-secondary">
              Only eligible VE business cases for this customer are shown
            </span>
          </div>

          {/* State C: Selected Business Case Review Panel */}
          {selectedBcId && (
            <div className="bg-bg-primary border border-border rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <FileCheck2 className="h-4 w-4 text-accent shrink-0" />
                    <span className="font-bold text-sm text-text-primary truncate">
                      {integration?.business_case_name || 'Linked Business Case'}
                    </span>
                    <span aria-hidden="true" className="text-text-secondary">·</span>
                    <span className={`font-semibold ${selectedStatus.textClass}`}>
                      {selectedStatus.label}
                    </span>
                    {integration?.ve_business_case_version_number != null && (
                      <>
                        <span aria-hidden="true" className="text-text-secondary">·</span>
                        <span className="font-mono tabular-nums text-text-secondary">
                          v{integration.ve_business_case_version_number}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-secondary">
                    {extractedIntel?.ve_project_name && (
                      <span>VE Project: {extractedIntel.ve_project_name}</span>
                    )}
                    {integration?.customer_match_method && (
                      <>
                        {extractedIntel?.ve_project_name && <span aria-hidden="true">·</span>}
                        <span>
                          Match:{' '}
                          {integration.customer_match_method === 'customer_id'
                            ? 'Customer ID'
                            : 'Customer Name'}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {hasExtracted
                        ? `Extracted ${formatBciDateTime(integration?.extracted_at)}`
                        : 'Intelligence not extracted yet'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canEdit && (
                    <>
                      {!hasExtracted ? (
                        <button
                          type="button"
                          onClick={onExtractIntelligence}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {extracting ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {extracting ? 'Extracting Intelligence...' : 'Extract Intelligence'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onRefreshIntelligence}
                          disabled={isBusy}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                            staleness?.is_stale
                              ? 'bg-amber-500 text-black hover:bg-amber-400'
                              : 'bg-bg-surface border border-border text-text-primary hover:border-accent/50'
                          }`}
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${extracting ? 'animate-spin' : ''}`}
                          />
                          <span>
                            {extracting ? 'Refreshing...' : 'Refresh Intelligence'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={selectorOpen ? onCloseSelector : onOpenSelector}
                        disabled={isBusy}
                        className="px-3 py-2 rounded-xl bg-bg-surface border border-border text-xs font-semibold text-text-primary hover:border-accent/50 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {selectorOpen ? 'Close Picker' : 'Change Business Case'}
                      </button>

                      <button
                        type="button"
                        onClick={onClearSelection}
                        disabled={isBusy}
                        title="Clear linked business case selection"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-bg-surface border border-border text-xs font-medium text-text-secondary hover:text-red-400 hover:border-red-500/40 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                        <span>Clear</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Staleness & Revocation Warning */}
              {staleness?.is_stale && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2 text-xs text-amber-300">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                    <span>
                      {staleness.stale_reason ||
                        'Linked Value Engineering business case changed since last extraction. Refresh Intelligence before running Business Case-Enhanced assessment.'}
                    </span>
                  </div>
                  {canEdit && !staleness.ve_access_revoked && (
                    <button
                      type="button"
                      onClick={onRefreshIntelligence}
                      disabled={isBusy}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Refresh Now
                    </button>
                  )}
                </div>
              )}

              {/* Reliability Warning for In Review / Draft */}
              {reliabilityWarning && !staleness?.ve_access_revoked && (
                <div className="p-3 rounded-xl bg-bg-surface border border-amber-500/30 flex items-start gap-2 text-xs text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>{reliabilityWarning}</span>
                </div>
              )}

              {/* Authoritative Financial Preview */}
              {(extractedIntel?.financial_summary || selectedMetaFromList?.financial_preview) &&
                renderFinancialPreviewRow(
                  extractedIntel?.financial_summary || selectedMetaFromList?.financial_preview
                )}

              {/* Footer Extraction Status & Link to Preview Tab */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs">
                <div className="flex items-center gap-2 text-text-secondary">
                  {hasExtracted ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      <span>
                        Business Case Intelligence ready — review extracted drivers, problems, and financials or proceed directly to Run Assessment.
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      <span>
                        Extract Business Case Intelligence before running a Business Case-Enhanced assessment.
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {hasExtracted && (
                    <button
                      type="button"
                      onClick={onSwitchToPreviewTab}
                      className="text-xs font-semibold text-accent hover:text-accent-hover transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      View Extracted Intelligence
                    </button>
                  )}
                  <Link
                    to="/product/revos/value-engineering"
                    className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Open VE Module</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* State B: Eligible Business Cases Discovery & Selector */}
          {showSelector && (
            <div className="bg-bg-primary border border-border rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
                    Eligible Value Engineering Business Cases
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Approved business cases appear first. In-review and draft cases show an explicit reliability warning.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onDiscoverEligible}
                  disabled={loadingDiscovery || isBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-surface border border-border text-xs font-semibold text-text-primary hover:border-accent/50 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingDiscovery ? 'animate-spin' : ''}`} />
                  <span>{loadingDiscovery ? 'Scanning VE...' : 'Reload Eligible Cases'}</span>
                </button>
              </div>

              {loadingDiscovery ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-text-secondary">
                  <RefreshCw className="h-5 w-5 text-accent animate-spin" />
                  <span>Discovering eligible Value Engineering business cases for {customer.customer_name || 'customer'}...</span>
                </div>
              ) : eligibleCases.length === 0 ? (
                <div className="p-5 bg-bg-surface border border-border/80 rounded-xl space-y-2 text-xs">
                  <div className="font-semibold text-text-primary">
                    No eligible Value Engineering business cases found for {customer.customer_name || 'this customer'}.
                  </div>
                  <p className="text-text-secondary leading-relaxed">
                    {excludedCount > 0
                      ? `${excludedCount} archived, outdated, or deleted business case(s) were automatically excluded. `
                      : ''}
                    You can create or approve a business case in Value Engineering, or disable this toggle to run Standard Pipeline Assessment normally.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      to="/product/revos/value-engineering"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-primary border border-border text-xs font-semibold text-accent hover:border-accent/50 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Open Value Engineering</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onToggleEnabled(false)}
                        disabled={isBusy}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Continue with Standard Mode
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {eligibleCases.map((bc) => {
                    const isSelected = bc.business_case_id === selectedBcId;
                    const statusInfo = getBcStatusPresentation(bc.business_case_status);
                    return (
                      <div
                        key={bc.business_case_id}
                        className={`p-4 rounded-xl border transition-colors space-y-3 bg-bg-surface ${
                          isSelected
                            ? 'border-accent'
                            : 'border-border/80 hover:border-accent/40'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-text-primary">
                                {bc.business_case_name}
                              </span>
                              <span aria-hidden="true" className="text-text-secondary">·</span>
                              <span className={`font-semibold ${statusInfo.textClass}`}>
                                {statusInfo.label}
                              </span>
                              {bc.is_approved && (
                                <span className="text-[11px] font-medium text-emerald-400">
                                  (Recommended)
                                </span>
                              )}
                              <span aria-hidden="true" className="text-text-secondary">·</span>
                              <span className="font-mono tabular-nums text-text-secondary">
                                v{bc.latest_version_number ?? bc.current_version ?? 1}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-secondary">
                              <span>VE Project: {bc.ve_project_name}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                Updated {formatBciDateTime(bc.updated_at)}
                              </span>
                            </div>

                            {bc.reliability_warning && (
                              <div className="flex items-start gap-1.5 text-[11px] text-amber-400 pt-1">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                <span>{bc.reliability_warning}</span>
                              </div>
                            )}
                          </div>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onSelectBusinessCase(bc)}
                              disabled={isBusy}
                              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                                isSelected
                                  ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-400'
                                  : 'bg-accent text-black hover:bg-accent-hover'
                              }`}
                            >
                              {savingSelection && isSelected
                                ? 'Saving...'
                                : isSelected
                                  ? 'Selected'
                                  : 'Select Business Case'}
                            </button>
                          )}
                        </div>

                        {renderFinancialPreviewRow(bc.financial_preview)}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
