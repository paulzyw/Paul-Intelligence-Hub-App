import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  FlaskConical,
  Loader2,
  Paperclip,
  Plus,
  Sparkles,
  Trash2,
  XCircle
} from 'lucide-react';
import {
  VE_HYPOTHESIS_VALIDATION_OPTIONS,
  validateCausalChainCompleteness,
  valueEngineeringService
} from '../services/valueEngineeringService';
import type {
  VEAIValueHypothesisResult,
  VEConfidenceLevel,
  VEProjectDetailPayload,
  VEValueHypothesisRecord,
  VEWorkspaceSection
} from '../types';
import { VEEvidenceAttachModal } from './VEEvidenceAttachModal';

export interface VEValueHypothesesViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export const VEValueHypothesesView: React.FC<VEValueHypothesesViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const { project, solution_capabilities, workflow_steps } = detail;
  const problems = detail.business_problems || [];
  const rootCauses = detail.root_causes || [];
  const valueDrivers = detail.value_drivers || [];
  const hypotheses = detail.value_hypotheses || [];
  const evidenceLinks = detail.evidence_links || [];
  const step8 = workflow_steps.find((s) => s.step_number === 8);

  const completeness = useMemo(() => validateCausalChainCompleteness(detail), [detail]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [statement, setStatement] = useState('');
  const [problemId, setProblemId] = useState(problems[0]?.id || '');
  const [rootCauseId, setRootCauseId] = useState(rootCauses[0]?.id || '');
  const [capId, setCapId] = useState(solution_capabilities[0]?.id || '');
  const [driverId, setDriverId] = useState(valueDrivers[0]?.id || '');
  const [kpiName, setKpiName] = useState('');
  const [direction, setDirection] = useState<'increase' | 'decrease' | 'avoid_delay' | 'stabilize'>('increase');
  const [expectedRange, setExpectedRange] = useState('');
  const [verificationCriteria, setVerificationCriteria] = useState('');
  const [assumptionsText, setAssumptionsText] = useState('');
  const [confidence, setConfidence] = useState<VEConfidenceLevel>('unvalidated');
  const [validationStatus, setValidationStatus] = useState('under_review');
  const [saving, setSaving] = useState(false);

  const [runningAi, setRunningAi] = useState(false);
  const [adoptingKey, setAdoptingKey] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [attachTarget, setAttachTarget] = useState<{ id: string; label: string } | null>(null);

  const latestAiRun = useMemo(() => {
    const runs = detail.latest_ai_analytical_runs || [];
    return (
      runs.find(
        (r) =>
          r.reasoning_component_id === 'VE-AI-08' &&
          (r.output_payload?.analysis_kind === 'value_hypothesis_analysis' ||
            Array.isArray(r.output_payload?.candidate_hypotheses))
      ) || null
    );
  }, [detail.latest_ai_analytical_runs]);

  const aiResult = latestAiRun?.output_payload as VEAIValueHypothesisResult | null | undefined;

  const problemMap = useMemo(() => new Map(problems.map((p) => [p.id, p.problem_name])), [problems]);
  const rcMap = useMemo(() => new Map(rootCauses.map((r) => [r.id, r.root_cause_name])), [rootCauses]);
  const capMap = useMemo(
    () => new Map(solution_capabilities.map((c) => [c.id, c.capability_name])),
    [solution_capabilities]
  );
  const driverMap = useMemo(
    () => new Map(valueDrivers.map((d) => [d.id, `${d.value_driver_code} · ${d.value_driver_name}`])),
    [valueDrivers]
  );

  const resetForm = (existing?: VEValueHypothesisRecord) => {
    if (existing) {
      setEditingId(existing.id);
      setTitle(existing.hypothesis_title);
      setStatement(existing.hypothesis_statement || '');
      setProblemId(existing.business_problem_id || '');
      setRootCauseId(existing.root_cause_id || '');
      setCapId(existing.solution_capability_id || '');
      setDriverId(existing.value_driver_id || '');
      setKpiName(String(existing.expected_improvement?.related_kpi_name || ''));
      setDirection((existing.expected_improvement?.direction as any) || 'increase');
      setExpectedRange(String(existing.expected_improvement?.expected_range || ''));
      setVerificationCriteria(String(existing.expected_improvement?.verification_criteria || ''));
      setAssumptionsText((existing.required_assumptions || []).join('\n'));
      setConfidence(existing.confidence_level || 'unvalidated');
      setValidationStatus(existing.validation_status || 'under_review');
    } else {
      setEditingId(null);
      setTitle('');
      setStatement('');
      setProblemId(problems[0]?.id || '');
      setRootCauseId(rootCauses[0]?.id || '');
      setCapId(solution_capabilities[0]?.id || '');
      setDriverId(valueDrivers[0]?.id || '');
      setKpiName('');
      setDirection('increase');
      setExpectedRange('');
      setVerificationCriteria('');
      setAssumptionsText('');
      setConfidence('unvalidated');
      setValidationStatus('under_review');
    }
    setEditorOpen(true);
  };

  const handleComposeTemplate = () => {
    const pText = problemMap.get(problemId) || 'the identified operational bottleneck';
    const rcText = rcMap.get(rootCauseId) || 'its underlying structural root cause';
    const cText = capMap.get(capId) || 'the documented solution capability';
    const dText = driverMap.get(driverId) || 'the selected canonical Value Driver';
    setStatement(
      `If ${cText} addresses ${rcText} behind ${pText}, the organization can ${direction.replace(/_/g, ' ')} ${kpiName.trim() || 'target KPI performance'} via ${dText}, provided operational adoption assumptions hold.`
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onError('Hypothesis title is required.');
      return;
    }
    const requiredAssumptions = assumptionsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await valueEngineeringService.upsertValueHypothesis(
        {
          ve_project_id: project.id,
          hypothesis_id: editingId || undefined,
          hypothesis_title: title.trim(),
          hypothesis_statement: statement.trim(),
          business_problem_id: problemId || null,
          root_cause_id: rootCauseId || null,
          solution_capability_id: capId || null,
          value_driver_id: driverId || null,
          expected_improvement: {
            direction,
            expected_range: expectedRange.trim(),
            verification_criteria: verificationCriteria.trim(),
            related_kpi_name: kpiName.trim()
          },
          required_assumptions: requiredAssumptions,
          confidence_level: confidence,
          validation_status: validationStatus,
          review_status: validationStatus === 'confirmed' ? 'accepted' : 'pending_review'
        },
        { organizationId }
      );
      setEditorOpen(false);
      await onRefreshProject();
      onNotice(editingId ? 'Updated Value Hypothesis.' : 'Created Value Hypothesis.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save Value Hypothesis.');
    } finally {
      setSaving(false);
    }
  };

  const handleReviewHypothesis = async (
    hyp: VEValueHypothesisRecord,
    reviewStatus: 'accepted' | 'edited' | 'rejected'
  ) => {
    setReviewingId(hyp.id);
    try {
      await valueEngineeringService.reviewValueHypothesis(
        {
          ve_project_id: project.id,
          hypothesis_id: hyp.id,
          review_status: reviewStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(
        reviewStatus === 'accepted'
          ? `Confirmed Value Hypothesis "${hyp.hypothesis_title}".`
          : reviewStatus === 'rejected'
            ? `Rejected Value Hypothesis "${hyp.hypothesis_title}".`
            : `Updated review status for "${hyp.hypothesis_title}".`
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to update hypothesis review status.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleDelete = async (hypId: string, hypTitle: string) => {
    try {
      await valueEngineeringService.deleteValueHypothesis(project.id, hypId, { organizationId });
      await onRefreshProject();
      onNotice(`Deleted Value Hypothesis "${hypTitle}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to delete Value Hypothesis.');
    }
  };

  const handleRunAi = async () => {
    if (valueDrivers.length === 0) {
      onError('Select at least one canonical Value Driver in Step 7 before generating hypotheses.');
      return;
    }
    setRunningAi(true);
    try {
      await valueEngineeringService.runAiValueHypothesisAnalysis(project.id, { organizationId });
      await onRefreshProject();
      onNotice('VE-AI-08 Value Hypothesis Generator completed. Review proposals below.');
    } catch (err: any) {
      onError(err?.message || 'Failed to run VE-AI-08 Value Hypothesis analysis.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleAdoptCandidate = async (
    idx: number,
    cand: VEAIValueHypothesisResult['candidate_hypotheses'][number]
  ) => {
    setAdoptingKey(`hyp-${idx}`);
    try {
      await valueEngineeringService.upsertValueHypothesis(
        {
          ve_project_id: project.id,
          hypothesis_title: cand.hypothesis_title,
          hypothesis_statement: cand.hypothesis_statement,
          business_problem_id: cand.business_problem_id,
          root_cause_id: cand.root_cause_id,
          solution_capability_id: cand.solution_capability_id,
          value_driver_id: cand.value_driver_id,
          expected_improvement: {
            direction: cand.expected_direction,
            expected_range: cand.expected_improvement_summary,
            verification_criteria: cand.verification_criteria,
            related_kpi_name: cand.related_kpi_name
          },
          required_assumptions: cand.required_assumptions,
          confidence_level: cand.confidence,
          validation_status: 'under_review',
          review_status: 'pending_review',
          reasoning_run_id: latestAiRun?.id || null
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Adopted "${cand.hypothesis_title}" as a draft hypothesis awaiting review.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to adopt Value Hypothesis.');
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
          step_number: 8,
          workflow_status: step8?.workflow_status === 'completed' ? 'in_progress' : 'completed'
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(
        step8?.workflow_status === 'completed'
          ? 'Reopened Step 8 for additional hypothesis edits.'
          : 'Marked Step 8 (Value Hypotheses) as Completed.'
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to update Step 8 status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const confirmedCount = hypotheses.filter(
    (h) => h.validation_status === 'confirmed' || h.review_status === 'accepted'
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-text-secondary tabular-nums">
            <span className="font-mono font-semibold text-accent">Step 08</span>
            <span>·</span>
            <span>Value Hypotheses ({hypotheses.length})</span>
            <span>·</span>
            <span>Confirmed ({confirmedCount})</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-text-primary">
            Testable Value Hypothesis Formulation
          </h2>
          <p className="text-xs text-text-secondary max-w-3xl">
            Convert causal chains from Steps 5–7 into explicit, falsifiable hypotheses with target KPI direction,
            required assumptions, and verification criteria prior to deterministic financial modeling.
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
                className={`h-3.5 w-3.5 ${step8?.workflow_status === 'completed' ? 'text-emerald-500' : 'text-text-secondary'}`}
              />
            )}
            <span>{step8?.workflow_status === 'completed' ? 'Step 8 Completed' : 'Mark Step 8 Complete'}</span>
          </button>
          <button
            type="button"
            onClick={() => resetForm()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Hypothesis</span>
          </button>
        </div>
      </section>

      {/* Analytical Completeness Gate */}
      <section className="rounded-2xl border border-border bg-bg-surface p-4 sm:p-5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="font-bold text-text-primary flex items-center gap-2">
            {completeness.readyForQuantification ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <AlertCircle className="h-4 w-4 text-amber-500" />
            )}
            <span>
              {completeness.readyForQuantification
                ? 'Value Architecture Ready for Quantification (Phase 6)'
                : 'Analytical Architecture Completeness Check'}
            </span>
          </div>
          <span className="text-[11px] text-text-secondary tabular-nums">
            {completeness.issues.length} open item{completeness.issues.length === 1 ? '' : 's'}
          </span>
        </div>

        {completeness.issues.length > 0 && (
          <div className="divide-y divide-border/70 border border-border rounded-xl overflow-hidden">
            {completeness.issues.map((issue, idx) => (
              <div
                key={idx}
                className="px-3.5 py-2 bg-bg-primary/30 flex items-center justify-between gap-3"
              >
                <span className="text-text-secondary">{issue.message}</span>
                <button
                  type="button"
                  onClick={() => onNavigateSection(issue.stepTarget)}
                  className="text-accent font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open {issue.stepTarget.replace('_', ' ').toUpperCase()} →
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hypothesis Editor */}
      {editorOpen && (
        <form onSubmit={handleSave} className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-primary">
              {editingId ? 'Edit Value Hypothesis' : 'Create Testable Value Hypothesis'}
            </h3>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-text-primary mb-1">
                Business Problem
              </label>
              <select
                value={problemId}
                onChange={(e) => setProblemId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="">Optional</option>
                {problems.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.problem_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-text-primary mb-1">
                Root Cause
              </label>
              <select
                value={rootCauseId}
                onChange={(e) => setRootCauseId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="">Optional</option>
                {rootCauses.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.root_cause_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-text-primary mb-1">
                Solution Capability
              </label>
              <select
                value={capId}
                onChange={(e) => setCapId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="">Optional</option>
                {solution_capabilities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.capability_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-text-primary mb-1">
                Canonical Value Driver
              </label>
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="">Optional</option>
                {valueDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.value_driver_code} · {d.value_driver_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Hypothesis title (e.g., Automated telemetry alerts cut exception triage cycle time)"
            className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
          />

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-text-primary">
                Testable Statement (If Capability → Mechanism → Expected Change → Conditions)
              </label>
              <button
                type="button"
                onClick={handleComposeTemplate}
                className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
              >
                Fill Structured Template
              </button>
            </div>
            <textarea
              rows={3}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="Write a clear causal statement linking the mechanism to an observable business change..."
              className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={kpiName}
              onChange={(e) => setKpiName(e.target.value)}
              placeholder="Target KPI (e.g., Exception Cycle Time)"
              className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
            />
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
            >
              <option value="increase">Direction: Increase</option>
              <option value="decrease">Direction: Decrease</option>
              <option value="avoid_delay">Direction: Avoid Delay</option>
              <option value="stabilize">Direction: Stabilize</option>
            </select>
            <input
              type="text"
              value={expectedRange}
              onChange={(e) => setExpectedRange(e.target.value)}
              placeholder="Directional target range (no fabricated ROI)"
              className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
            />
          </div>

          <input
            type="text"
            value={verificationCriteria}
            onChange={(e) => setVerificationCriteria(e.target.value)}
            placeholder="Verification criteria (how this hypothesis will be validated with customer data)"
            className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
          />

          <textarea
            rows={2}
            value={assumptionsText}
            onChange={(e) => setAssumptionsText(e.target.value)}
            placeholder="Required assumptions (one per line)"
            className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={validationStatus}
                onChange={(e) => setValidationStatus(e.target.value)}
                className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                {VE_HYPOTHESIS_VALIDATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <select
                value={confidence}
                onChange={(e) => setConfidence(e.target.value as VEConfidenceLevel)}
                className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              >
                <option value="high">High Confidence</option>
                <option value="medium">Medium Confidence</option>
                <option value="low">Low Confidence</option>
                <option value="unvalidated">Unvalidated</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Hypothesis</span>
            </button>
          </div>
        </form>
      )}

      {/* Hypothesis Registry */}
      <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-bold text-text-primary">
              Value Hypotheses Registry ({hypotheses.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={handleRunAi}
            disabled={runningAi || valueDrivers.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {runningAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>Generate VE-AI-08 Proposals</span>
          </button>
        </div>

        <div className="divide-y divide-border">
          {hypotheses.length === 0 ? (
            <div className="p-8 text-center text-xs text-text-secondary space-y-2">
              <p>No Value Hypotheses formulated yet. Click &ldquo;New Hypothesis&rdquo; or run VE-AI-08 below.</p>
            </div>
          ) : (
            hypotheses.map((hyp) => {
              const evCount = evidenceLinks.filter(
                (l) => l.related_object_type === 'value_hypothesis' && l.related_object_id === hyp.id
              ).length;
              return (
                <div key={hyp.id} className="p-5 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-bold text-text-primary">{hyp.hypothesis_title}</div>
                      <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span>Validation: {hyp.validation_status.replace(/_/g, ' ')}</span>
                        <span>·</span>
                        <span>Review: {hyp.review_status.replace(/_/g, ' ')}</span>
                        <span>·</span>
                        <span>Confidence: {hyp.confidence_level}</span>
                        <span>·</span>
                        <span>{evCount} evidence</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {hyp.review_status !== 'accepted' && (
                        <button
                          type="button"
                          disabled={reviewingId === hyp.id}
                          onClick={() => handleReviewHypothesis(hyp, 'accepted')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/20 whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Accept &amp; Confirm</span>
                        </button>
                      )}
                      {hyp.review_status !== 'rejected' && (
                        <button
                          type="button"
                          disabled={reviewingId === hyp.id}
                          onClick={() => handleReviewHypothesis(hyp, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[11px] font-semibold hover:bg-rose-500/20 whitespace-nowrap cursor-pointer"
                        >
                          <XCircle className="h-3 w-3" />
                          <span>Reject</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAttachTarget({ id: hyp.id, label: hyp.hypothesis_title })}
                        title="Attach Evidence"
                        className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => resetForm(hyp)}
                        title="Edit Hypothesis"
                        className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(hyp.id, hyp.hypothesis_title)}
                        title="Delete Hypothesis"
                        className="p-1.5 rounded-lg text-text-secondary hover:text-rose-500 hover:bg-bg-primary cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {hyp.hypothesis_statement && (
                    <p className="text-xs text-text-primary leading-relaxed">{hyp.hypothesis_statement}</p>
                  )}

                  <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-2">
                    {hyp.business_problem_id && <span>Problem: {problemMap.get(hyp.business_problem_id)}</span>}
                    {hyp.root_cause_id && <span>· Cause: {rcMap.get(hyp.root_cause_id)}</span>}
                    {hyp.solution_capability_id && <span>· Capability: {capMap.get(hyp.solution_capability_id)}</span>}
                    {hyp.value_driver_id && <span>· Driver: {driverMap.get(hyp.value_driver_id)}</span>}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-1">
                      <div className="text-[11px] font-semibold text-text-primary">
                        Expected Operational Improvement
                      </div>
                      <div className="text-text-secondary">
                        KPI: {hyp.expected_improvement?.related_kpi_name || 'Unspecified'} · Direction:{' '}
                        {hyp.expected_improvement?.direction || 'increase'}
                        {hyp.expected_improvement?.expected_range &&
                          ` · Range: ${hyp.expected_improvement.expected_range}`}
                      </div>
                      {hyp.expected_improvement?.verification_criteria && (
                        <div className="text-[11px] text-text-secondary">
                          Verification: {hyp.expected_improvement.verification_criteria}
                        </div>
                      )}
                    </div>

                    <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-1">
                      <div className="text-[11px] font-semibold text-text-primary">
                        Required Assumptions ({hyp.required_assumptions?.length || 0})
                      </div>
                      {hyp.required_assumptions && hyp.required_assumptions.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-0.5 text-text-secondary text-[11px]">
                          {hyp.required_assumptions.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-[11px] text-text-secondary">None logged yet</div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* VE-AI-08 Proposals */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <span>VE-AI-08 Value Hypothesis Generator</span>
          </h3>
          <p className="text-[11px] text-text-secondary">
            Generates candidate hypotheses and verification questions without financial speculation; adopt drafts above to review.
          </p>
        </div>

        {aiResult ? (
          <div className="space-y-4 pt-3 border-t border-border">
            <p className="text-xs text-text-primary">{aiResult.analysis_summary}</p>

            {aiResult.candidate_hypotheses?.length > 0 && (
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {aiResult.candidate_hypotheses.map((cand, idx) => (
                  <div
                    key={`${cand.hypothesis_title}-${idx}`}
                    className="p-4 bg-bg-primary/40 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-bold text-text-primary">{cand.hypothesis_title}</div>
                      <p className="text-xs text-text-secondary">{cand.hypothesis_statement}</p>
                      <div className="text-[11px] text-text-secondary">
                        KPI: {cand.related_kpi_name} ({cand.expected_direction}) · Confidence: {cand.confidence}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdoptCandidate(idx, cand)}
                      disabled={adoptingKey === `hyp-${idx}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-accent/50 bg-accent/10 text-text-primary text-xs font-semibold hover:bg-accent/20 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {adoptingKey === `hyp-${idx}` && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>Adopt as Draft Hypothesis</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {aiResult.critical_validation_questions?.length > 0 && (
              <div className="space-y-1 text-xs">
                <div className="text-[11px] font-semibold text-text-primary">
                  Critical Validation Questions Before Financial Modeling
                </div>
                <ul className="list-disc pl-4 space-y-1 text-text-secondary">
                  {aiResult.critical_validation_questions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs text-text-secondary">
            Click &ldquo;Generate VE-AI-08 Proposals&rdquo; above after selecting canonical Value Drivers in Step 7.
          </div>
        )}
      </section>

      {attachTarget && (
        <VEEvidenceAttachModal
          isOpen
          projectId={project.id}
          organizationId={organizationId}
          targetType="value_hypothesis"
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
