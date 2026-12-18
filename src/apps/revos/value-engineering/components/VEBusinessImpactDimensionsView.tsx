import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Edit3,
  Loader2,
  Paperclip,
  Plus,
  Save,
  Sparkles,
  Trash2
} from 'lucide-react';
import { getVEConfigurationService } from '../config';
import type { VEDimensionDefinition } from '../config/types';
import {
  VE_BUSINESS_IMPACT_TYPE_OPTIONS,
  VE_DIMENSION_RELEVANCE_OPTIONS,
  VE_DIMENSION_STATUS_OPTIONS,
  VE_IMPACT_VALIDATION_OPTIONS,
  valueEngineeringService
} from '../services/valueEngineeringService';
import type {
  VEAIImpactAndDimensionResult,
  VEBusinessImpactRecord,
  VEBusinessImpactType,
  VEConfidenceLevel,
  VEDimensionAssessmentRecord,
  VEDimensionAssessmentStatus,
  VEDimensionPriorityLevel,
  VEDimensionRelevanceLevel,
  VEProjectDetailPayload,
  VEWorkspaceSection
} from '../types';
import { VEEvidenceAttachModal } from './VEEvidenceAttachModal';

export interface VEBusinessImpactDimensionsViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

interface DimensionDraftState {
  relevant_subdimension_ids: string[];
  relevance_level: VEDimensionRelevanceLevel;
  priority_level: VEDimensionPriorityLevel;
  assessment_status: VEDimensionAssessmentStatus;
  assessment_summary: string;
}

export const VEBusinessImpactDimensionsView: React.FC<VEBusinessImpactDimensionsViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const { project, workflow_steps } = detail;
  const problems = detail.business_problems || [];
  const rootCauses = detail.root_causes || [];
  const impacts = detail.business_impacts || [];
  const dimensionAssessments = detail.dimension_assessments || [];
  const evidenceLinks = detail.evidence_links || [];
  const step6 = workflow_steps.find((s) => s.step_number === 6);

  const canonicalDimensions: VEDimensionDefinition[] = useMemo(() => {
    try {
      return getVEConfigurationService().listDimensions();
    } catch {
      return [];
    }
  }, []);

  const assessmentByDimId = useMemo(
    () => new Map<string, VEDimensionAssessmentRecord>(dimensionAssessments.map((a) => [a.dimension_id, a])),
    [dimensionAssessments]
  );

  const [activeTab, setActiveTab] = useState<'dimensions' | 'impacts'>('dimensions');
  const [expandedDimId, setExpandedDimId] = useState<string | null>(
    canonicalDimensions[0]?.dimension_id || null
  );
  const [dimDrafts, setDimDrafts] = useState<Record<string, DimensionDraftState>>({});
  const [savingDimId, setSavingDimId] = useState<string | null>(null);

  // Business Impact editor state
  const [impactEditorOpen, setImpactEditorOpen] = useState(false);
  const [editingImpactId, setEditingImpactId] = useState<string | null>(null);
  const [impProblemId, setImpProblemId] = useState<string>(problems[0]?.id || '');
  const [impRootCauseId, setImpRootCauseId] = useState<string>('');
  const [impName, setImpName] = useState('');
  const [impDesc, setImpDesc] = useState('');
  const [impType, setImpType] = useState<VEBusinessImpactType>('operational');
  const [impDimensionId, setImpDimensionId] = useState<string>(
    canonicalDimensions[0]?.dimension_id || 'VE-D01'
  );
  const [impSeverity, setImpSeverity] = useState<'critical' | 'high' | 'medium' | 'low'>('medium');
  const [impRecurrence, setImpRecurrence] = useState<'recurring' | 'one_time' | 'milestone'>('recurring');
  const [impScope, setImpScope] = useState('');
  const [impStatus, setImpStatus] = useState('under_review');
  const [impConfidence, setImpConfidence] = useState<VEConfidenceLevel>('unvalidated');
  const [savingImpact, setSavingImpact] = useState(false);

  const [runningAi, setRunningAi] = useState(false);
  const [adoptingKey, setAdoptingKey] = useState<string | null>(null);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [attachTarget, setAttachTarget] = useState<{ id: string; label: string } | null>(null);

  const latestAiRun = useMemo(() => {
    const runs = detail.latest_ai_analytical_runs || [];
    return (
      runs.find(
        (r) =>
          r.reasoning_component_id === 'VE-AI-05' &&
          (r.output_payload?.analysis_kind === 'impact_and_dimension_analysis' ||
            Array.isArray(r.output_payload?.recommended_dimensions))
      ) || null
    );
  }, [detail.latest_ai_analytical_runs]);

  const aiResult = latestAiRun?.output_payload as VEAIImpactAndDimensionResult | null | undefined;

  const getDimDraft = (dimId: string): DimensionDraftState => {
    if (dimDrafts[dimId]) return dimDrafts[dimId];
    const saved = assessmentByDimId.get(dimId);
    return {
      relevant_subdimension_ids: saved?.relevant_subdimension_ids || [],
      relevance_level: saved?.relevance_level || 'medium',
      priority_level: saved?.priority_level || 'medium',
      assessment_status: saved?.assessment_status || 'not_assessed',
      assessment_summary: saved?.assessment_summary || ''
    };
  };

  const patchDimDraft = (dimId: string, patch: Partial<DimensionDraftState>) => {
    setDimDrafts((prev) => ({
      ...prev,
      [dimId]: { ...getDimDraft(dimId), ...patch }
    }));
  };

  const handleSaveDimension = async (dimId: string) => {
    const draft = getDimDraft(dimId);
    setSavingDimId(dimId);
    try {
      await valueEngineeringService.upsertDimensionAssessment(
        {
          ve_project_id: project.id,
          dimension_id: dimId,
          relevant_subdimension_ids: draft.relevant_subdimension_ids,
          relevance_level: draft.relevance_level,
          priority_level: draft.priority_level,
          assessment_status:
            draft.assessment_status === 'not_assessed' ? 'selected' : draft.assessment_status,
          assessment_summary: draft.assessment_summary
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Saved assessment for ${dimId}.`);
    } catch (err: any) {
      onError(err?.message || `Failed to save dimension assessment for ${dimId}.`);
    } finally {
      setSavingDimId(null);
    }
  };

  const resetImpactForm = (existing?: VEBusinessImpactRecord) => {
    if (existing) {
      setEditingImpactId(existing.id);
      setImpProblemId(existing.business_problem_id);
      setImpRootCauseId(existing.root_cause_id || '');
      setImpName(existing.impact_name);
      setImpDesc(existing.impact_description || '');
      setImpType((existing.impact_type as VEBusinessImpactType) || 'operational');
      setImpDimensionId(existing.related_dimension_id || canonicalDimensions[0]?.dimension_id || 'VE-D01');
      setImpSeverity((existing.impact_value?.severity as any) || 'medium');
      setImpRecurrence((existing.impact_value?.recurrence as any) || 'recurring');
      setImpScope(String(existing.impact_value?.affected_scope || ''));
      setImpStatus(existing.validation_status || 'under_review');
      setImpConfidence(existing.confidence_level || 'unvalidated');
    } else {
      setEditingImpactId(null);
      setImpProblemId(problems[0]?.id || '');
      setImpRootCauseId('');
      setImpName('');
      setImpDesc('');
      setImpType('operational');
      setImpDimensionId(canonicalDimensions[0]?.dimension_id || 'VE-D01');
      setImpSeverity('medium');
      setImpRecurrence('recurring');
      setImpScope('');
      setImpStatus('under_review');
      setImpConfidence('unvalidated');
    }
    setImpactEditorOpen(true);
  };

  const handleSaveImpact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impProblemId || !impName.trim()) {
      onError('Select a parent Business Problem and provide an impact title.');
      return;
    }
    setSavingImpact(true);
    try {
      await valueEngineeringService.upsertBusinessImpact(
        {
          ve_project_id: project.id,
          impact_id: editingImpactId || undefined,
          business_problem_id: impProblemId,
          root_cause_id: impRootCauseId || null,
          impact_name: impName.trim(),
          impact_description: impDesc.trim(),
          impact_type: impType,
          related_dimension_id: impDimensionId || null,
          impact_value: {
            severity: impSeverity,
            recurrence: impRecurrence,
            affected_scope: impScope.trim()
          },
          validation_status: impStatus,
          confidence_level: impConfidence
        },
        { organizationId }
      );
      setImpactEditorOpen(false);
      await onRefreshProject();
      onNotice(editingImpactId ? 'Updated Business Impact.' : 'Added Business Impact.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save Business Impact.');
    } finally {
      setSavingImpact(false);
    }
  };

  const handleConfirmImpact = async (imp: VEBusinessImpactRecord) => {
    try {
      await valueEngineeringService.upsertBusinessImpact(
        {
          ve_project_id: project.id,
          impact_id: imp.id,
          business_problem_id: imp.business_problem_id,
          root_cause_id: imp.root_cause_id,
          impact_name: imp.impact_name,
          impact_description: imp.impact_description,
          impact_type: imp.impact_type,
          related_dimension_id: imp.related_dimension_id,
          impact_value: imp.impact_value,
          validation_status: 'confirmed',
          confidence_level: imp.confidence_level
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Confirmed Business Impact "${imp.impact_name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to confirm Business Impact.');
    }
  };

  const handleDeleteImpact = async (impactId: string, name: string) => {
    try {
      await valueEngineeringService.deleteBusinessImpact(project.id, impactId, { organizationId });
      await onRefreshProject();
      onNotice(`Removed Business Impact "${name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to delete Business Impact.');
    }
  };

  const handleRunAi = async () => {
    if (problems.length === 0) {
      onError('Add at least one Business Problem in Step 5 before running VE-AI-05.');
      return;
    }
    setRunningAi(true);
    try {
      await valueEngineeringService.runAiImpactAndDimensionAnalysis(project.id, { organizationId });
      await onRefreshProject();
      onNotice('VE-AI-05 Dimension & Business Impact Assessment completed.');
    } catch (err: any) {
      onError(err?.message || 'Failed to run VE-AI-05 assessment.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleApplyAiDimension = async (
    rec: VEAIImpactAndDimensionResult['recommended_dimensions'][number]
  ) => {
    setAdoptingKey(`dim-${rec.dimension_id}`);
    try {
      await valueEngineeringService.upsertDimensionAssessment(
        {
          ve_project_id: project.id,
          dimension_id: rec.dimension_id,
          relevant_subdimension_ids: rec.relevant_subdimension_ids,
          relevance_level: rec.relevance_level,
          priority_level: rec.priority_level,
          assessment_status: 'recommended',
          assessment_summary: rec.assessment_summary,
          reasoning_run_id: latestAiRun?.id || null
        },
        { organizationId }
      );
      setDimDrafts((prev) => {
        const next = { ...prev };
        delete next[rec.dimension_id];
        return next;
      });
      await onRefreshProject();
      onNotice(`Applied AI draft recommendation to ${rec.dimension_id} (review & validate when ready).`);
    } catch (err: any) {
      onError(err?.message || 'Failed to apply dimension recommendation.');
    } finally {
      setAdoptingKey(null);
    }
  };

  const handleAdoptAiImpact = async (
    idx: number,
    cand: VEAIImpactAndDimensionResult['candidate_business_impacts'][number]
  ) => {
    setAdoptingKey(`imp-${idx}`);
    try {
      await valueEngineeringService.upsertBusinessImpact(
        {
          ve_project_id: project.id,
          business_problem_id: cand.business_problem_id,
          root_cause_id: cand.root_cause_id,
          impact_name: cand.impact_name,
          impact_description: cand.impact_description,
          impact_type: cand.impact_type,
          related_dimension_id: cand.related_dimension_id,
          impact_value: {
            severity: cand.severity,
            recurrence: cand.recurrence
          },
          validation_status: 'under_review',
          confidence_level: cand.confidence,
          reasoning_run_id: latestAiRun?.id || null
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Adopted "${cand.impact_name}" as a draft Business Impact.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to adopt candidate impact.');
    } finally {
      setAdoptingKey(null);
    }
  };

  const handleMarkStepComplete = async () => {
    setUpdatingStep(true);
    try {
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 6,
          workflow_status: step6?.workflow_status === 'completed' ? 'in_progress' : 'completed'
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(
        step6?.workflow_status === 'completed'
          ? 'Reopened Step 6 for updates.'
          : 'Marked Step 6 (Business Impacts & VE Dimensions) as Completed.'
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to update Step 6 status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const problemNameMap = useMemo(() => new Map(problems.map((p) => [p.id, p.problem_name])), [problems]);
  const rootCauseNameMap = useMemo(() => new Map(rootCauses.map((r) => [r.id, r.root_cause_name])), [rootCauses]);
  const dimNameMap = useMemo(
    () =>
      new Map(
        canonicalDimensions.map((d) => [d.dimension_id, d.dimension_name || String((d as any).name || d.dimension_id)])
      ),
    [canonicalDimensions]
  );

  const scopedDimensionCount = dimensionAssessments.filter((d) => d.relevance_level !== 'excluded').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-text-secondary tabular-nums">
            <span className="font-mono font-semibold text-accent">Step 06</span>
            <span>·</span>
            <span>Dimensions Assessed ({scopedDimensionCount}/8)</span>
            <span>·</span>
            <span>Business Impacts ({impacts.length})</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-text-primary">
            Business Impact Assessment &amp; VE Dimensions (VE-D01–VE-D08)
          </h2>
          <p className="text-xs text-text-secondary max-w-3xl">
            Scope which universal VE Dimensions and Subdimensions apply to this engagement and document
            concrete operational, financial, customer, and risk impacts linked to verified root causes.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleMarkStepComplete}
            disabled={updatingStep}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-primary hover:border-accent/50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {updatingStep ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2
                className={`h-3.5 w-3.5 ${step6?.workflow_status === 'completed' ? 'text-emerald-500' : 'text-text-secondary'}`}
              />
            )}
            <span>{step6?.workflow_status === 'completed' ? 'Step 6 Completed' : 'Mark Step 6 Complete'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('step_7')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Step 7: Value Driver Tree</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Segmented Workspace Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-border bg-bg-surface">
          <button
            type="button"
            onClick={() => setActiveTab('dimensions')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'dimensions'
                ? 'bg-accent text-black font-bold'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            8 VE Dimensions Matrix ({scopedDimensionCount}/8)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('impacts')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'impacts'
                ? 'bg-accent text-black font-bold'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Business Impacts ({impacts.length})
          </button>
        </div>

        <button
          type="button"
          onClick={handleRunAi}
          disabled={runningAi || problems.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {runningAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span>Run VE-AI-05 Assessment</span>
        </button>
      </div>

      {activeTab === 'dimensions' ? (
        <section className="rounded-2xl border border-border bg-bg-surface divide-y divide-border overflow-hidden">
          {canonicalDimensions.map((dim) => {
            const dimTitle = dim.dimension_name || String((dim as any).name || dim.dimension_id);
            const dimDesc = String((dim as any).description || dim.definition || '');
            const saved = assessmentByDimId.get(dim.dimension_id);
            const draft = getDimDraft(dim.dimension_id);
            const isExpanded = expandedDimId === dim.dimension_id;
            const subdims = dim.subdimensions || [];

            return (
              <div key={dim.dimension_id} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedDimId(isExpanded ? null : dim.dimension_id)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs">
                      <Compass className="h-4 w-4 text-accent shrink-0" />
                      <span className="font-mono font-semibold text-accent">{dim.dimension_id}</span>
                      <span className="font-bold text-text-primary text-sm">{dimTitle}</span>
                    </div>
                    <div className="text-[11px] text-text-secondary mt-1 flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span>Status: {(saved?.assessment_status || draft.assessment_status).replace(/_/g, ' ')}</span>
                      <span>·</span>
                      <span>Relevance: {draft.relevance_level}</span>
                      <span>·</span>
                      <span>Priority: {draft.priority_level}</span>
                      <span>·</span>
                      <span>
                        Subdimensions ({draft.relevant_subdimension_ids.length}/{subdims.length})
                      </span>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`${dimTitle} relevance`}
                      value={draft.relevance_level}
                      onChange={(e) =>
                        patchDimDraft(dim.dimension_id, {
                          relevance_level: e.target.value as VEDimensionRelevanceLevel
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary"
                    >
                      {VE_DIMENSION_RELEVANCE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`${dimTitle} priority`}
                      value={draft.priority_level}
                      onChange={(e) =>
                        patchDimDraft(dim.dimension_id, {
                          priority_level: e.target.value as VEDimensionPriorityLevel
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary"
                    >
                      <option value="high">High Priority</option>
                      <option value="medium">Medium Priority</option>
                      <option value="low">Low Priority</option>
                    </select>
                    <select
                      aria-label={`${dimTitle} status`}
                      value={draft.assessment_status}
                      onChange={(e) =>
                        patchDimDraft(dim.dimension_id, {
                          assessment_status: e.target.value as VEDimensionAssessmentStatus
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-xs text-text-primary"
                    >
                      {VE_DIMENSION_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleSaveDimension(dim.dimension_id)}
                      disabled={savingDimId === dim.dimension_id}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {savingDimId === dim.dimension_id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>Save</span>
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-border/70 space-y-3">
                    {dimDesc && <p className="text-xs text-text-secondary">{dimDesc}</p>}

                    <div>
                      <div className="text-[11px] font-semibold text-text-primary mb-2">
                        Relevant Subdimensions ({subdims.length})
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                        {subdims.map((sd) => {
                          const sdId = sd.subdimension_id;
                          const sdTitle = sd.subdimension_name || String((sd as any).name || sdId);
                          const selected = draft.relevant_subdimension_ids.includes(sdId);
                          return (
                            <label
                              key={sdId}
                              className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                                selected
                                  ? 'border-accent/60 bg-accent/10 text-text-primary'
                                  : 'border-border bg-bg-primary/40 text-text-secondary hover:text-text-primary'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => {
                                  const next = selected
                                    ? draft.relevant_subdimension_ids.filter((id) => id !== sdId)
                                    : [...draft.relevant_subdimension_ids, sdId];
                                  patchDimDraft(dim.dimension_id, { relevant_subdimension_ids: next });
                                }}
                                className="mt-0.5 accent-[var(--color-accent)]"
                              />
                              <span className="min-w-0">
                                <span className="font-mono text-[10px] text-accent block">{sdId}</span>
                                <span className="font-medium text-text-primary">{sdTitle}</span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-text-primary mb-1">
                        Dimension Assessment Summary &amp; Evidence Rationale
                      </label>
                      <textarea
                        rows={2}
                        value={draft.assessment_summary}
                        onChange={(e) =>
                          patchDimDraft(dim.dimension_id, { assessment_summary: e.target.value })
                        }
                        placeholder="Document why this dimension applies, key baseline gaps, and customer context..."
                        className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ) : (
        <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Business Impacts Registry</h3>
              <p className="text-[11px] text-text-secondary">
                Link operational, financial, customer, and risk consequences to problems, root causes, and VE dimensions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetImpactForm()}
              disabled={problems.length === 0}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Impact</span>
            </button>
          </div>

          {impactEditorOpen && (
            <form onSubmit={handleSaveImpact} className="p-5 border-b border-border bg-bg-primary/50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary">
                  {editingImpactId ? 'Edit Business Impact' : 'New Business Impact'}
                </span>
                <button
                  type="button"
                  onClick={() => setImpactEditorOpen(false)}
                  className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-text-primary mb-1">
                    Business Problem *
                  </label>
                  <select
                    required
                    value={impProblemId}
                    onChange={(e) => setImpProblemId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                  >
                    {problems.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.problem_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-text-primary mb-1">
                    Linked Root Cause (Optional)
                  </label>
                  <select
                    value={impRootCauseId}
                    onChange={(e) => setImpRootCauseId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                  >
                    <option value="">None selected</option>
                    {rootCauses
                      .filter((r) => !impProblemId || r.business_problem_id === impProblemId)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.root_cause_name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <input
                type="text"
                required
                value={impName}
                onChange={(e) => setImpName(e.target.value)}
                placeholder="Impact title (e.g., Delayed quarterly revenue close and SLA penalties)"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
              />
              <textarea
                rows={2}
                value={impDesc}
                onChange={(e) => setImpDesc(e.target.value)}
                placeholder="Describe who is affected, operational mechanism, and observable business effect."
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <select
                  value={impType}
                  onChange={(e) => setImpType(e.target.value as VEBusinessImpactType)}
                  className="px-2.5 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  {VE_BUSINESS_IMPACT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  value={impDimensionId}
                  onChange={(e) => setImpDimensionId(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  {canonicalDimensions.map((d) => (
                    <option key={d.dimension_id} value={d.dimension_id}>
                      {d.dimension_id} · {d.dimension_name || (d as any).name}
                    </option>
                  ))}
                </select>
                <select
                  value={impSeverity}
                  onChange={(e) => setImpSeverity(e.target.value as any)}
                  className="px-2.5 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  <option value="critical">Critical Severity</option>
                  <option value="high">High Severity</option>
                  <option value="medium">Medium Severity</option>
                  <option value="low">Low Severity</option>
                </select>
                <select
                  value={impRecurrence}
                  onChange={(e) => setImpRecurrence(e.target.value as any)}
                  className="px-2.5 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  <option value="recurring">Recurring</option>
                  <option value="one_time">One-Time</option>
                  <option value="milestone">Milestone-Based</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={impScope}
                  onChange={(e) => setImpScope(e.target.value)}
                  placeholder="Affected scope (e.g., 14 regional hubs)"
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                />
                <select
                  value={impStatus}
                  onChange={(e) => setImpStatus(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  {VE_IMPACT_VALIDATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  value={impConfidence}
                  onChange={(e) => setImpConfidence(e.target.value as VEConfidenceLevel)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  <option value="high">High Confidence</option>
                  <option value="medium">Medium Confidence</option>
                  <option value="low">Low Confidence</option>
                  <option value="unvalidated">Unvalidated</option>
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingImpact}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingImpact && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Impact</span>
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-border">
            {impacts.length === 0 ? (
              <div className="p-8 text-center text-xs text-text-secondary">
                No Business Impacts recorded yet. Add an impact manually or adopt recommendations from VE-AI-05 below.
              </div>
            ) : (
              impacts.map((imp) => {
                const evCount = evidenceLinks.filter(
                  (l) => l.related_object_type === 'business_impact' && l.related_object_id === imp.id
                ).length;
                return (
                  <div key={imp.id} className="p-4 sm:p-5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="text-sm font-bold text-text-primary">{imp.impact_name}</div>
                        <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-1.5 tabular-nums">
                          <span>Type: {imp.impact_type}</span>
                          <span>·</span>
                          <span>
                            Dimension: {imp.related_dimension_id ? dimNameMap.get(imp.related_dimension_id) || imp.related_dimension_id : 'Unlinked'}
                          </span>
                          <span>·</span>
                          <span>Severity: {imp.impact_value?.severity || 'medium'}</span>
                          <span>·</span>
                          <span>Status: {imp.validation_status.replace(/_/g, ' ')}</span>
                          <span>·</span>
                          <span>{evCount} evidence</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {imp.validation_status !== 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handleConfirmImpact(imp)}
                            className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Confirm
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setAttachTarget({ id: imp.id, label: imp.impact_name })}
                          title="Attach Evidence"
                          className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => resetImpactForm(imp)}
                          title="Edit Impact"
                          className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteImpact(imp.id, imp.impact_name)}
                          title="Delete Impact"
                          className="p-1.5 rounded-lg text-text-secondary hover:text-rose-500 hover:bg-bg-primary cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {imp.impact_description && (
                      <p className="text-xs text-text-secondary">{imp.impact_description}</p>
                    )}
                    <div className="text-[11px] text-text-secondary">
                      Problem: {problemNameMap.get(imp.business_problem_id) || 'Unknown'}
                      {imp.root_cause_id && ` · Root Cause: ${rootCauseNameMap.get(imp.root_cause_id) || 'Linked cause'}`}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* VE-AI-05 Assessment Output Panel */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              <span>VE-AI-05 Multi-Dimensional &amp; Impact Analyzer</span>
            </h3>
            <p className="text-[11px] text-text-secondary">
              Recommends applicable VE Dimensions, Subdimensions, and draft Business Impacts with explicit human confirmation.
            </p>
          </div>
        </div>

        {aiResult ? (
          <div className="space-y-4 pt-3 border-t border-border">
            <p className="text-xs text-text-primary leading-relaxed">{aiResult.analysis_summary}</p>

            {aiResult.recommended_dimensions?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-text-primary">
                  Recommended VE Dimensions ({aiResult.recommended_dimensions.length})
                </div>
                <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                  {aiResult.recommended_dimensions.map((rec) => (
                    <div
                      key={rec.dimension_id}
                      className="p-3.5 bg-bg-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-bold text-text-primary">
                          <span className="font-mono text-accent mr-1.5">{rec.dimension_id}</span>
                          {dimNameMap.get(rec.dimension_id) || rec.dimension_id}
                        </div>
                        <div className="text-[11px] text-text-secondary">
                          Relevance: {rec.relevance_level} · Priority: {rec.priority_level} · Subdimensions: {rec.relevant_subdimension_ids.join(', ') || 'None'}
                        </div>
                        <p className="text-xs text-text-secondary">{rec.assessment_summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplyAiDimension(rec)}
                        disabled={adoptingKey === `dim-${rec.dimension_id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-accent/50 bg-accent/10 text-text-primary text-xs font-semibold hover:bg-accent/20 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {adoptingKey === `dim-${rec.dimension_id}` && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        <span>Apply Dimension Draft</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {aiResult.candidate_business_impacts?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-text-primary">
                  Candidate Business Impacts ({aiResult.candidate_business_impacts.length})
                </div>
                <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                  {aiResult.candidate_business_impacts.map((cand, idx) => (
                    <div
                      key={`${cand.impact_name}-${idx}`}
                      className="p-3.5 bg-bg-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-bold text-text-primary">{cand.impact_name}</div>
                        <div className="text-[11px] text-text-secondary">
                          Type: {cand.impact_type} · Dimension: {cand.related_dimension_id} · Severity: {cand.severity} · Confidence: {cand.confidence}
                        </div>
                        <p className="text-xs text-text-secondary">{cand.impact_description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdoptAiImpact(idx, cand)}
                        disabled={adoptingKey === `imp-${idx}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-accent/50 bg-accent/10 text-text-primary text-xs font-semibold hover:bg-accent/20 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {adoptingKey === `imp-${idx}` && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>Adopt Impact as Draft</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {aiResult.evidence_gaps?.length > 0 && (
              <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" />
                  <span>Open Evidence Gaps</span>
                </div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {aiResult.evidence_gaps.map((gap, i) => (
                    <li key={i}>{gap}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs text-text-secondary">
            Click &ldquo;Run VE-AI-05 Assessment&rdquo; above to analyze which of the 8 VE Dimensions and 65 Subdimensions apply to your project&apos;s problems and root causes.
          </div>
        )}
      </section>

      {attachTarget && (
        <VEEvidenceAttachModal
          isOpen
          projectId={project.id}
          organizationId={organizationId}
          targetType="business_impact"
          targetId={attachTarget.id}
          targetLabel={attachTarget.label}
          onClose={() => setAttachTarget(null)}
          onAttached={async () => {
            await onRefreshProject();
            onNotice(`Attached evidence to "${attachTarget.label}".`);
          }}
          onError={onError}
        />
      )}
    </div>
  );
};
