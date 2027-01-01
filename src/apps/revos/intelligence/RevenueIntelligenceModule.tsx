import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  BrainCircuit,
  CheckCircle2,
  Lock,
  Play,
  RefreshCw,
  Save,
  Share2,
  X
} from 'lucide-react';
import { useRevOS } from '../context/RevOSContext';
import { useRevOSWorkspaceFullWidth } from '../hooks/useRevOSWorkspaceFullWidth';
import { RecordAccessModal } from '../components/RecordAccessModal';
import {
  VISIBILITY_SCOPE_OPTIONS,
  type RevOSVisibilityScope
} from '../utils/visibilityScope';
import { useRevenueIntelligence } from './hooks/useRevenueIntelligence';
import { trackFeatureEvent } from '../services/fuimTelemetryService';
import type { RITabId } from './services/revenueIntelligenceService';
import type { RIInsightRecord } from './types/revenueIntelligence.types';
import { AnalysisConfigModal } from './components/AnalysisConfigModal';
import { CrossEngineTab } from './components/CrossEngineTab';
import { HistoryTab } from './components/HistoryTab';
import { InsightDetailDrawer } from './components/InsightDetailDrawer';
import { OutcomesTab } from './components/OutcomesTab';
import { OverviewTab } from './components/OverviewTab';
import { PipelineTab } from './components/PipelineTab';
import { QualificationTab } from './components/QualificationTab';
import { RecommendationsActionsTab } from './components/RecommendationsActionsTab';
import { StrategicTab } from './components/StrategicTab';
import { formatDateTime } from './components/riFormatters';

const NAV_TABS: Array<{ id: RITabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'strategic', label: 'Strategic' },
  { id: 'qualification', label: 'Qualification' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'outcomes', label: 'Outcomes' },
  { id: 'cross_engine', label: 'Cross-Engine' },
  { id: 'recommendations', label: 'Recommendations & Actions' },
  { id: 'history', label: 'History' }
];

export const RevenueIntelligenceModule: React.FC = () => {
  const { profile, org, orgRoleKeys, hasOrgPermission } = useRevOS();
  const { isFullWidth } = useRevOSWorkspaceFullWidth();
  const ri = useRevenueIntelligence(profile?.id ?? null, org?.id ?? null, orgRoleKeys);
  const canAccessShareModal =
    org?.org_type === 'Enterprise' &&
    (hasOrgPermission('revenue_record.share') || hasOrgPermission('revenue_record.reassign'));

  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [selectedInsight, setSelectedInsight] = useState<RIInsightRecord | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const moduleTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (ri.verifyingScope || !ri.authorizedUserId) return;
    trackFeatureEvent({
      featureId: 'REV-000',
      eventType: 'VIEW',
      actionName: `revenue_intelligence_${ri.activeTab}_view`
    });
  }, [ri.verifyingScope, ri.authorizedUserId, ri.activeTab]);

  const handleNavigateRecommendations = () => {
    ri.setActiveTab('recommendations');
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        let el: HTMLElement | null = moduleTopRef.current?.parentElement ?? null;
        while (el) {
          if (el.scrollTop > 0) {
            el.scrollTo({ top: 0, behavior: 'smooth' });
          }
          el = el.parentElement;
        }
      });
    }
  };

  if (ri.verifyingScope) {
    return (
      <div className="p-6 sm:p-8 flex flex-col items-center justify-center min-h-[55vh] text-text-secondary space-y-3">
        <RefreshCw className="h-6 w-6 animate-spin text-accent" />
        <span className="text-xs font-mono uppercase tracking-wider">
          Verifying Isolated Workspace Scope...
        </span>
      </div>
    );
  }

  if (!ri.authorizedUserId || !profile?.id || ri.authorizedUserId !== profile.id) {
    return (
      <div className="p-6 sm:p-8 flex flex-col items-center justify-center min-h-[55vh] text-center">
        <div className="max-w-md w-full p-6 sm:p-8 rounded-2xl border border-rose-500/30 bg-bg-surface space-y-3">
          <Lock className="h-9 w-9 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold text-text-primary">Authentication Required</h1>
          <p className="text-xs text-text-secondary leading-relaxed">
            Revenue Intelligence enforces strict per-user workspace isolation. Sign in with an authenticated RevOS account to access your cross-engine intelligence layer.
          </p>
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity"
          >
            Sign In
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  // Keep drawer insight synchronized with updates such as newly persisted feedback
  const resolvedDrawerInsight = selectedInsight
    ? ri.activeRun?.insights.find((i) => i.insight_uid === selectedInsight.insight_uid) ||
      selectedInsight
    : null;

  const canSaveActiveRun = Boolean(ri.activeRun && !ri.activeRun.is_saved);

  return (
    <div
      ref={moduleTopRef}
      className={`p-4 sm:p-6 md:p-8 space-y-6 transition-all duration-300 ${
        isFullWidth ? 'w-full max-w-none' : 'max-w-7xl mx-auto'
      }`}
    >
      {/* Page Header & Action Controls */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono text-text-secondary flex-wrap">
            <BrainCircuit className="h-4 w-4 text-accent shrink-0" />
            <span className="font-bold uppercase tracking-wider text-accent">
              Cross-Engine Intelligence Layer
            </span>
            <span>·</span>
            <span>{org ? org.name : 'Personal Workspace'}</span>
            {ri.activeRun && (
              <>
                <span>·</span>
                <span
                  className={
                    ri.activeRun.is_saved
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-amber-600 dark:text-amber-400 font-semibold'
                  }
                >
                  {ri.activeRun.is_saved
                    ? `Saved ${formatDateTime(ri.activeRun.saved_at)}`
                    : 'Unsaved Preview'}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
            Revenue Intelligence
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary max-w-2xl">
            Synthesizes cross-engine signals across GTMOS, Lead Qualification (MQL / SQL / OQ), and Pipeline Assessment while grounding every finding in verifiable workspace records.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {org?.org_type === 'Enterprise' && ri.visibilityCtx && ri.visibilityCtx.allowedScopes.length > 1 && (
            <div className="flex items-center gap-2 bg-bg-surface border border-border rounded-xl px-3 py-1.5 shadow-sm">
              <span className="text-[10px] font-mono font-bold text-text-secondary uppercase whitespace-nowrap">
                Team View:
              </span>
              <select
                value={ri.visibilityScope}
                onChange={(e) => ri.setVisibilityScope(e.target.value as RevOSVisibilityScope)}
                disabled={ri.isRunningAnalysis}
                className="bg-transparent text-text-primary font-sans text-xs font-bold focus:outline-none cursor-pointer pr-1 disabled:opacity-50"
                aria-label="Revenue Intelligence Hierarchy Scope"
              >
                {VISIBILITY_SCOPE_OPTIONS.filter((opt) =>
                  ri.visibilityCtx!.allowedScopes.includes(opt.value)
                ).map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-bg-surface text-text-primary font-medium">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {ri.activeRun?.is_saved && !ri.canEditActiveRun && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[11px] font-bold text-amber-600 dark:text-amber-400">
              <Lock className="h-3 w-3" />
              Read-Only
            </span>
          )}

          <button
            type="button"
            disabled={ri.refreshingReadiness || ri.isRunningAnalysis}
            onClick={() => ri.refreshReadiness()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:bg-bg-primary disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${ri.refreshingReadiness ? 'animate-spin' : ''}`} />
            Refresh Telemetry
          </button>

          {ri.activeRun && (
            <button
              type="button"
              disabled={!canSaveActiveRun || !ri.canEditActiveRun || ri.isSavingAnalysis || ri.isRunningAnalysis}
              onClick={() => ri.saveActiveRun()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                canSaveActiveRun && ri.canEditActiveRun
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                  : 'border border-border bg-bg-surface text-text-secondary opacity-65 cursor-default'
              }`}
            >
              {ri.activeRun.is_saved ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Saved
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  {ri.isSavingAnalysis ? 'Saving...' : 'Save Insights'}
                </>
              )}
            </button>
          )}

          {ri.activeRun?.is_saved && ri.activeRun.id && canAccessShareModal && (
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent/40 hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share / Reassign
            </button>
          )}

          <button
            type="button"
            disabled={ri.isRunningAnalysis}
            onClick={() => setConfigModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            {ri.isRunningAnalysis ? 'Analyzing...' : 'Run Analysis'}
          </button>
        </div>
      </header>

      {/* Banners */}
      {ri.errorMessage && (
        <div className="flex items-start justify-between gap-3 p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{ri.errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={ri.clearError}
            className="p-0.5 hover:opacity-75"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {ri.statusNotice && (
        <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{ri.statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={ri.clearNotice}
            className="p-0.5 hover:opacity-75"
            aria-label="Dismiss notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <nav
        aria-label="Revenue Intelligence Views"
        className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-2"
      >
        {NAV_TABS.map((tab) => {
          const active = ri.activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => ri.setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-accent text-black font-bold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
              }`}
            >
              {tab.label}
              {tab.id === 'history' && ri.savedAnalyses.length > 0
                ? ` (${ri.savedAnalyses.length})`
                : ''}
            </button>
          );
        })}
      </nav>

      {/* Active View Body */}
      {ri.initialLoading ? (
        <div className="p-10 rounded-2xl border border-border bg-bg-surface flex flex-col items-center justify-center gap-3 text-text-secondary">
          <RefreshCw className="h-6 w-6 animate-spin text-accent" />
          <span className="text-xs font-mono">
            Loading cross-engine readiness, metrics, and saved intelligence runs...
          </span>
        </div>
      ) : (
        <main>
          {ri.activeTab === 'overview' && (
            <OverviewTab
              kpis={ri.displayKpis}
              maturity={ri.displayMaturity}
              activeRun={ri.activeRun}
              onOpenConfigModal={() => setConfigModalOpen(true)}
              onSelectInsight={setSelectedInsight}
              onNavigateRecommendations={handleNavigateRecommendations}
            />
          )}

          {ri.activeTab === 'strategic' && (
            <StrategicTab
              kpis={ri.displayKpis}
              maturity={ri.displayMaturity}
              activeRun={ri.activeRun}
              onSelectInsight={setSelectedInsight}
            />
          )}

          {ri.activeTab === 'qualification' && (
            <QualificationTab
              kpis={ri.displayKpis}
              maturity={ri.displayMaturity}
              activeRun={ri.activeRun}
              onSelectInsight={setSelectedInsight}
            />
          )}

          {ri.activeTab === 'pipeline' && (
            <PipelineTab
              kpis={ri.displayKpis}
              maturity={ri.displayMaturity}
              activeRun={ri.activeRun}
              onSelectInsight={setSelectedInsight}
            />
          )}

          {ri.activeTab === 'outcomes' && (
            <OutcomesTab
              kpis={ri.displayKpis}
              maturity={ri.displayMaturity}
              activeRun={ri.activeRun}
              onSelectInsight={setSelectedInsight}
            />
          )}

          {ri.activeTab === 'cross_engine' && (
            <CrossEngineTab
              kpis={ri.displayKpis}
              maturity={ri.displayMaturity}
              activeRun={ri.activeRun}
              onSelectInsight={setSelectedInsight}
            />
          )}

          {ri.activeTab === 'recommendations' && (
            <RecommendationsActionsTab
              activeRun={ri.activeRun}
              canEditRun={ri.canEditActiveRun}
              actions={ri.actions}
              mutatingRecommendationUid={ri.mutatingRecommendationUid}
              mutatingActionUid={ri.mutatingActionUid}
              onDecideRecommendation={ri.decideRecommendation}
              onCreateAction={ri.createAction}
              onUpdateActionStatus={ri.updateActionStatus}
              onDeleteAction={ri.deleteAction}
              onRecordOutcome={ri.recordActionOutcome}
            />
          )}

          {ri.activeTab === 'history' && (
            <HistoryTab
              savedAnalyses={ri.savedAnalyses}
              activeRun={ri.activeRun}
              authorizedUserId={ri.authorizedUserId}
              loadingRunId={ri.loadingRunId}
              deletingRunId={ri.deletingRunId}
              onLoadRun={async (analysisId) => {
                const loaded = await ri.loadSavedAnalysis(analysisId);
                if (loaded) ri.setActiveTab('overview');
                return loaded;
              }}
              onDeleteRun={ri.deleteSavedAnalysis}
            />
          )}
        </main>
      )}

      {/* Config & Run Modal */}
      <AnalysisConfigModal
        open={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        initialConfig={ri.lastConfig}
        liveKpis={ri.liveKpis}
        liveMaturity={ri.liveMaturity}
        isRunning={ri.isRunningAnalysis}
        runningStageIndex={ri.runningStageIndex}
        visibilityCtx={ri.visibilityCtx}
        currentVisibilityScope={ri.visibilityScope}
        onExecute={async (config) => {
          const generated = await ri.runAnalysis(config);
          if (generated) {
            setConfigModalOpen(false);
            ri.setActiveTab('overview');
          }
        }}
      />

      {/* Insight Detail Drawer */}
      <InsightDetailDrawer
        insight={resolvedDrawerInsight}
        evidenceRegistry={ri.activeRun?.evidence_registry || []}
        analysisId={ri.activeRun?.analysis_id}
        isSavedRun={Boolean(ri.activeRun?.is_saved)}
        submittingFeedbackUid={ri.submittingFeedbackUid}
        onClose={() => setSelectedInsight(null)}
        onSubmitFeedback={ri.submitFeedback}
      />

      {shareModalOpen && org?.id && ri.activeRun?.id && (
        <RecordAccessModal
          isOpen={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          organizationId={org.id}
          resourceType="ri_analysis_run"
          resourceId={ri.activeRun.id}
          recordTitle={ri.activeRun.analysis_title || 'Revenue Intelligence Analysis'}
          onReassigned={() => ri.refreshReadiness()}
        />
      )}
    </div>
  );
};

export default RevenueIntelligenceModule;
