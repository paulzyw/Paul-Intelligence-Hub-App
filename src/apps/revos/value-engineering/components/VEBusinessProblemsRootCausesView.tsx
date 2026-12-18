import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Edit3,
  GitBranch,
  Loader2,
  Paperclip,
  Plus,
  Sparkles,
  Trash2
} from 'lucide-react';
import { getVEConfigurationService } from '../config';
import {
  VE_CAUSE_CATEGORY_OPTIONS,
  VE_PROBLEM_VALIDATION_OPTIONS,
  VE_ROOT_CAUSE_STATUS_OPTIONS,
  valueEngineeringService
} from '../services/valueEngineeringService';
import type {
  VEAIRootCauseAnalysisResult,
  VEBusinessProblemRecord,
  VECauseCategory,
  VEConfidenceLevel,
  VEEvidenceLinkObjectType,
  VEProjectDetailPayload,
  VERootCauseRecord,
  VERootCauseValidationStatus,
  VEWorkspaceSection
} from '../types';
import { VEEvidenceAttachModal } from './VEEvidenceAttachModal';

export interface VEBusinessProblemsRootCausesViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export const VEBusinessProblemsRootCausesView: React.FC<VEBusinessProblemsRootCausesViewProps> = ({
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
  const evidenceLinks = detail.evidence_links || [];
  const step5 = workflow_steps.find((s) => s.step_number === 5);

  const canonicalDimensions = useMemo(() => {
    try {
      return getVEConfigurationService().listDimensions();
    } catch {
      return [];
    }
  }, []);

  const dimNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of canonicalDimensions) {
      map.set(d.dimension_id, d.dimension_name || String((d as any).name || d.dimension_id));
    }
    return map;
  }, [canonicalDimensions]);

  const [selectedProblemFilter, setSelectedProblemFilter] = useState<string>('all');

  // Business Problem editor state
  const [problemEditorOpen, setProblemEditorOpen] = useState(false);
  const [editingProblemId, setEditingProblemId] = useState<string | null>(null);
  const [probName, setProbName] = useState('');
  const [probDesc, setProbDesc] = useState('');
  const [probProcess, setProbProcess] = useState('');
  const [probPriority, setProbPriority] = useState<'critical' | 'high' | 'medium' | 'low'>('medium');
  const [probStatus, setProbStatus] = useState('identified');
  const [probConfidence, setProbConfidence] = useState<VEConfidenceLevel>('medium');
  const [probDimIds, setProbDimIds] = useState<string[]>([]);
  const [savingProblem, setSavingProblem] = useState(false);

  // Root Cause editor state
  const [rcEditorOpen, setRcEditorOpen] = useState(false);
  const [editingRcId, setEditingRcId] = useState<string | null>(null);
  const [rcProblemId, setRcProblemId] = useState<string>(problems[0]?.id || '');
  const [rcName, setRcName] = useState('');
  const [rcDesc, setRcDesc] = useState('');
  const [rcCategory, setRcCategory] = useState<VECauseCategory>('process');
  const [rcSupporting, setRcSupporting] = useState('');
  const [rcContradictory, setRcContradictory] = useState('');
  const [rcStatus, setRcStatus] = useState<VERootCauseValidationStatus>('under_investigation');
  const [rcConfidence, setRcConfidence] = useState<VEConfidenceLevel>('unvalidated');
  const [savingRc, setSavingRc] = useState(false);

  // AI & Step actions
  const [runningAi, setRunningAi] = useState(false);
  const [adoptingKey, setAdoptingKey] = useState<string | null>(null);
  const [updatingStep, setUpdatingStep] = useState(false);

  // Evidence attachment modal
  const [attachTarget, setAttachTarget] = useState<{
    type: VEEvidenceLinkObjectType;
    id: string;
    label: string;
  } | null>(null);

  const latestRootCauseAiRun = useMemo(() => {
    const runs = detail.latest_ai_analytical_runs || [];
    return (
      runs.find(
        (r) =>
          r.reasoning_component_id === 'VE-AI-03' &&
          (r.output_payload?.analysis_kind === 'root_cause_analysis' ||
            Array.isArray(r.output_payload?.candidate_root_causes))
      ) || null
    );
  }, [detail.latest_ai_analytical_runs]);

  const aiResult = latestRootCauseAiRun?.output_payload as VEAIRootCauseAnalysisResult | null | undefined;

  const evidenceCountFor = (type: VEEvidenceLinkObjectType, id: string) =>
    evidenceLinks.filter((l) => l.related_object_type === type && l.related_object_id === id).length;

  const filteredRootCauses = useMemo(() => {
    if (selectedProblemFilter === 'all') return rootCauses;
    return rootCauses.filter((rc) => rc.business_problem_id === selectedProblemFilter);
  }, [rootCauses, selectedProblemFilter]);

  const resetProblemForm = (existing?: VEBusinessProblemRecord) => {
    if (existing) {
      setEditingProblemId(existing.id);
      setProbName(existing.problem_name);
      setProbDesc(existing.problem_description || '');
      setProbProcess(existing.affected_business_process || '');
      setProbPriority(existing.priority || 'medium');
      setProbStatus(existing.validation_status || 'identified');
      setProbConfidence(existing.confidence_level || 'medium');
      setProbDimIds(Array.isArray(existing.dimension_ids) ? existing.dimension_ids : []);
    } else {
      setEditingProblemId(null);
      setProbName('');
      setProbDesc('');
      setProbProcess('');
      setProbPriority('medium');
      setProbStatus('identified');
      setProbConfidence('medium');
      setProbDimIds([]);
    }
    setProblemEditorOpen(true);
  };

  const resetRootCauseForm = (existing?: VERootCauseRecord, defaultProblemId?: string) => {
    if (existing) {
      setEditingRcId(existing.id);
      setRcProblemId(existing.business_problem_id);
      setRcName(existing.root_cause_name);
      setRcDesc(existing.root_cause_description || '');
      setRcCategory((existing.cause_category as VECauseCategory) || 'process');
      setRcSupporting(existing.supporting_evidence_summary || '');
      setRcContradictory(existing.contradictory_evidence_summary || '');
      setRcStatus((existing.validation_status as VERootCauseValidationStatus) || 'under_investigation');
      setRcConfidence(existing.confidence_level || 'unvalidated');
    } else {
      setEditingRcId(null);
      setRcProblemId(
        defaultProblemId ||
          (selectedProblemFilter !== 'all' ? selectedProblemFilter : problems[0]?.id || '')
      );
      setRcName('');
      setRcDesc('');
      setRcCategory('process');
      setRcSupporting('');
      setRcContradictory('');
      setRcStatus('under_investigation');
      setRcConfidence('unvalidated');
    }
    setRcEditorOpen(true);
  };

  const handleSaveProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!probName.trim()) {
      onError('Business Problem name is required.');
      return;
    }
    setSavingProblem(true);
    try {
      await valueEngineeringService.upsertBusinessProblem(
        {
          ve_project_id: project.id,
          business_problem_id: editingProblemId || undefined,
          problem_name: probName.trim(),
          problem_description: probDesc.trim(),
          affected_business_process: probProcess.trim(),
          priority: probPriority,
          dimension_ids: probDimIds,
          validation_status: probStatus,
          confidence_level: probConfidence
        },
        { organizationId }
      );
      setProblemEditorOpen(false);
      await onRefreshProject();
      onNotice(editingProblemId ? 'Updated Business Problem.' : 'Added Business Problem to Step 5.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save Business Problem.');
    } finally {
      setSavingProblem(false);
    }
  };

  const handleDeleteProblem = async (problemId: string, name: string) => {
    try {
      await valueEngineeringService.deleteBusinessProblem(project.id, problemId, { organizationId });
      if (selectedProblemFilter === problemId) setSelectedProblemFilter('all');
      await onRefreshProject();
      onNotice(`Removed Business Problem "${name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to delete Business Problem.');
    }
  };

  const handleSaveRootCause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rcProblemId) {
      onError('Select the parent Business Problem for this Root Cause.');
      return;
    }
    if (!rcName.trim()) {
      onError('Root Cause title is required.');
      return;
    }
    setSavingRc(true);
    try {
      await valueEngineeringService.upsertRootCause(
        {
          ve_project_id: project.id,
          root_cause_id: editingRcId || undefined,
          business_problem_id: rcProblemId,
          root_cause_name: rcName.trim(),
          root_cause_description: rcDesc.trim(),
          cause_category: rcCategory,
          supporting_evidence_summary: rcSupporting.trim(),
          contradictory_evidence_summary: rcContradictory.trim(),
          validation_status: rcStatus,
          confidence_level: rcConfidence
        },
        { organizationId }
      );
      setRcEditorOpen(false);
      await onRefreshProject();
      onNotice(editingRcId ? 'Updated Root Cause record.' : 'Added Root Cause to causal diagnosis.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save Root Cause.');
    } finally {
      setSavingRc(false);
    }
  };

  const handleConfirmRootCause = async (rc: VERootCauseRecord) => {
    try {
      await valueEngineeringService.upsertRootCause(
        {
          ve_project_id: project.id,
          root_cause_id: rc.id,
          business_problem_id: rc.business_problem_id,
          root_cause_name: rc.root_cause_name,
          root_cause_description: rc.root_cause_description,
          cause_category: rc.cause_category,
          supporting_evidence_summary: rc.supporting_evidence_summary,
          contradictory_evidence_summary: rc.contradictory_evidence_summary,
          validation_status: 'confirmed',
          confidence_level: rc.confidence_level
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Confirmed Root Cause "${rc.root_cause_name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to confirm Root Cause.');
    }
  };

  const handleDeleteRootCause = async (rcId: string, name: string) => {
    try {
      await valueEngineeringService.deleteRootCause(project.id, rcId, { organizationId });
      await onRefreshProject();
      onNotice(`Removed Root Cause "${name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to delete Root Cause.');
    }
  };

  const handleRunAiRootCauses = async () => {
    if (problems.length === 0) {
      onError('Add at least one Business Problem before running VE-AI-03 Root Cause Analysis.');
      return;
    }
    setRunningAi(true);
    try {
      await valueEngineeringService.runAiRootCauseAnalysis(
        project.id,
        selectedProblemFilter !== 'all' ? selectedProblemFilter : null,
        { organizationId }
      );
      await onRefreshProject();
      onNotice('VE-AI-03 Root Cause Analysis completed. Review candidates before confirming.');
    } catch (err: any) {
      onError(err?.message || 'Failed to run Root Cause AI analysis.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleAdoptCandidateRootCause = async (
    idx: number,
    cand: VEAIRootCauseAnalysisResult['candidate_root_causes'][number]
  ) => {
    setAdoptingKey(`rc-${idx}`);
    try {
      await valueEngineeringService.upsertRootCause(
        {
          ve_project_id: project.id,
          business_problem_id: cand.business_problem_id,
          root_cause_name: cand.root_cause_name,
          root_cause_description: cand.root_cause_description,
          cause_category: cand.cause_category,
          supporting_evidence_summary: cand.supporting_evidence_summary,
          contradictory_evidence_summary: cand.contradictory_evidence_summary,
          validation_status: 'under_investigation',
          confidence_level: cand.confidence,
          reasoning_run_id: latestRootCauseAiRun?.id || null
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Adopted "${cand.root_cause_name}" as a draft Root Cause for human verification.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to adopt candidate Root Cause.');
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
          step_number: 5,
          workflow_status: step5?.workflow_status === 'completed' ? 'in_progress' : 'completed'
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(
        step5?.workflow_status === 'completed'
          ? 'Reopened Step 5 for additional root cause updates.'
          : 'Marked Step 5 (Root Cause Investigation) as Completed.'
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to update Step 5 status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const problemTitleMap = useMemo(
    () => new Map(problems.map((p) => [p.id, p.problem_name])),
    [problems]
  );

  return (
    <div className="space-y-6">
      {/* Step Header */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-text-secondary tabular-nums">
            <span className="font-mono font-semibold text-accent">Step 05</span>
            <span>·</span>
            <span>Business Problems ({problems.length})</span>
            <span>·</span>
            <span>Root Causes ({rootCauses.length})</span>
            <span>·</span>
            <span>Confirmed Causes ({rootCauses.filter((r) => r.validation_status === 'confirmed').length})</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-text-primary">
            Business Problem Verification &amp; Root Cause Analysis
          </h2>
          <p className="text-xs text-text-secondary max-w-3xl">
            Verify prioritized customer problems from Discovery Workshops (WS-02 / WS-03) and establish
            evidence-backed structural Root Causes before scoring VE Dimensions.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => onNavigateSection('workshops')}
            className="px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary hover:text-text-primary whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open WS-03 Workshop
          </button>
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
                className={`h-3.5 w-3.5 ${step5?.workflow_status === 'completed' ? 'text-emerald-500' : 'text-text-secondary'}`}
              />
            )}
            <span>
              {step5?.workflow_status === 'completed' ? 'Step 5 Completed' : 'Mark Step 5 Complete'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('step_6')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Step 6: Impacts &amp; Dimensions</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Main Grid: Problems + Root Causes */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Business Problems Registry */}
        <section className="xl:col-span-5 rounded-2xl border border-border bg-bg-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Business Problems Registry</h3>
              <p className="text-[11px] text-text-secondary">
                Select a problem to filter its root causes or add directly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetProblemForm()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Problem</span>
            </button>
          </div>

          {problemEditorOpen && (
            <form onSubmit={handleSaveProblem} className="p-4 border-b border-border bg-bg-primary/50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary">
                  {editingProblemId ? 'Edit Business Problem' : 'New Business Problem'}
                </span>
                <button
                  type="button"
                  onClick={() => setProblemEditorOpen(false)}
                  className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <input
                type="text"
                required
                value={probName}
                onChange={(e) => setProbName(e.target.value)}
                placeholder="Problem headline (e.g., Delayed exception triage across sites)"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
              />
              <input
                type="text"
                value={probProcess}
                onChange={(e) => setProbProcess(e.target.value)}
                placeholder="Affected business process"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
              />
              <textarea
                rows={2}
                value={probDesc}
                onChange={(e) => setProbDesc(e.target.value)}
                placeholder="Observed customer problem description and operational context"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={probPriority}
                  onChange={(e) => setProbPriority(e.target.value as any)}
                  className="px-2.5 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  <option value="critical">Critical Priority</option>
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
                <select
                  value={probStatus}
                  onChange={(e) => setProbStatus(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  {VE_PROBLEM_VALIDATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  value={probConfidence}
                  onChange={(e) => setProbConfidence(e.target.value as VEConfidenceLevel)}
                  className="px-2.5 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                >
                  <option value="high">High Confidence</option>
                  <option value="medium">Medium Confidence</option>
                  <option value="low">Low Confidence</option>
                  <option value="unvalidated">Unvalidated</option>
                </select>
              </div>
              {canonicalDimensions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-text-secondary">
                    Related VE Dimensions (Optional)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {canonicalDimensions.map((dim) => {
                      const checked = probDimIds.includes(dim.dimension_id);
                      return (
                        <button
                          key={dim.dimension_id}
                          type="button"
                          onClick={() =>
                            setProbDimIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== dim.dimension_id)
                                : [...prev, dim.dimension_id]
                            )
                          }
                          className={`px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                            checked
                              ? 'bg-accent text-black border-accent font-semibold'
                              : 'bg-bg-surface border-border text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          {dim.dimension_id}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProblem}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingProblem && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Problem</span>
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-border">
            <button
              type="button"
              onClick={() => setSelectedProblemFilter('all')}
              className={`w-full text-left px-5 py-2.5 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                selectedProblemFilter === 'all'
                  ? 'bg-accent/10 text-text-primary font-semibold'
                  : 'text-text-secondary hover:bg-bg-primary/40'
              }`}
            >
              <span>All Business Problems</span>
              <span className="font-mono tabular-nums">{problems.length}</span>
            </button>

            {problems.length === 0 ? (
              <div className="p-6 text-center text-xs text-text-secondary space-y-2">
                <p>No business problems recorded yet. Promote findings from WS-02 or add a problem above.</p>
                <button
                  type="button"
                  onClick={() => resetProblemForm()}
                  className="text-accent font-semibold hover:underline cursor-pointer"
                >
                  Add First Business Problem →
                </button>
              </div>
            ) : (
              problems.map((prob) => {
                const rcCount = rootCauses.filter((r) => r.business_problem_id === prob.id).length;
                const evCount = evidenceCountFor('business_problem', prob.id);
                const selected = selectedProblemFilter === prob.id;
                return (
                  <div
                    key={prob.id}
                    className={`p-4 space-y-2 transition-colors ${selected ? 'bg-accent/10' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedProblemFilter(prob.id)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-text-primary">{prob.problem_name}</div>
                        <div className="text-[11px] text-text-secondary mt-0.5 flex flex-wrap items-center gap-1.5 tabular-nums">
                          <span>{prob.priority} priority</span>
                          <span>·</span>
                          <span>{prob.validation_status.replace(/_/g, ' ')}</span>
                          <span>·</span>
                          <span>{rcCount} root cause{rcCount === 1 ? '' : 's'}</span>
                          <span>·</span>
                          <span>{evCount} evidence</span>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setAttachTarget({
                              type: 'business_problem',
                              id: prob.id,
                              label: prob.problem_name
                            })
                          }
                          title="Attach Evidence"
                          className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => resetProblemForm(prob)}
                          title="Edit Problem"
                          className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProblem(prob.id, prob.problem_name)}
                          title="Delete Problem"
                          className="p-1.5 rounded-lg text-text-secondary hover:text-rose-500 hover:bg-bg-primary cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {prob.problem_description && (
                      <p className="text-xs text-text-secondary leading-relaxed">
                        {prob.problem_description}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary">
                      <span>
                        {prob.affected_business_process
                          ? `Process: ${prob.affected_business_process}`
                          : 'Process unspecified'}
                        {prob.dimension_ids && prob.dimension_ids.length > 0
                          ? ` · Dimensions: ${prob.dimension_ids.map((d) => dimNameMap.get(d) || d).join(', ')}`
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => resetRootCauseForm(undefined, prob.id)}
                        className="text-accent font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        + Add Cause
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Root Cause Investigation + AI Analyzer */}
        <div className="xl:col-span-7 space-y-6">
          <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-accent" />
                  <span>Root Cause Investigation</span>
                </h3>
                <p className="text-[11px] text-text-secondary">
                  {selectedProblemFilter === 'all'
                    ? 'Showing root causes across all verified business problems.'
                    : `Filtered to: ${problemTitleMap.get(selectedProblemFilter) || 'Selected problem'}`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => resetRootCauseForm()}
                  disabled={problems.length === 0}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Root Cause</span>
                </button>
              </div>
            </div>

            {rcEditorOpen && (
              <form onSubmit={handleSaveRootCause} className="p-5 border-b border-border bg-bg-primary/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-text-primary">
                    {editingRcId ? 'Edit Root Cause' : 'New Root Cause'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRcEditorOpen(false)}
                    className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-primary mb-1">
                      Parent Business Problem *
                    </label>
                    <select
                      required
                      value={rcProblemId}
                      onChange={(e) => setRcProblemId(e.target.value)}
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
                      Cause Category
                    </label>
                    <select
                      value={rcCategory}
                      onChange={(e) => setRcCategory(e.target.value as VECauseCategory)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                    >
                      {VE_CAUSE_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <input
                  type="text"
                  required
                  value={rcName}
                  onChange={(e) => setRcName(e.target.value)}
                  placeholder="Root cause headline (e.g., Disconnected manual spreadsheet reconciliation)"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
                />
                <textarea
                  rows={2}
                  value={rcDesc}
                  onChange={(e) => setRcDesc(e.target.value)}
                  placeholder="Causal mechanism explaining why this factor drives the business problem"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <textarea
                    rows={2}
                    value={rcSupporting}
                    onChange={(e) => setRcSupporting(e.target.value)}
                    placeholder="Supporting evidence summary (metrics, logs, interview quotes)"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                  <textarea
                    rows={2}
                    value={rcContradictory}
                    onChange={(e) => setRcContradictory(e.target.value)}
                    placeholder="Contradictory / counter-evidence or open caveats"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={rcStatus}
                    onChange={(e) => setRcStatus(e.target.value as VERootCauseValidationStatus)}
                    className="px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary"
                  >
                    {VE_ROOT_CAUSE_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={rcConfidence}
                    onChange={(e) => setRcConfidence(e.target.value as VEConfidenceLevel)}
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
                    disabled={savingRc}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {savingRc && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Save Root Cause</span>
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-border">
              {filteredRootCauses.length === 0 ? (
                <div className="p-6 text-center text-xs text-text-secondary space-y-2">
                  <p>
                    {problems.length === 0
                      ? 'Add a Business Problem first to investigate its root causes.'
                      : 'No root causes recorded for this selection yet. Add a root cause or run VE-AI-03 diagnosis below.'}
                  </p>
                </div>
              ) : (
                filteredRootCauses.map((rc) => {
                  const evCount = evidenceCountFor('root_cause', rc.id);
                  const parentName = problemTitleMap.get(rc.business_problem_id) || 'Unknown problem';
                  return (
                    <div key={rc.id} className="p-4 sm:p-5 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="text-sm font-bold text-text-primary">
                            {rc.root_cause_name}
                          </div>
                          <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-1.5 tabular-nums">
                            <span>Problem: {parentName}</span>
                            <span>·</span>
                            <span>{rc.cause_category.replace(/_/g, ' ')}</span>
                            <span>·</span>
                            <span>{rc.validation_status.replace(/_/g, ' ')}</span>
                            <span>·</span>
                            <span>Confidence: {rc.confidence_level}</span>
                            <span>·</span>
                            <span>{evCount} evidence</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {rc.validation_status !== 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => handleConfirmRootCause(rc)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Confirm
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setAttachTarget({
                                type: 'root_cause',
                                id: rc.id,
                                label: rc.root_cause_name
                              })
                            }
                            title="Attach Evidence"
                            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => resetRootCauseForm(rc)}
                            title="Edit Root Cause"
                            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRootCause(rc.id, rc.root_cause_name)}
                            title="Delete Root Cause"
                            className="p-1.5 rounded-lg text-text-secondary hover:text-rose-500 hover:bg-bg-primary cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {rc.root_cause_description && (
                        <p className="text-xs text-text-secondary leading-relaxed">
                          {rc.root_cause_description}
                        </p>
                      )}

                      {(rc.supporting_evidence_summary || rc.contradictory_evidence_summary) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                          <div className="p-3 rounded-xl border border-border bg-bg-primary/40">
                            <div className="text-[11px] font-semibold text-text-primary">
                              Supporting Evidence Summary
                            </div>
                            <p className="text-[11px] text-text-secondary mt-1">
                              {rc.supporting_evidence_summary || 'None logged yet'}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl border border-border bg-bg-primary/40">
                            <div className="text-[11px] font-semibold text-text-primary">
                              Contradictory / Caveat Notes
                            </div>
                            <p className="text-[11px] text-text-secondary mt-1">
                              {rc.contradictory_evidence_summary || 'No contradictions recorded'}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* VE-AI-03 Root Cause Analyzer */}
          <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-accent" />
                  <span>VE-AI-03 Root Cause Analyzer</span>
                </h3>
                <p className="text-[11px] text-text-secondary">
                  Proposes structured root causes strictly as drafts for human review. Never auto-confirms records.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunAiRootCauses}
                disabled={runningAi || problems.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {runningAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>Analyze Root Causes</span>
              </button>
            </div>

            {aiResult ? (
              <div className="space-y-4 pt-2 border-t border-border">
                <p className="text-xs text-text-primary leading-relaxed">{aiResult.analysis_summary}</p>

                {aiResult.candidate_root_causes?.length > 0 && (
                  <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                    {aiResult.candidate_root_causes.map((cand, idx) => (
                      <div key={`${cand.root_cause_name}-${idx}`} className="p-3.5 bg-bg-primary/40 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs font-bold text-text-primary">{cand.root_cause_name}</div>
                          <div className="text-[11px] text-text-secondary">
                            Problem: {problemTitleMap.get(cand.business_problem_id) || 'Linked problem'} · Category: {cand.cause_category.replace(/_/g, ' ')} · Confidence: {cand.confidence}
                          </div>
                          <p className="text-xs text-text-secondary">{cand.root_cause_description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAdoptCandidateRootCause(idx, cand)}
                          disabled={adoptingKey === `rc-${idx}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-accent/50 bg-accent/10 text-text-primary text-xs font-semibold hover:bg-accent/20 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {adoptingKey === `rc-${idx}` && <Loader2 className="h-3 w-3 animate-spin" />}
                          <span>Adopt as Draft Root Cause</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {(aiResult.investigation_questions?.length > 0 || aiResult.evidence_gaps?.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-text-primary">
                        Investigation Questions
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-text-secondary">
                        {aiResult.investigation_questions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-text-primary flex items-center gap-1.5">
                        <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                        <span>Evidence Gaps</span>
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-text-secondary">
                        {aiResult.evidence_gaps.map((g, i) => (
                          <li key={i}>{g}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-text-secondary">
                Run VE-AI-03 to generate candidate root causes, supporting vs contradictory evidence checks, and follow-up investigation prompts.
              </div>
            )}
          </section>
        </div>
      </div>

      {attachTarget && (
        <VEEvidenceAttachModal
          isOpen
          projectId={project.id}
          organizationId={organizationId}
          targetType={attachTarget.type}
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
