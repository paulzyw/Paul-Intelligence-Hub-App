import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Download,
  FileCheck2,
  HelpCircle,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X
} from 'lucide-react';
import type {
  VEAIWorkshopQuestionsResult,
  VEEvidenceRecord,
  VEWorkshopDetailPayload,
  VEWorkshopQuestionRecord,
  VEWorkshopRecord,
  VEWorkshopReportCandidateProblem,
  VEWorkshopResponseRecord,
  VEWorkshopType,
  VEWorkspaceSection
} from '../types';
import {
  formatEvidenceTypeLabel,
  formatVEDateTime,
  valueEngineeringService
} from '../services/valueEngineeringService';
import { VEEvidenceAttachModal } from './VEEvidenceAttachModal';
import { VEStatusTag, getWorkflowStatusMeta } from './VEStatusLabel';

export interface VEDiscoveryWorkshopsViewProps {
  projectId: string;
  organizationId: string | null;
  workshops: VEWorkshopRecord[];
  initialWorkshopType?: VEWorkshopType;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

const QUESTION_LEVEL_LABELS: Record<string, string> = {
  standard: 'Level 1 · Standard',
  contextual: 'Level 1B · Contextual',
  ai_follow_up: 'Level 2 · AI Follow-Up',
  user_custom: 'Custom Question'
};

export const VEDiscoveryWorkshopsView: React.FC<VEDiscoveryWorkshopsViewProps> = ({
  projectId,
  organizationId,
  workshops,
  initialWorkshopType = 'WS-01',
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const [selectedType, setSelectedType] = useState<VEWorkshopType>(initialWorkshopType);
  const [wsDetail, setWsDetail] = useState<VEWorkshopDetailPayload | null>(null);
  const [projectEvidence, setProjectEvidence] = useState<VEEvidenceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [responseText, setResponseText] = useState('');
  const [numericValue, setNumericValue] = useState('');
  const [responseStatus, setResponseStatus] = useState<
    'draft' | 'submitted' | 'confirmed' | 'requires_clarification'
  >('submitted');
  const [savingResponse, setSavingResponse] = useState(false);

  // Attach evidence modal
  const [attachResponseId, setAttachResponseId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // AI Assistance Panel
  const [aiTab, setAiTab] = useState<'followups' | 'reports' | 'problems'>('followups');
  const [runningQuestionsAi, setRunningQuestionsAi] = useState(false);
  const [runningAnalysisAi, setRunningAnalysisAi] = useState<'VE-AI-03' | 'VE-AI-04' | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [addingQuestionIdx, setAddingQuestionIdx] = useState<number | null>(null);
  const [promotingProblemIdx, setPromotingProblemIdx] = useState<number | null>(null);
  const [reviewingReportId, setReviewingReportId] = useState<string | null>(null);
  const [togglingComplete, setTogglingComplete] = useState(false);

  // Custom question inline form
  const [showCustomQ, setShowCustomQ] = useState(false);
  const [customQText, setCustomQText] = useState('');
  const [customQWhy, setCustomQWhy] = useState('');
  const [savingCustomQ, setSavingCustomQ] = useState(false);

  useEffect(() => {
    setSelectedType(initialWorkshopType);
  }, [initialWorkshopType]);

  const loadWorkshopAndEvidence = useCallback(
    async (wsType: VEWorkshopType) => {
      setLoading(true);
      try {
        const [detailRes, evRes] = await Promise.all([
          valueEngineeringService.getWorkshopDetail(
            projectId,
            { workshop_type: wsType },
            { organizationId }
          ),
          valueEngineeringService.listEvidence(projectId, { organizationId })
        ]);
        setWsDetail(detailRes);
        setProjectEvidence(evRes.evidence || []);

        const visibleQuestions = (detailRes.questions || []).filter(
          (q) => q.status !== 'dismissed' && q.status !== 'archived'
        );
        setActiveQuestionId((prev) =>
          prev && visibleQuestions.some((q) => q.id === prev)
            ? prev
            : visibleQuestions[0]?.id || null
        );
        setSelectedReportId((prev) =>
          prev && (detailRes.reports || []).some((r) => r.id === prev)
            ? prev
            : detailRes.reports?.[0]?.id || null
        );
      } catch (err: any) {
        onError(err?.message || `Unable to load Discovery Workshop ${wsType}.`);
      } finally {
        setLoading(false);
      }
    },
    [projectId, organizationId, onError]
  );

  useEffect(() => {
    loadWorkshopAndEvidence(selectedType);
  }, [selectedType, loadWorkshopAndEvidence]);

  const activeQuestions = useMemo(
    () =>
      (wsDetail?.questions || []).filter(
        (q) => q.status !== 'dismissed' && q.status !== 'archived'
      ),
    [wsDetail]
  );

  const responseByQuestionId = useMemo(() => {
    const map = new Map<string, VEWorkshopResponseRecord>();
    for (const r of wsDetail?.responses || []) {
      map.set(r.question_id, r);
    }
    return map;
  }, [wsDetail]);

  const activeQuestion: VEWorkshopQuestionRecord | null = useMemo(
    () => activeQuestions.find((q) => q.id === activeQuestionId) || activeQuestions[0] || null,
    [activeQuestions, activeQuestionId]
  );

  const activeResponse: VEWorkshopResponseRecord | null = activeQuestion
    ? responseByQuestionId.get(activeQuestion.id) || null
    : null;

  useEffect(() => {
    if (!activeQuestion) {
      setResponseText('');
      setNumericValue('');
      setResponseStatus('submitted');
      return;
    }
    const existing = responseByQuestionId.get(activeQuestion.id);
    setResponseText(existing?.response_text || '');
    const rawVal = existing?.response_value as Record<string, unknown> | null | undefined;
    setNumericValue(
      rawVal && rawVal.numeric_value !== undefined && rawVal.numeric_value !== null
        ? String(rawVal.numeric_value)
        : ''
    );
    setResponseStatus(existing?.response_status || 'submitted');
  }, [activeQuestion, responseByQuestionId]);

  const evidenceMap = useMemo(
    () => new Map(projectEvidence.map((e) => [e.id, e])),
    [projectEvidence]
  );

  const linksForActiveResponse = useMemo(() => {
    if (!activeResponse || !wsDetail) return [];
    return (wsDetail.evidence_links || []).filter(
      (lnk) =>
        lnk.related_object_type === 'workshop_response' &&
        lnk.related_object_id === activeResponse.id
    );
  }, [activeResponse, wsDetail]);

  const latestFollowupRun = useMemo(() => {
    if (!wsDetail) return null;
    const hit = (wsDetail.ai_runs || []).find(
      (r) => r.reasoning_component_id === 'VE-AI-02' && r.output_status === 'completed'
    );
    return hit
      ? {
          runId: hit.id,
          createdAt: hit.completed_at || hit.started_at,
          payload: hit.output_payload as VEAIWorkshopQuestionsResult
        }
      : null;
  }, [wsDetail]);

  const activeReport = useMemo(() => {
    if (!wsDetail?.reports?.length) return null;
    return (
      wsDetail.reports.find((r) => r.id === selectedReportId) ||
      wsDetail.reports[0] ||
      null
    );
  }, [wsDetail, selectedReportId]);

  const buildResponseValuePayload = (): Record<string, unknown> | null => {
    if (!activeQuestion) return null;
    if (
      activeQuestion.question_type === 'numeric' ||
      activeQuestion.question_type === 'percentage' ||
      activeQuestion.question_type === 'currency'
    ) {
      const parsed = Number(numericValue);
      if (numericValue.trim() && Number.isFinite(parsed)) {
        return {
          numeric_value: parsed,
          unit:
            activeQuestion.question_type === 'percentage'
              ? '%'
              : activeQuestion.question_type === 'currency'
                ? 'USD'
                : 'count'
        };
      }
    }
    return null;
  };

  const handleSaveResponse = async () => {
    if (!wsDetail || !activeQuestion) return;
    setSavingResponse(true);
    try {
      const resVal = buildResponseValuePayload();
      await valueEngineeringService.saveWorkshopResponse(
        {
          ve_project_id: projectId,
          workshop_id: wsDetail.workshop.id,
          question_id: activeQuestion.id,
          response_text: responseText.trim() || null,
          response_value: resVal,
          response_status: responseStatus
        },
        { organizationId }
      );
      await loadWorkshopAndEvidence(selectedType);
      await onRefreshProject();
      onNotice('Saved workshop response and updated readiness metrics.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save workshop response.');
    } finally {
      setSavingResponse(false);
    }
  };

  const handleOpenAttachModal = async () => {
    if (!wsDetail || !activeQuestion) return;
    if (activeResponse) {
      setAttachResponseId(activeResponse.id);
      return;
    }
    // Create an initial draft response record so evidence can be linked cleanly
    setSavingResponse(true);
    try {
      const saved = await valueEngineeringService.saveWorkshopResponse(
        {
          ve_project_id: projectId,
          workshop_id: wsDetail.workshop.id,
          question_id: activeQuestion.id,
          response_text: responseText.trim() || null,
          response_value: buildResponseValuePayload(),
          response_status: responseText.trim() ? responseStatus : 'draft'
        },
        { organizationId }
      );
      await loadWorkshopAndEvidence(selectedType);
      setAttachResponseId(saved.response.id);
    } catch (err: any) {
      onError(err?.message || 'Failed to prepare workshop response for evidence linking.');
    } finally {
      setSavingResponse(false);
    }
  };

  const handleUnlinkEvidence = async (evidenceId: string) => {
    if (!activeResponse) return;
    try {
      await valueEngineeringService.unlinkEvidence(
        {
          ve_project_id: projectId,
          evidence_id: evidenceId,
          related_object_type: 'workshop_response',
          related_object_id: activeResponse.id
        },
        { organizationId }
      );
      await loadWorkshopAndEvidence(selectedType);
      await onRefreshProject();
      onNotice('Unlinked evidence from workshop response.');
    } catch (err: any) {
      onError(err?.message || 'Failed to unlink evidence.');
    }
  };

  const handleDownloadEvidence = async (ev: VEEvidenceRecord) => {
    setDownloadingId(ev.id);
    try {
      const signed = await valueEngineeringService.getEvidenceDownloadUrl(projectId, ev.id, {
        organizationId
      });
      const anchor = document.createElement('a');
      anchor.href = signed.signed_url;
      anchor.download = signed.file_name || ev.original_file_name || 'evidence';
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch (err: any) {
      onError(err?.message || 'Failed to generate download URL.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleRunFollowupAi = async () => {
    if (!wsDetail) return;
    setRunningQuestionsAi(true);
    try {
      await valueEngineeringService.runAiWorkshopQuestions(projectId, wsDetail.workshop.id, {
        organizationId
      });
      setAiTab('followups');
      await loadWorkshopAndEvidence(selectedType);
      onNotice(`VE-AI-02 generated targeted follow-up questions for ${selectedType}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to run VE-AI-02 Follow-up Generator.');
    } finally {
      setRunningQuestionsAi(false);
    }
  };

  const handleAddProposedFollowup = async (
    proposal: VEAIWorkshopQuestionsResult['follow_up_questions'][number],
    idx: number,
    runId: string | null
  ) => {
    if (!wsDetail) return;
    setAddingQuestionIdx(idx);
    try {
      const res = await valueEngineeringService.addWorkshopFollowupQuestion(
        {
          ve_project_id: projectId,
          workshop_id: wsDetail.workshop.id,
          question_text: proposal.question_text,
          question_description: proposal.question_description,
          question_type: proposal.question_type,
          why_it_matters: proposal.why_it_matters,
          target_gap: proposal.target_gap,
          reasoning_run_id: runId
        },
        { organizationId }
      );
      await loadWorkshopAndEvidence(selectedType);
      setActiveQuestionId(res.question.id);
      onNotice('Added follow-up question to workshop.');
    } catch (err: any) {
      onError(err?.message || 'Failed to add follow-up question.');
    } finally {
      setAddingQuestionIdx(null);
    }
  };

  const handleDismissFollowup = async (q: VEWorkshopQuestionRecord) => {
    try {
      await valueEngineeringService.updateWorkshopQuestionStatus(
        { ve_project_id: projectId, question_id: q.id, status: 'dismissed' },
        { organizationId }
      );
      await loadWorkshopAndEvidence(selectedType);
      onNotice('Dismissed follow-up question from active list.');
    } catch (err: any) {
      onError(err?.message || 'Failed to dismiss question.');
    }
  };

  const handleAddCustomQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsDetail || !customQText.trim()) return;
    setSavingCustomQ(true);
    try {
      const res = await valueEngineeringService.addWorkshopFollowupQuestion(
        {
          ve_project_id: projectId,
          workshop_id: wsDetail.workshop.id,
          question_text: customQText.trim(),
          why_it_matters: customQWhy.trim(),
          question_type: 'long_text'
        },
        { organizationId }
      );
      setCustomQText('');
      setCustomQWhy('');
      setShowCustomQ(false);
      await loadWorkshopAndEvidence(selectedType);
      setActiveQuestionId(res.question.id);
      onNotice('Added custom discovery question.');
    } catch (err: any) {
      onError(err?.message || 'Failed to add custom question.');
    } finally {
      setSavingCustomQ(false);
    }
  };

  const handleRunAnalysisAi = async (componentId: 'VE-AI-03' | 'VE-AI-04') => {
    if (!wsDetail) return;
    setRunningAnalysisAi(componentId);
    try {
      const res = await valueEngineeringService.runAiWorkshopAnalysis(
        projectId,
        wsDetail.workshop.id,
        componentId,
        { organizationId }
      );
      setAiTab('reports');
      setSelectedReportId(res.report.id);
      await loadWorkshopAndEvidence(selectedType);
      onNotice(
        `${componentId} created Workshop Report v${res.report.report_version} (Pending Review).`
      );
    } catch (err: any) {
      onError(err?.message || `Failed to run ${componentId} synthesis.`);
    } finally {
      setRunningAnalysisAi(null);
    }
  };

  const handleReviewReport = async (
    reportId: string,
    reviewStatus: 'accepted' | 'rejected'
  ) => {
    setReviewingReportId(reportId);
    try {
      await valueEngineeringService.reviewWorkshopReport(
        { ve_project_id: projectId, report_id: reportId, review_status: reviewStatus },
        { organizationId }
      );
      await loadWorkshopAndEvidence(selectedType);
      onNotice(`Marked workshop report as ${reviewStatus}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to update workshop report review.');
    } finally {
      setReviewingReportId(null);
    }
  };

  const handlePromoteProblem = async (
    candidate: VEWorkshopReportCandidateProblem,
    idx: number,
    reasoningRunId: string | null
  ) => {
    if (!wsDetail) return;
    setPromotingProblemIdx(idx);
    try {
      const created = await valueEngineeringService.promoteWorkshopFinding(
        {
          ve_project_id: projectId,
          workshop_id: wsDetail.workshop.id,
          problem_name: candidate.problem_name,
          problem_description: candidate.problem_description,
          affected_business_process: candidate.affected_business_process,
          priority: candidate.priority,
          validation_status:
            candidate.evidence_references.length > 0 ? 'evidence_available' : 'customer_reported',
          confidence_level: candidate.evidence_references.length > 0 ? 'medium' : 'low',
          reasoning_run_id: reasoningRunId,
          evidence_references: candidate.evidence_references
        },
        { organizationId }
      );
      await loadWorkshopAndEvidence(selectedType);
      setAiTab('problems');
      onNotice(`Confirmed business problem "${created.problem_name}" into project registry.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to promote business problem.');
    } finally {
      setPromotingProblemIdx(null);
    }
  };

  const handleToggleWorkshopComplete = async () => {
    if (!wsDetail) return;
    const isCompleted = wsDetail.workshop.status === 'completed';
    setTogglingComplete(true);
    try {
      if (isCompleted) {
        await valueEngineeringService.reopenWorkshop(projectId, wsDetail.workshop.id, {
          organizationId
        });
        onNotice(`Reopened ${wsDetail.workshop.workshop_type} for updates.`);
      } else {
        await valueEngineeringService.completeWorkshop(projectId, wsDetail.workshop.id, {
          organizationId
        });
        onNotice(
          `Completed ${wsDetail.workshop.workshop_type}. Open evidence gaps remain tracked in readiness indicators.`
        );
      }
      await loadWorkshopAndEvidence(selectedType);
      await onRefreshProject();
    } catch (err: any) {
      onError(err?.message || 'Failed to update workshop completion status.');
    } finally {
      setTogglingComplete(false);
    }
  };

  const currentWorkshop = wsDetail?.workshop || workshops.find((w) => w.workshop_type === selectedType);
  const existingQuestionTexts = useMemo(
    () => new Set(activeQuestions.map((q) => q.question_text.trim().toLowerCase())),
    [activeQuestions]
  );

  return (
    <div className="space-y-5">
      {/* Workshop Switcher Strip */}
      <section className="rounded-2xl border border-border bg-bg-surface p-3 overflow-x-auto">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 min-w-[640px]">
          {workshops.map((ws) => {
            const active = ws.workshop_type === selectedType;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => setSelectedType(ws.workshop_type)}
                className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'border-accent bg-accent/10 text-text-primary'
                    : 'border-border/70 bg-bg-primary/40 hover:border-accent/40 text-text-secondary hover:text-text-primary'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-mono">
                  <span className="font-bold text-accent">{ws.workshop_type}</span>
                  <span className="tabular-nums">{ws.questionnaire_completion ?? 0}%</span>
                </div>
                <div className="text-[11px] font-semibold text-text-primary truncate mt-0.5">
                  {ws.workshop_name}
                </div>
                <div className="text-[10px] text-text-secondary mt-0.5 capitalize">
                  {ws.status.replace(/_/g, ' ')}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Workshop Header & 4 Completion Indicators */}
      {currentWorkshop && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="font-mono font-bold text-accent">
                  {currentWorkshop.workshop_type}
                </span>
                <VEStatusTag {...getWorkflowStatusMeta(currentWorkshop.status)} />
              </div>
              <h2 className="text-lg font-bold text-text-primary">
                {currentWorkshop.workshop_name}
              </h2>
              <p className="text-xs text-text-secondary max-w-3xl">
                {currentWorkshop.description}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => onNavigateSection('evidence')}
                className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent/60 cursor-pointer"
              >
                Evidence Repository
              </button>
              <button
                type="button"
                disabled={togglingComplete}
                onClick={handleToggleWorkshopComplete}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  currentWorkshop.status === 'completed'
                    ? 'border border-border bg-bg-primary text-text-primary hover:border-accent'
                    : 'bg-accent text-black hover:opacity-90'
                }`}
              >
                {togglingComplete ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : currentWorkshop.status === 'completed' ? (
                  <RotateCcw className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {currentWorkshop.status === 'completed'
                    ? 'Reopen Workshop'
                    : 'Complete Workshop'}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border/70 text-xs">
            <div>
              <div className="text-[11px] text-text-secondary">Questionnaire Completion</div>
              <div className="text-base font-bold text-text-primary tabular-nums">
                {currentWorkshop.questionnaire_completion ?? 0}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-text-secondary">Evidence Completeness</div>
              <div
                className={`text-base font-bold capitalize ${
                  currentWorkshop.evidence_completeness === 'complete'
                    ? 'text-emerald-500'
                    : currentWorkshop.evidence_completeness === 'partial'
                      ? 'text-amber-500'
                      : 'text-rose-500'
                }`}
              >
                {currentWorkshop.evidence_completeness || 'insufficient'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-text-secondary">Critical Evidence Gaps</div>
              <div
                className={`text-base font-bold tabular-nums ${
                  (currentWorkshop.critical_gap_count ?? 0) === 0
                    ? 'text-emerald-500'
                    : 'text-amber-500'
                }`}
              >
                {currentWorkshop.critical_gap_count ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-text-secondary">Analytical Readiness</div>
              <div className="text-base font-bold text-text-primary capitalize">
                {(currentWorkshop.analytical_readiness || 'not_ready').replace(/_/g, ' ')}
              </div>
            </div>
          </div>
        </section>
      )}

      {loading || !wsDetail ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-text-secondary rounded-2xl border border-border bg-bg-surface">
          <Loader2 className="h-5 w-5 animate-spin text-accent" />
          <span>Loading workshop questions, responses, and AI synthesis...</span>
        </div>
      ) : (
        <div className="space-y-5">
          {/* TOP ROW: Full-Width Questions Navigator + Expanded Question Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT PANEL: Question Navigator */}
            <aside className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-border bg-bg-surface overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-text-primary">
                  Questions ({activeQuestions.length})
              </span>
              <button
                type="button"
                onClick={() => setShowCustomQ((v) => !v)}
                className="text-[11px] font-semibold text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Custom</span>
              </button>
            </div>

            {showCustomQ && (
              <form
                onSubmit={handleAddCustomQuestion}
                className="p-3 border-b border-border bg-bg-primary/50 space-y-2 text-xs"
              >
                <input
                  type="text"
                  required
                  value={customQText}
                  onChange={(e) => setCustomQText(e.target.value)}
                  placeholder="Enter custom discovery question..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                />
                <input
                  type="text"
                  value={customQWhy}
                  onChange={(e) => setCustomQWhy(e.target.value)}
                  placeholder="Why it matters (optional)..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowCustomQ(false)}
                    className="px-2 py-1 rounded border border-border text-[11px] text-text-secondary cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCustomQ}
                    className="px-2.5 py-1 rounded bg-accent text-black text-[11px] font-bold cursor-pointer"
                  >
                    {savingCustomQ ? 'Adding...' : 'Add'}
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-border max-h-[620px] overflow-y-auto custom-scrollbar-vertical">
              {activeQuestions.map((q) => {
                const isActive = activeQuestion?.id === q.id;
                const resp = responseByQuestionId.get(q.id);
                const hasAns = Boolean(
                  resp &&
                    (resp.response_text?.trim() ||
                      (resp.response_value && Object.keys(resp.response_value).length > 0))
                );
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveQuestionId(q.id)}
                    className={`w-full text-left p-3 transition-colors flex items-start gap-2 cursor-pointer ${
                      isActive ? 'bg-accent/10' : 'hover:bg-bg-primary/60'
                    }`}
                  >
                    {hasAns ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 text-text-secondary/60 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-text-secondary">
                        <span>{q.question_code || 'Q'}</span>
                        {q.is_required && <span className="text-amber-500">Required</span>}
                      </div>
                      <div className="text-xs font-medium text-text-primary line-clamp-2 mt-0.5 leading-snug">
                        {q.question_text}
                      </div>
                      <div className="text-[10px] text-text-secondary mt-1">
                        {QUESTION_LEVEL_LABELS[q.question_level] || q.question_level}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* RIGHT PANEL: Expanded Question Response + Evidence Workspace */}
          <section className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-5">
            {!activeQuestion ? (
              <div className="py-12 text-center text-xs text-text-secondary">
                Select a workshop question from the navigator to capture responses and attach evidence.
              </div>
            ) : (
              <>
                <div className="space-y-2 pb-4 border-b border-border">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-secondary">
                    <span>
                      {activeQuestion.question_code || 'Question'} ·{' '}
                      {QUESTION_LEVEL_LABELS[activeQuestion.question_level] ||
                        activeQuestion.question_level}
                    </span>
                    {activeQuestion.question_level === 'ai_follow_up' && !activeResponse && (
                      <button
                        type="button"
                        onClick={() => handleDismissFollowup(activeQuestion)}
                        className="text-text-secondary hover:text-rose-500 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                        <span>Dismiss</span>
                      </button>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-text-primary leading-snug">
                    {activeQuestion.question_text}
                  </h3>
                  {activeQuestion.question_description && (
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {activeQuestion.question_description}
                    </p>
                  )}

                  {activeQuestion.question_metadata?.why_it_matters && (
                    <div className="p-3 rounded-xl border border-border bg-bg-primary/50 text-[11px] text-text-secondary flex items-start gap-2">
                      <HelpCircle className="h-3.5 w-3.5 text-accent shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-text-primary">Why this matters: </strong>
                        {activeQuestion.question_metadata.why_it_matters}
                      </span>
                    </div>
                  )}
                </div>

                {/* Response Capture Form */}
                <div className="space-y-3 text-xs">
                  {(activeQuestion.question_type === 'numeric' ||
                    activeQuestion.question_type === 'percentage' ||
                    activeQuestion.question_type === 'currency') && (
                    <div>
                      <label className="block font-semibold text-text-primary mb-1">
                        Quantitative Observation (
                        {activeQuestion.question_type === 'percentage'
                          ? '%'
                          : activeQuestion.question_type === 'currency'
                            ? 'USD'
                            : 'Value'}
                        )
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={numericValue}
                        onChange={(e) => setNumericValue(e.target.value)}
                        placeholder="Enter observed baseline or metric value..."
                        className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary font-mono tabular-nums focus:outline-none focus:border-accent"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-text-primary mb-1">
                      Customer Findings &amp; Discovery Notes
                    </label>
                    <textarea
                      rows={5}
                      value={responseText}
                      onChange={(e) => setResponseText(e.target.value)}
                      placeholder="Record verified customer statements, workflow observations, constraints, or data sources..."
                      className="w-full px-3 py-2.5 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent leading-relaxed"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-semibold text-text-secondary">
                        Status:
                      </label>
                      <select
                        value={responseStatus}
                        onChange={(e) => setResponseStatus(e.target.value as any)}
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary"
                      >
                        <option value="draft">Draft</option>
                        <option value="submitted">Submitted (Customer Reported)</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="requires_clarification">Requires Clarification</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={savingResponse}
                      onClick={handleSaveResponse}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {savingResponse ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>Save Response</span>
                    </button>
                  </div>
                </div>

                {/* Linked Evidence Section */}
                <div className="pt-4 border-t border-border space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-text-primary inline-flex items-center gap-1.5">
                      <Paperclip className="h-3.5 w-3.5 text-accent" />
                      <span>Supporting Evidence ({linksForActiveResponse.length})</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenAttachModal}
                      disabled={savingResponse}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5 text-accent" />
                      <span>Attach / Upload Evidence</span>
                    </button>
                  </div>

                  {linksForActiveResponse.length === 0 ? (
                    <p className="text-[11px] text-text-secondary">
                      No evidence files or provenance records linked to this question yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {linksForActiveResponse.map((lnk) => {
                        const ev = evidenceMap.get(lnk.evidence_id);
                        return (
                          <li
                            key={lnk.id}
                            className="p-2.5 rounded-xl border border-border bg-bg-primary/40 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-text-primary truncate">
                                {ev ? ev.evidence_name : lnk.evidence_id}
                              </div>
                              <div className="text-[11px] text-text-secondary">
                                {ev ? formatEvidenceTypeLabel(ev.evidence_type) : 'Evidence'} ·{' '}
                                {lnk.relationship_type} ·{' '}
                                <span
                                  className={
                                    ev?.validation_status === 'validated'
                                      ? 'text-emerald-500'
                                      : 'text-amber-500'
                                  }
                                >
                                  {ev?.validation_status.replace(/_/g, ' ') || 'unreviewed'}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {ev?.storage_path && (
                                <button
                                  type="button"
                                  disabled={downloadingId === ev.id}
                                  onClick={() => handleDownloadEvidence(ev)}
                                  title="Download attached artifact"
                                  className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-accent cursor-pointer"
                                >
                                  {downloadingId === ev.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Download className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleUnlinkEvidence(lnk.evidence_id)}
                                title="Unlink evidence"
                                className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </section>

          </div>

          {/* BOTTOM SECTION: Full-Width AI Workshop Copilot */}
          <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
            {/* Unified Command Header Bar */}
            <div className="px-5 sm:px-6 py-4 border-b border-border bg-bg-primary/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center shrink-0 mt-0.5 lg:mt-0">
                  <Sparkles className="h-4 w-4 text-accent" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                    AI Workshop Copilot
                  </div>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Generate follow-up discovery questions, synthesize workshop findings, and audit evidence gaps before human promotion.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={runningQuestionsAi}
                  onClick={handleRunFollowupAi}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {runningQuestionsAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>VE-AI-02 Follow-Ups</span>
                </button>

                <button
                  type="button"
                  disabled={runningAnalysisAi !== null}
                  onClick={() => handleRunAnalysisAi('VE-AI-03')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer"
                >
                  {runningAnalysisAi === 'VE-AI-03' && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>VE-AI-03 Synthesize</span>
                </button>

                <button
                  type="button"
                  disabled={runningAnalysisAi !== null}
                  onClick={() => handleRunAnalysisAi('VE-AI-04')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer"
                >
                  {runningAnalysisAi === 'VE-AI-04' && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>VE-AI-04 Gap Audit</span>
                </button>
              </div>
            </div>

            {/* Integrated Tab Strip */}
            <div className="px-5 sm:px-6 border-b border-border flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => setAiTab('followups')}
                  className={`py-3 font-semibold border-b-2 transition-colors cursor-pointer ${
                    aiTab === 'followups'
                      ? 'border-accent text-text-primary'
                      : 'border-transparent text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Follow-Ups
                </button>
                <button
                  type="button"
                  onClick={() => setAiTab('reports')}
                  className={`py-3 font-semibold border-b-2 transition-colors cursor-pointer tabular-nums ${
                    aiTab === 'reports'
                      ? 'border-accent text-text-primary'
                      : 'border-transparent text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Reports ({wsDetail.reports.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAiTab('problems')}
                  className={`py-3 font-semibold border-b-2 transition-colors cursor-pointer tabular-nums ${
                    aiTab === 'problems'
                      ? 'border-accent text-text-primary'
                      : 'border-transparent text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Problems ({wsDetail.business_problems.length})
                </button>
              </div>

              <div className="text-[11px] font-mono text-text-secondary py-2">
                {aiTab === 'followups' && latestFollowupRun?.payload && (
                  <span>
                    Confidence:{' '}
                    <strong className="text-text-primary capitalize">
                      {latestFollowupRun.payload.confidence}
                    </strong>
                    {' · '}
                    <span className="tabular-nums">
                      {latestFollowupRun.payload.follow_up_questions.length} proposed
                    </span>
                  </span>
                )}
                {aiTab === 'reports' && activeReport && (
                  <span className="tabular-nums">
                    Active: v{activeReport.report_version} · {activeReport.report_content?.component_id || 'VE-AI-03'}
                  </span>
                )}
                {aiTab === 'problems' && (
                  <span>Feeds Steps 5–8 Root Cause &amp; Value Driver Tree</span>
                )}
              </div>
            </div>

            {/* Full-Width Tab Content */}
            <div className="p-5 sm:p-6">
              {aiTab === 'followups' && (
                <div className="text-xs">
                  {!latestFollowupRun?.payload ? (
                    <div className="py-10 rounded-xl border border-dashed border-border bg-bg-primary/20 text-center text-text-secondary space-y-1.5">
                      <MessageSquare className="h-6 w-6 mx-auto text-text-secondary/60" />
                      <p className="font-medium text-text-primary">No follow-up analysis generated yet</p>
                      <p>Run VE-AI-02 to inspect gaps and propose Level-2 follow-up questions.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                      {/* Left Column: Gap Assessment & Priority Gaps */}
                      <div className="lg:col-span-4 space-y-4">
                        <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-secondary">
                            <span className="font-bold uppercase tracking-wider text-text-primary">
                              Gap Assessment
                            </span>
                            <span>
                              Confidence:{' '}
                              <strong className="text-text-primary capitalize">
                                {latestFollowupRun.payload.confidence}
                              </strong>
                            </span>
                          </div>
                          <p className="text-text-primary leading-relaxed">
                            {latestFollowupRun.payload.analysis_summary}
                          </p>
                        </div>

                        {latestFollowupRun.payload.priority_evidence_gaps.length > 0 && (
                          <div className="p-4 rounded-xl border border-amber-500/25 bg-amber-500/5 space-y-2">
                            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-500 inline-flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              <span>Priority Evidence Gaps</span>
                            </div>
                            <ul className="list-disc pl-4 text-text-secondary space-y-1 leading-relaxed">
                              {latestFollowupRun.payload.priority_evidence_gaps.map((g, i) => (
                                <li key={i}>{g}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Right Column: Proposed Follow-Up Questions Grid */}
                      <div className="lg:col-span-8 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                            Proposed Follow-Up Questions (Human Curation)
                          </div>
                          <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                            {latestFollowupRun.payload.follow_up_questions.length} item
                            {latestFollowupRun.payload.follow_up_questions.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {latestFollowupRun.payload.follow_up_questions.map((fq, idx) => {
                            const alreadyAdded = existingQuestionTexts.has(
                              fq.question_text.trim().toLowerCase()
                            );
                            return (
                              <div
                                key={idx}
                                className="p-4 rounded-xl border border-border bg-bg-primary/40 hover:border-accent/40 transition-colors flex flex-col justify-between gap-3 h-full"
                              >
                                <div className="space-y-1.5">
                                  <div className="font-semibold text-text-primary leading-snug">
                                    {fq.question_text}
                                  </div>
                                  {fq.target_gap && (
                                    <div className="text-[11px] text-text-secondary leading-relaxed">
                                      <strong className="text-text-primary/80">Addresses:</strong>{' '}
                                      {fq.target_gap}
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center justify-end pt-2 border-t border-border/60">
                                  {alreadyAdded ? (
                                    <span className="text-[11px] text-emerald-500 font-semibold inline-flex items-center gap-1">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Added to Workshop
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={addingQuestionIdx === idx}
                                      onClick={() =>
                                        handleAddProposedFollowup(fq, idx, latestFollowupRun.runId)
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-black text-[11px] font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                    >
                                      {addingQuestionIdx === idx ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Plus className="h-3 w-3" />
                                      )}
                                      <span>Add to Workshop</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {aiTab === 'reports' && (
                <div className="space-y-4 text-xs">
                  {wsDetail.reports.length === 0 ? (
                    <div className="py-10 rounded-xl border border-dashed border-border bg-bg-primary/20 text-center text-text-secondary space-y-1.5">
                      <FileCheck2 className="h-6 w-6 mx-auto text-text-secondary/60" />
                      <p className="font-medium text-text-primary">No synthesis reports compiled yet</p>
                      <p>Run VE-AI-03 or VE-AI-04 to compile a versioned Workshop Analysis Report.</p>
                    </div>
                  ) : (
                    <>
                      {/* Report Selector & Review Toolbar */}
                      <div className="p-3.5 rounded-xl border border-border bg-bg-primary/40 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
                          <select
                            value={activeReport?.id || ''}
                            onChange={(e) => setSelectedReportId(e.target.value)}
                            aria-label="Select workshop report version"
                            className="w-full sm:max-w-md px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-xs text-text-primary font-medium"
                          >
                            {wsDetail.reports.map((r) => (
                              <option key={r.id} value={r.id}>
                                Report v{r.report_version} · {r.report_content?.component_id || 'VE-AI-03'} (
                                {r.review_status.replace(/_/g, ' ')})
                              </option>
                            ))}
                          </select>

                          {activeReport && (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                              <span className="text-text-secondary">Review Status:</span>
                              <strong
                                className={
                                  activeReport.review_status === 'accepted'
                                    ? 'text-emerald-500 capitalize'
                                    : activeReport.review_status === 'rejected'
                                      ? 'text-rose-500 capitalize'
                                      : 'text-amber-500 capitalize'
                                }
                              >
                                {activeReport.review_status.replace(/_/g, ' ')}
                              </strong>
                              <span className="text-text-secondary/60">·</span>
                              <span className="text-text-secondary tabular-nums">
                                {formatVEDateTime(activeReport.created_at)}
                              </span>
                            </div>
                          )}
                        </div>

                        {activeReport && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={reviewingReportId === activeReport.id}
                              onClick={() => handleReviewReport(activeReport.id, 'accepted')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-500 text-[11px] font-bold hover:opacity-85 disabled:opacity-50 cursor-pointer"
                            >
                              <ThumbsUp className="h-3 w-3" />
                              <span>Accept</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewingReportId === activeReport.id}
                              onClick={() => handleReviewReport(activeReport.id, 'rejected')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-500 text-[11px] font-bold hover:opacity-85 disabled:opacity-50 cursor-pointer"
                            >
                              <ThumbsDown className="h-3 w-3" />
                              <span>Reject</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {activeReport && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                          {/* Summary, Evidence Gaps & Root Cause Leads */}
                          <div
                            className={`space-y-4 ${
                              activeReport.report_content.potential_business_problems.length > 0
                                ? 'lg:col-span-5'
                                : 'lg:col-span-12'
                            }`}
                          >
                            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1.5">
                              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                                Workshop Summary
                              </div>
                              <p className="text-text-primary leading-relaxed">
                                {activeReport.report_content.workshop_summary}
                              </p>
                            </div>

                            {activeReport.report_content.evidence_gaps.length > 0 && (
                              <div className="p-4 rounded-xl border border-amber-500/25 bg-amber-500/5 space-y-2">
                                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-500 inline-flex items-center gap-1.5">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  <span>Documented Evidence Gaps</span>
                                </div>
                                <ul className="list-disc pl-4 text-text-secondary space-y-1 leading-relaxed">
                                  {activeReport.report_content.evidence_gaps.map((g, idx) => (
                                    <li key={idx}>{g}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {activeReport.report_content.potential_root_causes.length > 0 && (
                              <div className="p-4 rounded-xl border border-border bg-bg-primary/30 space-y-2">
                                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                                  Root Cause Leads (Phase 5 Registry)
                                </div>
                                <ul className="list-disc pl-4 text-text-secondary space-y-1 leading-relaxed">
                                  {activeReport.report_content.potential_root_causes.map((rc, idx) => (
                                    <li key={idx}>{rc}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>

                          {/* Candidate Business Problems Grid */}
                          {activeReport.report_content.potential_business_problems.length > 0 && (
                            <div className="lg:col-span-7 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                                  Candidate Business Problems (Human Promotion Required)
                                </div>
                                <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                                  {activeReport.report_content.potential_business_problems.length} candidate
                                  {activeReport.report_content.potential_business_problems.length === 1 ? '' : 's'}
                                </span>
                              </div>

                              <div
                                className={`grid grid-cols-1 gap-3 ${
                                  activeReport.report_content.potential_business_problems.length > 1
                                    ? 'xl:grid-cols-2'
                                    : ''
                                }`}
                              >
                                {activeReport.report_content.potential_business_problems.map(
                                  (prob, idx) => (
                                    <div
                                      key={idx}
                                      className="p-4 rounded-xl border border-border bg-bg-primary/40 hover:border-accent/40 transition-colors flex flex-col justify-between gap-3 h-full"
                                    >
                                      <div className="space-y-1.5">
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="font-bold text-text-primary leading-snug">
                                            {prob.problem_name}
                                          </div>
                                          <span className="text-[10px] font-mono font-semibold uppercase text-amber-500 shrink-0">
                                            {prob.priority}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-text-secondary leading-relaxed">
                                          {prob.problem_description}
                                        </p>
                                      </div>

                                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                                        <span className="text-[10px] text-text-secondary truncate">
                                          Process: {prob.affected_business_process || 'Unspecified'}
                                        </span>
                                        <button
                                          type="button"
                                          disabled={promotingProblemIdx === idx}
                                          onClick={() =>
                                            handlePromoteProblem(
                                              prob,
                                              idx,
                                              activeReport.reasoning_run_id
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent text-black text-[11px] font-bold hover:opacity-90 disabled:opacity-50 shrink-0 cursor-pointer"
                                        >
                                          {promotingProblemIdx === idx ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            <ArrowUpRight className="h-3 w-3" />
                                          )}
                                          <span>Promote Problem</span>
                                        </button>
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {aiTab === 'problems' && (
                <div className="space-y-4 text-xs">
                  <div className="p-3 rounded-xl border border-border bg-bg-primary/40 text-[11px] text-text-secondary flex items-center gap-2">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span>
                      Confirmed Business Problems here feed directly into Step 5–8 Root Cause &amp; Value Driver Tree architecture.
                    </span>
                  </div>

                  {wsDetail.business_problems.length === 0 ? (
                    <div className="py-10 rounded-xl border border-dashed border-border bg-bg-primary/20 text-center text-text-secondary">
                      No business problems promoted yet. Synthesize WS-02 findings and promote verified problems from the Reports tab.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                      {wsDetail.business_problems.map((prob) => (
                        <div
                          key={prob.id}
                          className="p-4 rounded-xl border border-border bg-bg-primary/40 flex flex-col justify-between gap-3 h-full"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-bold text-text-primary leading-snug">
                                {prob.problem_name}
                              </div>
                              <span className="text-[10px] font-mono font-semibold uppercase text-amber-500 shrink-0">
                                {prob.priority}
                              </span>
                            </div>
                            {prob.problem_description && (
                              <p className="text-[11px] text-text-secondary leading-relaxed">
                                {prob.problem_description}
                              </p>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-text-secondary pt-2 border-t border-border/60">
                            Status: {prob.validation_status.replace(/_/g, ' ')} · Conf:{' '}
                            {prob.confidence_level}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {attachResponseId && activeQuestion && wsDetail && (
        <VEEvidenceAttachModal
          isOpen={true}
          projectId={projectId}
          organizationId={organizationId}
          targetType="workshop_response"
          targetId={attachResponseId}
          targetLabel={`${wsDetail.workshop.workshop_type} · ${activeQuestion.question_code || 'Question'}`}
          workshopId={wsDetail.workshop.id}
          defaultEvidenceType="customer_reported"
          onClose={() => setAttachResponseId(null)}
          onAttached={async ({ evidence }) => {
            await loadWorkshopAndEvidence(selectedType);
            await onRefreshProject();
            onNotice(`Attached "${evidence.evidence_name}" to ${wsDetail.workshop.workshop_type}.`);
          }}
          onError={onError}
        />
      )}
    </div>
  );
};
