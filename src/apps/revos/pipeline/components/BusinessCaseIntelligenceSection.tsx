import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  Lock,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import { useFeatureAccess } from '../../components/FeatureGate';
import { trackFeatureEvent } from '../../services/fuimTelemetryService';
import {
  BciCustomerIdentity,
  BciIntegrationRecord,
  BciStalenessInfo,
  EligibleVeBusinessCaseItem,
  PipelineAssessment,
  PipelineBusinessCaseSnapshotRecord,
  PipelineOpportunity
} from '../../types/pipeline';
import { PipelineDataService } from '../services/PipelineDataService';
import { BciLinkSetupTab } from './bci/BciLinkSetupTab';
import { BciIntelligencePreviewTab } from './bci/BciIntelligencePreviewTab';
import { BciAlignmentProvenanceTab } from './bci/BciAlignmentProvenanceTab';
import { getBcStatusPresentation } from './bci/bciFormatters';

export type BciSectionTab = 'link_setup' | 'intelligence_preview' | 'alignment_provenance';

export interface BusinessCaseIntelligenceSectionProps {
  opportunity: PipelineOpportunity;
  latestAssessment?: PipelineAssessment | null;
  lastRunSummary?: any;
  onIntegrationStateChange?: (state: {
    isEnabled: boolean;
    hasSelectedBc: boolean;
    hasExtracted: boolean;
    isStale: boolean;
    businessCaseId?: string | null;
    businessCaseName?: string | null;
  }) => void;
}

export const BusinessCaseIntelligenceSection: React.FC<BusinessCaseIntelligenceSectionProps> = ({
  opportunity,
  latestAssessment = null,
  lastRunSummary = null,
  onIntegrationStateChange
}) => {
  const pipelineId = opportunity.pipeline_id;
  const canEdit = opportunity.can_edit !== false && opportunity.access_mode !== 'view';
  const { isAllowed: featureAllowed, roleLabel } = useFeatureAccess('PIPE-006');

  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<BciSectionTab>('link_setup');

  useEffect(() => {
    if (!expanded || !featureAllowed || !pipelineId) return;
    trackFeatureEvent({
      featureId: 'PIPE-006',
      eventType: 'VIEW',
      actionName: `pipeline_bci_${activeTab}_view`,
      resourceId: pipelineId
    });
  }, [expanded, featureAllowed, activeTab, pipelineId]);

  const [loadingIntegration, setLoadingIntegration] = useState(false);
  const [loadingDiscovery, setLoadingDiscovery] = useState(false);
  const [savingSelection, setSavingSelection] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [customer, setCustomer] = useState<BciCustomerIdentity>({
    customer_id: opportunity.customer_id || null,
    customer_name: opportunity.customer_name || ''
  });
  const [integration, setIntegration] = useState<BciIntegrationRecord | null>(null);
  const [staleness, setStaleness] = useState<BciStalenessInfo | null>(null);
  const [snapshots, setSnapshots] = useState<PipelineBusinessCaseSnapshotRecord[]>([]);
  const [eligibleCases, setEligibleCases] = useState<EligibleVeBusinessCaseItem[]>([]);
  const [excludedCount, setExcludedCount] = useState(0);
  const discoveryLoadedForRef = useRef<string | null>(null);

  const emitChange = useCallback(
    (nextIntegration: BciIntegrationRecord | null, nextStaleness: BciStalenessInfo | null) => {
      if (!onIntegrationStateChange) return;
      const hasExtracted = Boolean(
        nextIntegration?.extracted_at &&
          nextIntegration?.extracted_intelligence &&
          Object.keys(nextIntegration.extracted_intelligence).length > 0
      );
      onIntegrationStateChange({
        isEnabled: Boolean(nextIntegration?.is_enabled),
        hasSelectedBc: Boolean(nextIntegration?.ve_business_case_id),
        hasExtracted,
        isStale: Boolean(nextStaleness?.is_stale ?? nextIntegration?.is_stale),
        businessCaseId: nextIntegration?.ve_business_case_id || null,
        businessCaseName: nextIntegration?.business_case_name || null
      });
    },
    [onIntegrationStateChange]
  );

  const loadIntegrationState = useCallback(async () => {
    if (!pipelineId) return;
    setLoadingIntegration(true);
    try {
      const res = await PipelineDataService.getBusinessCaseIntegration(pipelineId);
      setCustomer(
        res.customer || {
          customer_id: opportunity.customer_id || null,
          customer_name: opportunity.customer_name || ''
        }
      );
      setIntegration(res.integration);
      setStaleness(res.staleness);
      setSnapshots(Array.isArray(res.snapshots) ? res.snapshots : []);
      emitChange(res.integration, res.staleness);
    } catch (err: any) {
      // Non-blocking background check on initial load; error displayed only if user interacts or opens section
      if (err?.code !== 'FEATURE_ENTITLEMENT_DENIED') {
        console.warn('BCI integration hydration note:', err?.message || err);
      }
    } finally {
      setLoadingIntegration(false);
    }
  }, [pipelineId, opportunity.customer_id, opportunity.customer_name, emitChange]);

  useEffect(() => {
    discoveryLoadedForRef.current = null;
    setEligibleCases([]);
    setExcludedCount(0);
    setSelectorOpen(false);
    setErrorMessage(null);
    loadIntegrationState();
  }, [loadIntegrationState, lastRunSummary?.assessment?.assessment_id]);

  const discoverEligibleBusinessCases = useCallback(async () => {
    if (!pipelineId || !featureAllowed) return;
    setLoadingDiscovery(true);
    setErrorMessage(null);
    try {
      const res = await PipelineDataService.listEligibleBusinessCases(pipelineId);
      if (res.customer) setCustomer(res.customer);
      setEligibleCases(Array.isArray(res.eligible_business_cases) ? res.eligible_business_cases : []);
      setExcludedCount(Number(res.excluded_count || 0));
      discoveryLoadedForRef.current = pipelineId;
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          'Unable to discover Value Engineering business cases right now. You can retry or continue with Standard Pipeline Assessment.'
      );
    } finally {
      setLoadingDiscovery(false);
    }
  }, [pipelineId, featureAllowed]);

  // Lazy-load eligible VE cases only when expanded & enabled (zero overhead for disabled Standard Mode)
  useEffect(() => {
    if (
      expanded &&
      featureAllowed &&
      integration?.is_enabled &&
      discoveryLoadedForRef.current !== pipelineId &&
      !loadingDiscovery
    ) {
      discoverEligibleBusinessCases();
    }
  }, [
    expanded,
    featureAllowed,
    integration?.is_enabled,
    pipelineId,
    loadingDiscovery,
    discoverEligibleBusinessCases
  ]);

  const handleToggleEnabled = async (nextEnabled: boolean) => {
    if (!pipelineId || !canEdit || !featureAllowed) return;
    setSavingSelection(true);
    setErrorMessage(null);
    try {
      const res = await PipelineDataService.saveBusinessCaseSelection(pipelineId, {
        is_enabled: nextEnabled
      });
      setIntegration(res.integration);
      emitChange(res.integration, staleness);
      if (nextEnabled) {
        setSelectorOpen(!res.integration?.ve_business_case_id);
        await discoverEligibleBusinessCases();
      } else {
        setSelectorOpen(false);
      }
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Unable to update Business Case Integration mode. Standard Mode remains available.'
      );
    } finally {
      setSavingSelection(false);
    }
  };

  const handleSelectBusinessCase = async (bc: EligibleVeBusinessCaseItem) => {
    if (!pipelineId || !canEdit || !featureAllowed) return;
    setSavingSelection(true);
    setErrorMessage(null);
    try {
      const res = await PipelineDataService.saveBusinessCaseSelection(pipelineId, {
        is_enabled: true,
        ve_business_case_id: bc.business_case_id,
        ve_business_case_version_id: bc.latest_version_id
      });
      setIntegration(res.integration);
      setStaleness({
        available: true,
        ve_access_revoked: false,
        is_stale: false,
        stale_reason: null,
        latest_version_id: bc.latest_version_id,
        latest_version_number: bc.latest_version_number ?? bc.current_version ?? null,
        latest_calculation_run_id: bc.calculation_run_id || null,
        latest_calculation_status: bc.calculation_status,
        reliability_warning: bc.reliability_warning || null
      });
      setSelectorOpen(false);
      emitChange(res.integration, null);
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Failed to save Business Case selection.'
      );
    } finally {
      setSavingSelection(false);
    }
  };

  const handleClearSelection = async () => {
    if (!pipelineId || !canEdit || !featureAllowed) return;
    setSavingSelection(true);
    setErrorMessage(null);
    try {
      const res = await PipelineDataService.saveBusinessCaseSelection(pipelineId, {
        is_enabled: true,
        clear_selection: true
      });
      setIntegration(res.integration);
      setStaleness(null);
      setSelectorOpen(true);
      emitChange(res.integration, null);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to clear selected Business Case.');
    } finally {
      setSavingSelection(false);
    }
  };

  const handleExtractOrRefresh = async (mode: 'extract' | 'refresh') => {
    if (!pipelineId || !canEdit || !featureAllowed) return;
    setExtracting(true);
    setErrorMessage(null);
    try {
      const res =
        mode === 'refresh'
          ? await PipelineDataService.refreshBusinessCaseIntelligence(pipelineId)
          : await PipelineDataService.extractBusinessCaseIntelligence(pipelineId);
      setIntegration(res.integration);
      setStaleness(res.staleness);
      emitChange(res.integration, res.staleness);
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          'Business Case Intelligence extraction failed. You can retry or switch back to Standard Mode.'
      );
    } finally {
      setExtracting(false);
    }
  };

  const isEnabled = Boolean(integration?.is_enabled && featureAllowed);
  const selectedBcName = integration?.business_case_name || null;
  const hasExtracted = Boolean(
    integration?.extracted_at &&
      integration?.extracted_intelligence &&
      Object.keys(integration.extracted_intelligence).length > 0
  );
  const statusInfo = getBcStatusPresentation(integration?.business_case_status);

  const headerSubtitle = !featureAllowed
    ? `Optional enhancement · Paid+ feature (${roleLabel}) · Standard Mode active`
    : isEnabled
      ? selectedBcName
        ? `Business Case-Enhanced · ${selectedBcName} (${statusInfo.label})${hasExtracted ? ' · Intelligence Ready' : ' · Extraction Needed'}`
        : 'Business Case-Enhanced enabled · Select an eligible business case'
      : 'Optional · Standard Pipeline Assessment mode active';

  const tabs: Array<{ id: BciSectionTab; label: string }> = [
    { id: 'link_setup', label: 'Link & Mode Setup' },
    { id: 'intelligence_preview', label: 'Business Case Intelligence' },
    { id: 'alignment_provenance', label: 'Alignment & Provenance' }
  ];

  return (
    <div
      className="bg-bg-surface border border-border rounded-2xl"
      data-testid="business-case-intelligence-section"
    >
      {/* Foldable Section Header Bar */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className={`w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-bg-primary/40 transition-colors cursor-pointer ${
          expanded ? 'rounded-t-2xl' : 'rounded-2xl'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {!featureAllowed ? (
            <Lock className="h-4 w-4 text-amber-400 shrink-0" />
          ) : (
            <Briefcase className="h-4 w-4 text-accent shrink-0" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="text-sm font-bold text-text-primary">
                Business Case Intelligence (Value Engineering)
              </h2>
              {staleness?.is_stale && isEnabled && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Refresh Required</span>
                </span>
              )}
            </div>
            <p className="text-xs text-text-secondary truncate">{headerSubtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {loadingIntegration && (
            <RefreshCw className="h-3.5 w-3.5 text-text-secondary animate-spin" />
          )}
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-text-secondary shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-text-secondary shrink-0" />
          )}
        </div>
      </button>

      {/* Expanded Foldable Body with Top Horizontal Nav Tab Bar */}
      {expanded && (
        <div className="px-5 sm:px-6 pb-6 pt-3 border-t border-border/60 space-y-2">
          <div
            role="tablist"
            aria-label="Business Case Intelligence sections"
            className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar-horizontal-neutral pb-2 border-b border-border/70"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 text-xs rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-accent text-black font-bold'
                      : 'bg-bg-primary border border-border/80 text-text-secondary hover:text-text-primary hover:border-accent/40 font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'link_setup' && (
            <BciLinkSetupTab
              canEdit={canEdit}
              featureAllowed={featureAllowed}
              roleLabel={roleLabel}
              customer={customer}
              integration={integration}
              staleness={staleness}
              eligibleCases={eligibleCases}
              excludedCount={excludedCount}
              loadingDiscovery={loadingDiscovery}
              savingSelection={savingSelection}
              extracting={extracting}
              selectorOpen={selectorOpen}
              errorMessage={errorMessage}
              onToggleEnabled={handleToggleEnabled}
              onDiscoverEligible={discoverEligibleBusinessCases}
              onOpenSelector={() => {
                setSelectorOpen(true);
                if (discoveryLoadedForRef.current !== pipelineId) {
                  discoverEligibleBusinessCases();
                }
              }}
              onCloseSelector={() => setSelectorOpen(false)}
              onSelectBusinessCase={handleSelectBusinessCase}
              onClearSelection={handleClearSelection}
              onExtractIntelligence={() => handleExtractOrRefresh('extract')}
              onRefreshIntelligence={() => handleExtractOrRefresh('refresh')}
              onDismissError={() => setErrorMessage(null)}
              onSwitchToPreviewTab={() => setActiveTab('intelligence_preview')}
            />
          )}

          {activeTab === 'intelligence_preview' && (
            <BciIntelligencePreviewTab
              canEdit={canEdit}
              featureAllowed={featureAllowed}
              integration={integration}
              staleness={staleness}
              extracting={extracting}
              onExtractIntelligence={() => handleExtractOrRefresh('extract')}
              onRefreshIntelligence={() => handleExtractOrRefresh('refresh')}
              onGoToSetupTab={() => setActiveTab('link_setup')}
            />
          )}

          {activeTab === 'alignment_provenance' && (
            <BciAlignmentProvenanceTab
              integration={integration}
              latestAssessment={latestAssessment}
              lastRunSummary={lastRunSummary}
              snapshots={snapshots}
            />
          )}
        </div>
      )}
    </div>
  );
};

export default BusinessCaseIntelligenceSection;
