import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isValidAuthenticatedRevOSUserId,
  resolveRevenueIntelligenceUserScope,
  subscribeRevenueIntelligenceUserChange
} from '../services/revenueIntelligenceLayerService';
import {
  revenueIntelligenceService,
  type RITabId
} from '../services/revenueIntelligenceService';
import type {
  RIActionRecord,
  RIActionStatus,
  RIAnalysisConfigInput,
  RIAnalysisRun,
  RIAnalysisRunListItem,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIFeedbackType,
  RIInsightRecord,
  RIOutcomeClassification,
  RIPriority,
  RIRecommendationDecisionStatus,
  RITargetDomain
} from '../types/revenueIntelligence.types';

export const EXECUTION_STAGE_LABELS = [
  'Gathering scoped cross-engine signals',
  'Evaluating 7-dimension Data Maturity & Analytical Readiness',
  'Computing deterministic KPIs & currency-safe cohorts',
  'Running Gemini cross-engine analytical synthesis',
  'Validating evidence references & preparing intelligence report'
];

export const DEFAULT_ANALYSIS_CONFIG: RIAnalysisConfigInput = {
  analysis_title: '',
  analysis_scope: 'full',
  selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
  time_period: 'All Time',
  date_from: null,
  date_to: null,
  filters: {},
  follow_up_question: ''
};

export function useRevenueIntelligence(profileUserId?: string | null) {
  const [authorizedUserId, setAuthorizedUserId] = useState<string | null>(() =>
    isValidAuthenticatedRevOSUserId(profileUserId) ? profileUserId : null
  );
  const [verifyingScope, setVerifyingScope] = useState<boolean>(true);
  const [initialLoading, setInitialLoading] = useState<boolean>(false);
  const [refreshingReadiness, setRefreshingReadiness] = useState<boolean>(false);

  const [liveKpis, setLiveKpis] = useState<RIDeterministicKPIs | null>(null);
  const [liveMaturity, setLiveMaturity] = useState<RIDataMaturityEvaluation | null>(null);
  const [activeRun, setActiveRun] = useState<RIAnalysisRun | null>(null);
  const [viewSnapshotTelemetry, setViewSnapshotTelemetry] = useState<boolean>(false);
  const [savedAnalyses, setSavedAnalyses] = useState<RIAnalysisRunListItem[]>([]);
  const [actions, setActions] = useState<RIActionRecord[]>([]);

  const [activeTab, setActiveTabState] = useState<RITabId>('overview');
  const [lastConfig, setLastConfig] = useState<RIAnalysisConfigInput>(DEFAULT_ANALYSIS_CONFIG);

  const [isRunningAnalysis, setIsRunningAnalysis] = useState<boolean>(false);
  const [runningStageIndex, setRunningStageIndex] = useState<number>(0);
  const [isSavingAnalysis, setIsSavingAnalysis] = useState<boolean>(false);
  const [loadingRunId, setLoadingRunId] = useState<string | null>(null);
  const [deletingRunId, setDeletingRunId] = useState<string | null>(null);
  const [mutatingRecommendationUid, setMutatingRecommendationUid] = useState<string | null>(null);
  const [mutatingActionUid, setMutatingActionUid] = useState<string | null>(null);
  const [submittingFeedbackUid, setSubmittingFeedbackUid] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const stageTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const wipeWorkspaceMemory = useCallback(() => {
    setLiveKpis(null);
    setLiveMaturity(null);
    setActiveRun(null);
    setViewSnapshotTelemetry(false);
    setSavedAnalyses([]);
    setActions([]);
    setErrorMessage(null);
    setStatusNotice(null);
  }, []);

  // Verify user scope & subscribe to account switch / sign-out cleanup
  useEffect(() => {
    let active = true;

    const verify = async () => {
      setVerifyingScope(true);
      const scope = await resolveRevenueIntelligenceUserScope(profileUserId ?? null);
      if (!active) return;
      if (!scope.authorized || !scope.userId) {
        setAuthorizedUserId(null);
        wipeWorkspaceMemory();
      } else {
        setAuthorizedUserId(scope.userId);
      }
      setVerifyingScope(false);
    };

    verify();

    const unsubscribe = subscribeRevenueIntelligenceUserChange((nextUserId) => {
      if (!active) return;
      wipeWorkspaceMemory();
      if (!isValidAuthenticatedRevOSUserId(nextUserId)) {
        setAuthorizedUserId(null);
      } else if (!profileUserId || nextUserId === profileUserId) {
        setAuthorizedUserId(nextUserId);
      } else {
        setAuthorizedUserId(null);
      }
    });

    return () => {
      active = false;
      unsubscribe();
      if (stageTimerRef.current) {
        clearInterval(stageTimerRef.current);
      }
    };
  }, [profileUserId, wipeWorkspaceMemory]);

  const setActiveTab = useCallback(
    (tab: RITabId) => {
      setActiveTabState(tab);
      if (authorizedUserId) {
        revenueIntelligenceService.writeLastActiveTab(authorizedUserId, tab);
      }
    },
    [authorizedUserId]
  );

  // Initial bootstrap once authorizedUserId is resolved
  useEffect(() => {
    if (!authorizedUserId) return;
    let active = true;

    const savedTab = revenueIntelligenceService.readLastActiveTab(authorizedUserId);
    if (savedTab) {
      setActiveTabState(savedTab);
    }

    const bootstrap = async () => {
      setInitialLoading(true);
      setErrorMessage(null);
      try {
        const [readinessRes, historyList, actionList] = await Promise.all([
          revenueIntelligenceService.evaluateReadiness(DEFAULT_ANALYSIS_CONFIG, authorizedUserId),
          revenueIntelligenceService.listSavedAnalyses(authorizedUserId),
          revenueIntelligenceService.listActions(authorizedUserId)
        ]);
        if (!active) return;
        setLiveKpis(readinessRes.kpis);
        setLiveMaturity(readinessRes.maturity);
        setSavedAnalyses(historyList);
        setActions(actionList);

        // Prefer unsaved preview if user ran analysis before navigating away; otherwise load latest saved run
        const preview = revenueIntelligenceService.readUnsavedPreviewRun(authorizedUserId);
        if (preview) {
          setActiveRun(preview);
        } else if (historyList.length > 0) {
          const latest = await revenueIntelligenceService.getAnalysisDetail(
            historyList[0].analysis_id,
            authorizedUserId
          );
          if (active) {
            setActiveRun(latest);
          }
        }
      } catch (err: unknown) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to load Revenue Intelligence workspace.';
        setErrorMessage(msg);
      } finally {
        if (active) {
          setInitialLoading(false);
        }
      }
    };

    bootstrap();

    return () => {
      active = false;
    };
  }, [authorizedUserId]);

  const refreshReadiness = useCallback(
    async (config?: Partial<RIAnalysisConfigInput>) => {
      if (!authorizedUserId) return;
      setRefreshingReadiness(true);
      setErrorMessage(null);
      try {
        const res = await revenueIntelligenceService.evaluateReadiness(
          config || lastConfig,
          authorizedUserId
        );
        setLiveKpis(res.kpis);
        setLiveMaturity(res.maturity);
        setViewSnapshotTelemetry(false);
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to refresh readiness.');
      } finally {
        setRefreshingReadiness(false);
      }
    },
    [authorizedUserId, lastConfig]
  );

  const runAnalysis = useCallback(
    async (config: RIAnalysisConfigInput): Promise<RIAnalysisRun | null> => {
      if (!authorizedUserId) return null;
      setIsRunningAnalysis(true);
      setRunningStageIndex(0);
      setErrorMessage(null);
      setStatusNotice(null);
      setLastConfig(config);

      if (stageTimerRef.current) clearInterval(stageTimerRef.current);
      stageTimerRef.current = setInterval(() => {
        setRunningStageIndex((prev) => (prev < EXECUTION_STAGE_LABELS.length - 1 ? prev + 1 : prev));
      }, 1500);

      try {
        const generated = await revenueIntelligenceService.runAnalysis(config, authorizedUserId);
        setRunningStageIndex(EXECUTION_STAGE_LABELS.length - 1);
        setActiveRun(generated);
        setLiveKpis(generated.kpi_snapshot);
        setLiveMaturity(generated.maturity);
        setViewSnapshotTelemetry(false);
        revenueIntelligenceService.writeUnsavedPreviewRun(authorizedUserId, generated);
        setStatusNotice(
          generated.execution_status === 'insufficient_data'
            ? 'Pre-flight gate halted synthesis due to insufficient data across selected domains.'
            : 'Analysis generated as a preview. Click "Save Insights" to store it permanently in Supabase.'
        );
        return generated;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to run Revenue Intelligence analysis.');
        return null;
      } finally {
        if (stageTimerRef.current) {
          clearInterval(stageTimerRef.current);
          stageTimerRef.current = null;
        }
        setIsRunningAnalysis(false);
      }
    },
    [authorizedUserId]
  );

  const saveActiveRun = useCallback(
    async (customTitle?: string): Promise<RIAnalysisRun | null> => {
      if (!authorizedUserId || !activeRun) return null;
      setIsSavingAnalysis(true);
      setErrorMessage(null);
      setStatusNotice(null);
      try {
        const saved = await revenueIntelligenceService.saveAnalysis(
          activeRun,
          customTitle,
          authorizedUserId
        );
        setActiveRun(saved);
        revenueIntelligenceService.clearUnsavedPreviewRun(authorizedUserId);
        const updatedList = await revenueIntelligenceService.listSavedAnalyses(authorizedUserId);
        setSavedAnalyses(updatedList);
        setStatusNotice('Analysis and generated insights saved permanently to your isolated workspace.');
        return saved;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to save analysis insights.');
        return null;
      } finally {
        setIsSavingAnalysis(false);
      }
    },
    [authorizedUserId, activeRun]
  );

  const loadSavedAnalysis = useCallback(
    async (analysisId: string): Promise<RIAnalysisRun | null> => {
      if (!authorizedUserId) return null;
      setLoadingRunId(analysisId);
      setErrorMessage(null);
      setStatusNotice(null);
      try {
        const detail = await revenueIntelligenceService.getAnalysisDetail(analysisId, authorizedUserId);
        setActiveRun(detail);
        setViewSnapshotTelemetry(true);
        revenueIntelligenceService.clearUnsavedPreviewRun(authorizedUserId);
        setStatusNotice(`Loaded saved analysis "${detail.analysis_title}".`);
        return detail;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load saved analysis.');
        return null;
      } finally {
        setLoadingRunId(null);
      }
    },
    [authorizedUserId]
  );

  const deleteSavedAnalysis = useCallback(
    async (analysisId: string): Promise<boolean> => {
      if (!authorizedUserId) return false;
      setDeletingRunId(analysisId);
      setErrorMessage(null);
      setStatusNotice(null);
      try {
        await revenueIntelligenceService.deleteAnalysis(analysisId, authorizedUserId);
        const remaining = await revenueIntelligenceService.listSavedAnalyses(authorizedUserId);
        setSavedAnalyses(remaining);

        if (activeRun?.analysis_id === analysisId) {
          setViewSnapshotTelemetry(false);
          if (remaining.length > 0) {
            const nextDetail = await revenueIntelligenceService.getAnalysisDetail(
              remaining[0].analysis_id,
              authorizedUserId
            );
            setActiveRun(nextDetail);
          } else {
            setActiveRun(null);
          }
        }
        setStatusNotice('Saved analysis permanently deleted.');
        return true;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to delete saved analysis.');
        return false;
      } finally {
        setDeletingRunId(null);
      }
    },
    [authorizedUserId, activeRun?.analysis_id]
  );

  const decideRecommendation = useCallback(
    async (params: {
      recommendation_uid: string;
      decision_status: RIRecommendationDecisionStatus;
      modified_text?: string;
      decision_notes?: string;
    }) => {
      if (!authorizedUserId) return null;
      setMutatingRecommendationUid(params.recommendation_uid);
      setErrorMessage(null);
      try {
        const updated = await revenueIntelligenceService.updateRecommendationDecision(
          params,
          authorizedUserId
        );
        setActiveRun((prev) =>
          prev
            ? {
                ...prev,
                recommendations: prev.recommendations.map((rec) =>
                  rec.recommendation_uid === updated.recommendation_uid ? updated : rec
                )
              }
            : prev
        );
        setStatusNotice(`Recommendation marked as ${updated.decision_status}.`);
        return updated;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to update recommendation decision.');
        return null;
      } finally {
        setMutatingRecommendationUid(null);
      }
    },
    [authorizedUserId]
  );

  const createAction = useCallback(
    async (params: {
      analysis_id?: string | null;
      recommendation_uid?: string | null;
      title: string;
      description?: string;
      target_domain: RITargetDomain;
      owner: string;
      due_date?: string | null;
      priority: RIPriority;
    }) => {
      if (!authorizedUserId) return null;
      setErrorMessage(null);
      try {
        const created = await revenueIntelligenceService.createAction(params, authorizedUserId);
        setActions((prev) => [created, ...prev]);
        setStatusNotice('Execution action created.');
        return created;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to create action.');
        return null;
      }
    },
    [authorizedUserId]
  );

  const updateActionStatus = useCallback(
    async (params: {
      action_uid: string;
      status: RIActionStatus;
      note?: string;
      completion_notes?: string;
    }) => {
      if (!authorizedUserId) return null;
      setMutatingActionUid(params.action_uid);
      setErrorMessage(null);
      try {
        const updated = await revenueIntelligenceService.updateActionStatus(params, authorizedUserId);
        setActions((prev) =>
          prev.map((a) =>
            a.action_uid === updated.action_uid ? { ...updated, outcomes: a.outcomes || [] } : a
          )
        );
        setStatusNotice(`Action moved to ${updated.status}.`);
        return updated;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to update action status.');
        return null;
      } finally {
        setMutatingActionUid(null);
      }
    },
    [authorizedUserId]
  );

  const deleteAction = useCallback(
    async (actionUid: string) => {
      if (!authorizedUserId) return false;
      setMutatingActionUid(actionUid);
      setErrorMessage(null);
      try {
        await revenueIntelligenceService.deleteAction(actionUid, authorizedUserId);
        setActions((prev) => prev.filter((a) => a.action_uid !== actionUid));
        setStatusNotice('Action deleted.');
        return true;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to delete action.');
        return false;
      } finally {
        setMutatingActionUid(null);
      }
    },
    [authorizedUserId]
  );

  const recordActionOutcome = useCallback(
    async (params: {
      action_uid: string;
      outcome_classification: RIOutcomeClassification;
      observed_result: string;
      observed_metrics?: Record<string, string | number>;
      notes?: string;
    }) => {
      if (!authorizedUserId) return null;
      setMutatingActionUid(params.action_uid);
      setErrorMessage(null);
      try {
        const outcome = await revenueIntelligenceService.recordActionOutcome(params, authorizedUserId);
        setActions((prev) =>
          prev.map((a) =>
            a.action_uid === params.action_uid
              ? { ...a, outcomes: [outcome, ...(a.outcomes || [])] }
              : a
          )
        );
        setStatusNotice('Observed execution outcome recorded for future learning.');
        return outcome;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to record action outcome.');
        return null;
      } finally {
        setMutatingActionUid(null);
      }
    },
    [authorizedUserId]
  );

  const submitFeedback = useCallback(
    async (params: {
      insight_uid: string;
      analysis_id: string;
      feedback_type: RIFeedbackType;
      comment?: string;
      context_note?: string;
    }) => {
      if (!authorizedUserId) return null;
      setSubmittingFeedbackUid(params.insight_uid);
      setErrorMessage(null);
      try {
        const feedback = await revenueIntelligenceService.submitFeedback(params, authorizedUserId);
        setActiveRun((prev) =>
          prev
            ? {
                ...prev,
                insights: prev.insights.map((ins: RIInsightRecord) =>
                  ins.insight_uid === params.insight_uid ? { ...ins, user_feedback: feedback } : ins
                )
              }
            : prev
        );
        setStatusNotice(`Feedback ("${feedback.feedback_type}") saved.`);
        return feedback;
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to submit insight feedback.');
        return null;
      } finally {
        setSubmittingFeedbackUid(null);
      }
    },
    [authorizedUserId]
  );

  // Always show fresh live workspace telemetry unless viewing a specific historical snapshot from History
  const displayKpis = useMemo(
    () =>
      viewSnapshotTelemetry && activeRun?.kpi_snapshot
        ? activeRun.kpi_snapshot
        : liveKpis || activeRun?.kpi_snapshot || null,
    [viewSnapshotTelemetry, activeRun, liveKpis]
  );
  const displayMaturity = useMemo(
    () =>
      viewSnapshotTelemetry && activeRun?.maturity
        ? activeRun.maturity
        : liveMaturity || activeRun?.maturity || null,
    [viewSnapshotTelemetry, activeRun, liveMaturity]
  );

  const clearError = useCallback(() => setErrorMessage(null), []);
  const clearNotice = useCallback(() => setStatusNotice(null), []);

  return {
    authorizedUserId,
    verifyingScope,
    initialLoading,
    refreshingReadiness,
    liveKpis,
    liveMaturity,
    displayKpis,
    displayMaturity,
    activeRun,
    savedAnalyses,
    actions,
    activeTab,
    setActiveTab,
    lastConfig,
    isRunningAnalysis,
    runningStageIndex,
    isSavingAnalysis,
    loadingRunId,
    deletingRunId,
    mutatingRecommendationUid,
    mutatingActionUid,
    submittingFeedbackUid,
    errorMessage,
    statusNotice,
    clearError,
    clearNotice,
    refreshReadiness,
    runAnalysis,
    saveActiveRun,
    loadSavedAnalysis,
    deleteSavedAnalysis,
    decideRecommendation,
    createAction,
    updateActionStatus,
    deleteAction,
    recordActionOutcome,
    submitFeedback
  };
}
