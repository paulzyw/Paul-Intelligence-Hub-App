import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Lock,
  RefreshCw,
  ShieldAlert,
  Swords,
  X
} from 'lucide-react';
import { useFeatureAccess } from '../../../components/FeatureGate';
import { trackFeatureEvent } from '../../../services/fuimTelemetryService';
import {
  CI_FEATURE_ID,
  CiBattlecardRecord,
  CiComparisonCriterionRecord,
  CiComparisonScoreRecord,
  CiComparisonSummary,
  CiCompetitorInput,
  CiCompetitorRecord,
  CiEvidenceInput,
  CiEvidenceRecord,
  CiEvidenceSummary,
  CiGetWorkspaceResponse,
  CiIntegrationEligibility,
  CiSnapshotRecord,
  CiWinStrategyRecord,
  CiWorkspaceRecord,
  PipelineOpportunity
} from '../../../types/pipeline';
import { CompetitiveIntelligenceService } from '../../services/CompetitiveIntelligenceService';
import { CiLandscapeTab } from './CiLandscapeTab';
import { CiProfilesTab } from './CiProfilesTab';
import { CiComparisonTab } from './CiComparisonTab';
import { CiBattlecardsTab } from './CiBattlecardsTab';
import { CiWinStrategyTab } from './CiWinStrategyTab';

export type CiSectionTab =
  | 'landscape'
  | 'profiles'
  | 'comparison'
  | 'battlecards'
  | 'win_strategy';

const CI_TABS: Array<{ id: CiSectionTab; label: string }> = [
  { id: 'landscape', label: 'Competitive Landscape' },
  { id: 'profiles', label: 'Competitor Profiles' },
  { id: 'comparison', label: 'Competitive Comparison' },
  { id: 'battlecards', label: 'Battlecards' },
  { id: 'win_strategy', label: 'Competitive Win Strategy' }
];

export interface CompetitiveIntelligenceSectionProps {
  opportunity: PipelineOpportunity;
  lastRunAssessmentId?: string | null;
  onActionsSynced?: (syncedActions: any[]) => void;
}

export const CompetitiveIntelligenceSection: React.FC<CompetitiveIntelligenceSectionProps> = ({
  opportunity,
  lastRunAssessmentId = null,
  onActionsSynced
}) => {
  const pipelineId = opportunity.pipeline_id;
  const canEdit = opportunity.can_edit !== false && opportunity.access_mode !== 'view';
  const { isAllowed: featureAllowed, roleLabel } = useFeatureAccess(CI_FEATURE_ID);

  // Default collapsed/folded state as required
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<CiSectionTab>('landscape');
  const [selectedCompetitorId, setSelectedCompetitorId] = useState<string | null>(null);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);

  const [workspace, setWorkspace] = useState<CiWorkspaceRecord | null>(null);
  const [competitors, setCompetitors] = useState<CiCompetitorRecord[]>([]);
  const [evidence, setEvidence] = useState<CiEvidenceRecord[]>([]);
  const [evidenceSummary, setEvidenceSummary] = useState<CiEvidenceSummary | null>(null);
  const [criteria, setCriteria] = useState<CiComparisonCriterionRecord[]>([]);
  const [scores, setScores] = useState<CiComparisonScoreRecord[]>([]);
  const [scorecard, setScorecard] = useState<CiComparisonSummary | null>(null);
  const [battlecards, setBattlecards] = useState<CiBattlecardRecord[]>([]);
  const [winStrategy, setWinStrategy] = useState<CiWinStrategyRecord | null>(null);
  const [snapshots, setSnapshots] = useState<CiSnapshotRecord[]>([]);
  const [eligibility, setEligibility] = useState<CiIntegrationEligibility | null>(null);
  const [landscapeSummary, setLandscapeSummary] = useState<string | null>(null);
  const [evidenceEvaluation, setEvidenceEvaluation] = useState<{
    ledger_hygiene_summary?: string;
    missing_evidence_priorities?: string[];
    ledger_gaps?: string[];
    evaluated_count?: number;
  } | null>(null);
  const [lastSyncedActions, setLastSyncedActions] = useState<Array<{ action_id?: string; action_description?: string; priority?: string; action_owner?: string }>>([]);

  useEffect(() => {
    if (!deactivateModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeactivateModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deactivateModalOpen]);

  const loadedForRef = useRef<string | null>(null);
  const loadingForRef = useRef<string | null>(null);
  const activePipelineIdRef = useRef<string>(pipelineId);
  activePipelineIdRef.current = pipelineId;

  const hydrateWorkspace = useCallback((res: CiGetWorkspaceResponse) => {
    setWorkspace(res.workspace || null);
    setCompetitors(Array.isArray(res.competitors) ? res.competitors : []);
    setEvidence(Array.isArray(res.evidence) ? res.evidence : []);
    setEvidenceSummary(res.evidence_summary || null);
    setCriteria(Array.isArray(res.criteria) ? res.criteria : []);
    setScores(Array.isArray(res.scores) ? res.scores : []);
    setScorecard(res.scorecard || null);
    setBattlecards(Array.isArray(res.battlecards) ? res.battlecards : []);
    setWinStrategy(res.win_strategy || null);
    setSnapshots(Array.isArray(res.snapshots) ? res.snapshots : []);
    setEligibility(res.eligibility || null);
    setSelectedCompetitorId((prev) =>
      prev && res.competitors?.some((c) => c.id === prev)
        ? prev
        : res.competitors?.[0]?.id || null
    );
  }, []);

  const loadWorkspace = useCallback(
    async (options?: { background?: boolean; force?: boolean }) => {
      const targetPipelineId = pipelineId;
      if (!targetPipelineId || !featureAllowed) return;
      if (!options?.force && loadingForRef.current === targetPipelineId) return;
      loadingForRef.current = targetPipelineId;
      setLoadingWorkspace(true);
      if (!options?.background) {
        setErrorMessage(null);
      }
      try {
        const res = await CompetitiveIntelligenceService.getWorkspace(targetPipelineId);
        if (activePipelineIdRef.current !== targetPipelineId) return;
        hydrateWorkspace(res);
        loadedForRef.current = targetPipelineId;
        setErrorMessage(null);
      } catch (err: any) {
        if (activePipelineIdRef.current !== targetPipelineId) return;
        if (options?.background) {
          console.warn(
            'Competitive Intelligence background hydration note:',
            err?.message || err
          );
        } else {
          setErrorMessage(
            err?.message || 'Unable to load Competitive Intelligence workspace.'
          );
        }
      } finally {
        if (loadingForRef.current === targetPipelineId) {
          loadingForRef.current = null;
        }
        if (activePipelineIdRef.current === targetPipelineId) {
          setLoadingWorkspace(false);
        }
      }
    },
    [pipelineId, featureAllowed, hydrateWorkspace]
  );

  // Reset cached state when switching opportunities
  useEffect(() => {
    loadedForRef.current = null;
    loadingForRef.current = null;
    setWorkspace(null);
    setCompetitors([]);
    setEvidence([]);
    setEvidenceSummary(null);
    setCriteria([]);
    setScores([]);
    setScorecard(null);
    setBattlecards([]);
    setWinStrategy(null);
    setSnapshots([]);
    setEligibility(null);
    setLandscapeSummary(null);
    setEvidenceEvaluation(null);
    setErrorMessage(null);
    setSyncFeedback(null);
    setLastSyncedActions([]);
    setDeactivateModalOpen(false);
  }, [pipelineId]);

  // Hydrate workspace status immediately when project opens (so folded On/Off badge reflects saved DB state),
  // and retry interactively if unfolded before initial hydration succeeded.
  useEffect(() => {
    if (!featureAllowed || !pipelineId) return;
    if (loadedForRef.current !== pipelineId) {
      void loadWorkspace({ background: !expanded });
    }
  }, [expanded, featureAllowed, pipelineId, loadWorkspace]);

  // Refresh when a new Pipeline Assessment run completes
  useEffect(() => {
    if (!lastRunAssessmentId || !featureAllowed || !pipelineId) return;
    void loadWorkspace({ background: !expanded, force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastRunAssessmentId]);

  // FUIM view telemetry
  useEffect(() => {
    if (!expanded || !featureAllowed || !pipelineId) return;
    trackFeatureEvent({
      featureId: CI_FEATURE_ID,
      eventType: 'VIEW',
      actionName: `pipeline_ci_${activeTab}_view`,
      resourceId: pipelineId
    });
  }, [expanded, featureAllowed, activeTab, pipelineId]);

  const isCiActive = Boolean(workspace?.use_competitive_intelligence && featureAllowed);
  const competitorCount = competitors.length;
  const battlecardsReadyCount = useMemo(
    () =>
      battlecards.filter(
        (b) => b.ai_status === 'Generated' || b.ai_status === 'Partial'
      ).length,
    [battlecards]
  );
  const needsUpdate = useMemo(() => {
    if (workspace?.overall_status === 'Requires Update') return true;
    if (competitors.some((c) => c.staleness_status === 'Requires Update')) return true;
    if (battlecards.some((b) => b.staleness_status === 'Requires Update')) return true;
    if (winStrategy?.staleness_status === 'Requires Update') return true;
    return false;
  }, [workspace, competitors, battlecards, winStrategy]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    setErrorMessage(null);
    setSyncFeedback(null);
    try {
      await fn();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Action failed. Please try again.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleActivationCheckbox = (checked: boolean) => {
    if (!canEdit || !featureAllowed) return;
    if (!checked && isCiActive) {
      // Require explicit non-destructive confirmation modal before deactivating
      setDeactivateModalOpen(true);
      return;
    }
    void runAction('toggle_activation', async () => {
      const res = await CompetitiveIntelligenceService.toggleActivation(pipelineId, checked);
      setWorkspace(res.workspace);
      if (Array.isArray(res.competitors)) setCompetitors(res.competitors);
      if (Array.isArray(res.criteria)) setCriteria(res.criteria);
      if (res.scorecard) setScorecard(res.scorecard);
      if (res.eligibility) setEligibility(res.eligibility);
    });
  };

  const confirmDeactivation = () => {
    setDeactivateModalOpen(false);
    void runAction('toggle_activation', async () => {
      const res = await CompetitiveIntelligenceService.toggleActivation(pipelineId, false);
      setWorkspace(res.workspace);
      if (res.eligibility) setEligibility(res.eligibility);
    });
  };

  const handleDiscoverLandscape = async () => {
    await runAction('discover', async () => {
      const res = await CompetitiveIntelligenceService.discoverLandscape(pipelineId);
      setLandscapeSummary(res.landscape_summary || null);
      setCompetitors(res.competitors || []);
      setWorkspace(res.workspace);
      await loadWorkspace();
    });
  };

  const handleSaveCompetitor = async (input: CiCompetitorInput) => {
    await runAction('save_competitor', async () => {
      const res = await CompetitiveIntelligenceService.saveCompetitor(pipelineId, input);
      setCompetitors(res.competitors || []);
      setWorkspace(res.workspace);
      if (res.competitor?.id) setSelectedCompetitorId(res.competitor.id);
      await loadWorkspace();
    });
  };

  const handleToggleConfirmCompetitor = async (comp: CiCompetitorRecord) => {
    await runAction(`confirm_competitor_${comp.id}`, async () => {
      await CompetitiveIntelligenceService.saveCompetitor(pipelineId, {
        id: comp.id,
        competitor_name: comp.competitor_name,
        competitor_type: comp.competitor_type,
        threat_tier: comp.threat_tier,
        likelihood_score: comp.likelihood_score ?? 3,
        impact_score: comp.impact_score ?? 3,
        is_confirmed: !comp.is_confirmed,
        notes: comp.notes ?? null
      });
      await loadWorkspace();
    });
  };

  const handleDeleteCompetitor = async (competitorId: string) => {
    await runAction(`delete_competitor_${competitorId}`, async () => {
      const res = await CompetitiveIntelligenceService.deleteCompetitor(pipelineId, competitorId);
      setCompetitors(res.competitors || []);
      setWorkspace(res.workspace);
      if (res.scorecard) setScorecard(res.scorecard);
      await loadWorkspace();
    });
  };

  const handleApproveCompetitor = async (competitorId: string) => {
    await runAction(`approve_competitor_${competitorId}`, async () => {
      await CompetitiveIntelligenceService.approveArtifact(pipelineId, {
        artifact_type: 'competitor',
        artifact_id: competitorId,
        review_status: 'User Approved',
        clear_stale: true
      });
      await loadWorkspace();
    });
  };

  const handleSynthesizeProfile = async (competitorId: string) => {
    await runAction(`synthesize_${competitorId}`, async () => {
      const res = await CompetitiveIntelligenceService.synthesizeProfile(
        pipelineId,
        competitorId,
        true
      );
      if (res.competitor) {
        setCompetitors((prev) =>
          prev.some((c) => c.id === res.competitor.id)
            ? prev.map((c) => (c.id === res.competitor.id ? res.competitor : c))
            : [...prev, res.competitor]
        );
      }
      if (res.workspace) {
        setWorkspace(res.workspace);
      }
      const compName = res.competitor?.competitor_name || 'competitor';
      const completeness = res.competitor?.dimensions_profile?.intelligence_completeness;
      setSyncFeedback(
        completeness
          ? `10D profile synthesized for ${compName} (completeness: ${completeness}).`
          : `10D profile synthesized for ${compName}.`
      );
      await loadWorkspace();
    });
  };

  const handleSaveEvidence = async (input: CiEvidenceInput) => {
    await runAction('save_evidence', async () => {
      await CompetitiveIntelligenceService.saveEvidence(pipelineId, input);
      await loadWorkspace();
    });
  };

  const handleToggleCustomerConfirmed = async (ev: CiEvidenceRecord) => {
    await runAction(`confirm_evidence_${ev.id}`, async () => {
      await CompetitiveIntelligenceService.saveEvidence(pipelineId, {
        id: ev.id,
        competitor_id: ev.competitor_id ?? null,
        dimension_key: ev.dimension_key ?? null,
        title: ev.title,
        excerpt: ev.excerpt,
        evidence_tier: ev.evidence_tier,
        source_type: ev.source_type,
        source_reference: ev.source_reference ?? null,
        evidence_date: ev.evidence_date ?? null,
        credibility_rating: ev.credibility_rating,
        validation_status: ev.validation_status,
        customer_confirmed: !ev.customer_confirmed,
        provenance_type: ev.provenance_type
      });
      await loadWorkspace();
    });
  };

  const handleDeleteEvidence = async (evidenceId: string) => {
    await runAction(`delete_evidence_${evidenceId}`, async () => {
      await CompetitiveIntelligenceService.deleteEvidence(pipelineId, evidenceId);
      await loadWorkspace();
    });
  };

  const handleEvaluateEvidence = async () => {
    await runAction('evaluate_evidence', async () => {
      const res = await CompetitiveIntelligenceService.evaluateEvidence(pipelineId);
      if (Array.isArray(res.evidence)) {
        setEvidence(res.evidence);
      }
      if (res.evidence_summary) {
        setEvidenceSummary(res.evidence_summary);
      }
      const evaluatedCount = Array.isArray(res.evidence_assessments)
        ? res.evidence_assessments.length
        : 0;
      const missingPriorities = Array.isArray(res.missing_evidence_priorities)
        ? res.missing_evidence_priorities
        : [];
      const ledgerGaps = Array.isArray(res.ledger_gaps) ? res.ledger_gaps : [];
      setEvidenceEvaluation({
        ledger_hygiene_summary: res.ledger_hygiene_summary || undefined,
        missing_evidence_priorities: missingPriorities,
        ledger_gaps: ledgerGaps,
        evaluated_count: evaluatedCount
      });
      setSyncFeedback(
        evaluatedCount > 0
          ? `Evidence hygiene audit completed for ${evaluatedCount} record(s). User-set validation statuses were preserved.`
          : ledgerGaps[0] || 'Evidence hygiene audit completed.'
      );
    });
  };

  const handleSaveComparison = async (payload: {
    criteria?: CiComparisonCriterionRecord[];
    scores?: CiComparisonScoreRecord[];
  }) => {
    await runAction('save_comparison', async () => {
      const res = await CompetitiveIntelligenceService.saveComparison(pipelineId, payload);
      setCriteria(res.criteria || []);
      setScores(res.scores || []);
      setScorecard(res.scorecard || null);
      setWorkspace(res.workspace);
    });
  };

  const handleScoreComparison = async () => {
    await runAction('score_comparison', async () => {
      const res = await CompetitiveIntelligenceService.scoreComparison(pipelineId);
      setCriteria(res.criteria || []);
      setScores(res.scores || []);
      setScorecard(res.scorecard || null);
      setWorkspace(res.workspace);
    });
  };

  const handleApproveComparisonScores = async () => {
    await runAction('approve_scores', async () => {
      await CompetitiveIntelligenceService.approveArtifact(pipelineId, {
        artifact_type: 'score',
        review_status: 'User Approved',
        clear_stale: true
      });
      setSyncFeedback('Comparison scores approved.');
      await loadWorkspace();
    });
  };

  const handleGenerateBattlecard = async (competitorId: string, overwriteUserEdits = false) => {
    await runAction(`battlecard_${competitorId}`, async () => {
      await CompetitiveIntelligenceService.generateBattlecard(
        pipelineId,
        competitorId,
        overwriteUserEdits
      );
      await loadWorkspace();
    });
  };

  const handleRefreshStaleBattlecards = async (overwriteUserEdits = false) => {
    await runAction('refresh_stale_battlecards', async () => {
      const res = await CompetitiveIntelligenceService.refreshStaleBattlecards(pipelineId, {
        include_missing: false,
        overwrite_user_edits: overwriteUserEdits
      });
      setSyncFeedback(`Refreshed ${res.refreshed_count} stale battlecard(s).`);
      await loadWorkspace();
    });
  };

  const handleApproveBattlecard = async (battlecardId: string) => {
    await runAction(`approve_bc_${battlecardId}`, async () => {
      await CompetitiveIntelligenceService.approveArtifact(pipelineId, {
        artifact_type: 'battlecard',
        artifact_id: battlecardId,
        review_status: 'User Approved',
        clear_stale: true
      });
      await loadWorkspace();
    });
  };

  const handleGenerateWinStrategy = async () => {
    await runAction('generate_win_strategy', async () => {
      await CompetitiveIntelligenceService.generateWinStrategy(pipelineId);
      await loadWorkspace();
    });
  };

  const handleApproveWinStrategy = async (winStrategyId: string) => {
    await runAction(`approve_ws_${winStrategyId}`, async () => {
      await CompetitiveIntelligenceService.approveArtifact(pipelineId, {
        artifact_type: 'win_strategy',
        artifact_id: winStrategyId,
        review_status: 'User Approved',
        clear_stale: true
      });
      await loadWorkspace();
    });
  };

  const handleSyncActionsToPipeline = async () => {
    await runAction('sync_pa', async () => {
      const res = await CompetitiveIntelligenceService.syncPaIntegration(pipelineId, true);
      setEligibility(res.eligibility || null);
      setWorkspace(res.workspace);
      const syncedList = Array.isArray(res.synced_actions) ? res.synced_actions : [];
      setLastSyncedActions(syncedList);
      if (res.synced_actions_count > 0) {
        onActionsSynced?.(syncedList);
      }
      setSyncFeedback(
        res.synced_actions_count > 0
          ? `Synced ${res.synced_actions_count} competitive counter-action(s) to Pipeline Actions.`
          : 'PA integration gate evaluated. No new actions required syncing.'
      );
    });
  };

  const hasLoadedOnce = loadedForRef.current === pipelineId;

  return (
    <div
      className="bg-bg-surface border border-border rounded-2xl"
      data-testid="competitive-intelligence-section"
    >
      {/* Foldable Header (Default Collapsed) */}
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
            <Lock className="h-4 w-4 text-amber-500 shrink-0" />
          ) : (
            <Swords className="h-4 w-4 text-accent shrink-0" />
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-text-primary">
                Competitive Intelligence &amp; Battlecard
              </h2>
              {/* Status summary badges */}
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap ${
                  !featureAllowed
                    ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                    : isCiActive
                      ? 'bg-emerald-500/12 text-emerald-500 border-emerald-500/30'
                      : 'bg-bg-primary text-text-secondary border-border'
                }`}
              >
                {!featureAllowed ? 'Paid+' : !hasLoadedOnce && loadingWorkspace ? '…' : isCiActive ? 'On' : 'Off'}
              </span>
              {featureAllowed && hasLoadedOnce && (
                <>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-border bg-bg-primary text-text-secondary tabular-nums whitespace-nowrap">
                    {competitorCount} {competitorCount === 1 ? 'Competitor' : 'Competitors'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-border bg-bg-primary text-text-secondary tabular-nums whitespace-nowrap">
                    {battlecardsReadyCount} {battlecardsReadyCount === 1 ? 'Battlecard' : 'Battlecards'} Ready
                  </span>
                  {needsUpdate && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border border-amber-500/30 bg-amber-500/12 text-amber-500 whitespace-nowrap">
                      <ShieldAlert className="h-3 w-3 shrink-0" />
                      <span>Needs Update</span>
                    </span>
                  )}
                </>
              )}
            </div>
            <p className="text-xs text-text-secondary truncate">
              {!featureAllowed
                ? `Upgrade required · Paid+ feature (${roleLabel}) · Standard Pipeline Assessment active`
                : isCiActive
                  ? 'Embedded competitive analysis feeding Pipeline Assessment reasoning when usable outputs exist'
                  : 'Folded by default · Click to open landscape, profiles, comparison, battlecards, and win strategy'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {loadingWorkspace && (
            <RefreshCw className="h-3.5 w-3.5 text-text-secondary animate-spin" />
          )}
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-text-secondary shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-text-secondary shrink-0" />
          )}
        </div>
      </button>

      {/* Expanded Workspace */}
      {expanded && (
        <div className="px-5 sm:px-6 pb-6 pt-3 border-t border-border/60 space-y-3">
          {!featureAllowed ? (
            <div className="p-5 rounded-xl bg-bg-primary border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Lock className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-text-primary">
                    Competitive Intelligence &amp; Battlecard requires Paid+
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed max-w-2xl">
                    Your current plan ({roleLabel}) includes standard Pipeline Assessment scoring. Upgrade to Paid or higher to unlock competitor discovery, 10-dimension profiles, weighted comparison matrices, battlecards (with Cost-of-Inaction and Build-vs-Buy framing), and integrated win strategies.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-500 text-xs font-semibold whitespace-nowrap shrink-0">
                Feature {CI_FEATURE_ID}
              </span>
            </div>
          ) : (
            <>
              {/* Activation Checkbox Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-2 px-3.5 rounded-xl bg-bg-primary border border-border">
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-text-primary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isCiActive}
                    disabled={!canEdit || busyAction === 'toggle_activation' || loadingWorkspace}
                    onChange={(e) => handleToggleActivationCheckbox(e.target.checked)}
                    className="h-4 w-4 accent-accent rounded cursor-pointer disabled:opacity-50"
                  />
                  <span>Use Competitive Intelligence for this opportunity</span>
                </label>

                <div className="flex items-center gap-2 text-xs text-text-secondary">
                  {!canEdit && (
                    <span className="px-2 py-0.5 rounded border border-border bg-bg-surface text-[11px]">
                      Read-Only
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadWorkspace()}
                    disabled={loadingWorkspace}
                    className="inline-flex items-center gap-1 text-xs text-text-secondary hover:text-text-primary disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${loadingWorkspace ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start justify-between gap-3 text-xs text-rose-500">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setErrorMessage(null)}
                    aria-label="Dismiss error"
                    className="hover:opacity-80 cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Single Top Horizontal Navigation Tab Bar */}
              <div
                role="tablist"
                aria-label="Competitive Intelligence & Battlecard pages"
                className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar-horizontal-neutral pb-2 border-b border-border/70"
              >
                {CI_TABS.map((tab) => {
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

              {loadingWorkspace && !hasLoadedOnce ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-text-secondary">
                  <RefreshCw className="h-4 w-4 animate-spin text-accent" />
                  <span>Loading Competitive Intelligence workspace…</span>
                </div>
              ) : (
                <>
                  {activeTab === 'landscape' && (
                    <CiLandscapeTab
                      competitors={competitors}
                      landscapeSummary={landscapeSummary}
                      isCiActive={isCiActive}
                      overallStatus={workspace?.overall_status || null}
                      canEdit={canEdit}
                      busyAction={busyAction}
                      onDiscoverLandscape={handleDiscoverLandscape}
                      onSaveCompetitor={handleSaveCompetitor}
                      onToggleConfirmCompetitor={handleToggleConfirmCompetitor}
                      onDeleteCompetitor={handleDeleteCompetitor}
                      onApproveCompetitor={handleApproveCompetitor}
                      onSelectForProfile={(id) => {
                        setSelectedCompetitorId(id);
                        setActiveTab('profiles');
                      }}
                    />
                  )}

                  {activeTab === 'profiles' && (
                    <CiProfilesTab
                      competitors={competitors}
                      evidence={evidence}
                      evidenceSummary={evidenceSummary}
                      selectedCompetitorId={selectedCompetitorId}
                      onSelectCompetitor={setSelectedCompetitorId}
                      canEdit={canEdit}
                      busyAction={busyAction}
                      syncFeedback={syncFeedback}
                      evidenceEvaluation={evidenceEvaluation}
                      onDismissFeedback={() => setSyncFeedback(null)}
                      onDismissEvaluation={() => setEvidenceEvaluation(null)}
                      onSynthesizeProfile={handleSynthesizeProfile}
                      onApproveCompetitor={handleApproveCompetitor}
                      onSaveEvidence={handleSaveEvidence}
                      onToggleCustomerConfirmed={handleToggleCustomerConfirmed}
                      onDeleteEvidence={handleDeleteEvidence}
                      onEvaluateEvidence={handleEvaluateEvidence}
                    />
                  )}

                  {activeTab === 'comparison' && (
                    <CiComparisonTab
                      competitors={competitors}
                      criteria={criteria}
                      scores={scores}
                      scorecard={scorecard}
                      canEdit={canEdit}
                      busyAction={busyAction}
                      onSaveComparison={handleSaveComparison}
                      onScoreComparison={handleScoreComparison}
                      onApproveComparisonScores={handleApproveComparisonScores}
                    />
                  )}

                  {activeTab === 'battlecards' && (
                    <CiBattlecardsTab
                      competitors={competitors}
                      battlecards={battlecards}
                      evidence={evidence}
                      selectedCompetitorId={selectedCompetitorId}
                      onSelectCompetitor={setSelectedCompetitorId}
                      canEdit={canEdit}
                      busyAction={busyAction}
                      onGenerateBattlecard={handleGenerateBattlecard}
                      onRefreshStaleBattlecards={handleRefreshStaleBattlecards}
                      onApproveBattlecard={handleApproveBattlecard}
                    />
                  )}

                  {activeTab === 'win_strategy' && (
                    <CiWinStrategyTab
                      winStrategy={winStrategy}
                      eligibility={eligibility}
                      snapshots={snapshots}
                      competitorCount={competitorCount}
                      canEdit={canEdit}
                      busyAction={busyAction}
                      syncFeedback={syncFeedback}
                      lastSyncedActions={lastSyncedActions}
                      onGenerateWinStrategy={handleGenerateWinStrategy}
                      onApproveWinStrategy={handleApproveWinStrategy}
                      onSyncActionsToPipeline={handleSyncActionsToPipeline}
                    />
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Non-destructive Deactivation Confirmation Modal */}
      {deactivateModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ci-deactivate-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDeactivateModalOpen(false);
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-bg-surface border border-border p-5 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <h3 id="ci-deactivate-modal-title" className="text-sm font-bold text-text-primary">
                  Deactivate Competitive Intelligence?
                </h3>
                <button
                  type="button"
                  onClick={() => setDeactivateModalOpen(false)}
                  aria-label="Close confirmation dialog"
                  className="text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-text-secondary leading-relaxed">
                Your existing competitors, evidence records, comparison scores, battlecards, and win strategy will be <strong className="text-text-primary">preserved safely</strong>. However, Competitive Intelligence will be <strong className="text-text-primary">excluded from future Pipeline Assessment AI reasoning runs</strong> until you reactivate it.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeactivateModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium rounded-xl border border-border text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Keep Active
                </button>
                <button
                  type="button"
                  onClick={confirmDeactivation}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bg-amber-500 text-black hover:opacity-90 cursor-pointer"
                >
                  Deactivate &amp; Preserve Data
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default CompetitiveIntelligenceSection;
