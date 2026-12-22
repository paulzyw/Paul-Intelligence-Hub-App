import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Edit3,
  Layers,
  Loader2,
  Paperclip,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2
} from 'lucide-react';
import type {
  VEAISolutionAnalysisResult,
  VECapabilityValidationStatus,
  VEEvidenceRecord,
  VEProjectDetailPayload,
  VESolutionCapabilityRecord,
  VEWorkspaceSection
} from '../types';
import {
  VE_CAPABILITY_STATUS_OPTIONS,
  formatVEDateTime,
  valueEngineeringService
} from '../services/valueEngineeringService';
import { VEEvidenceAttachModal } from './VEEvidenceAttachModal';

export interface VESolutionDefinitionViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

const SOLUTION_PROFILE_STATUS_OPTIONS: ReadonlyArray<{
  value: 'draft' | 'in_review' | 'confirmed' | 'requires_review';
  label: string;
}> = [
  { value: 'draft', label: 'Draft' },
  { value: 'in_review', label: 'In Review' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'requires_review', label: 'Requires Review' }
];

const parseLineList = (raw: string): string[] =>
  raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export const VESolutionDefinitionView: React.FC<VESolutionDefinitionViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const {
    project,
    solution_profile,
    solution_capabilities,
    resolved_classification,
    latest_ai_solution_runs
  } = detail;

  // Profile form state
  const [solutionName, setSolutionName] = useState(solution_profile?.solution_name || '');
  const [vendorName, setVendorName] = useState(solution_profile?.vendor_name || '');
  const [solutionForm, setSolutionForm] = useState(solution_profile?.solution_form || '');
  const [deploymentModel, setDeploymentModel] = useState(solution_profile?.deployment_model || '');
  const [solutionDescription, setSolutionDescription] = useState(
    solution_profile?.solution_description || ''
  );
  const [profileStatus, setProfileStatus] = useState<
    'draft' | 'in_review' | 'confirmed' | 'requires_review'
  >((solution_profile?.profile_status as any) || 'draft');
  const [operationalImprovementsText, setOperationalImprovementsText] = useState(
    (solution_profile?.expected_operational_improvements || []).join('\n')
  );
  const [businessBenefitsText, setBusinessBenefitsText] = useState(
    (solution_profile?.expected_business_benefits || []).join('\n')
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Project Evidence list for linking capabilities
  const [projectEvidence, setProjectEvidence] = useState<VEEvidenceRecord[]>([]);

  // Capability editor state
  const [showCapForm, setShowCapForm] = useState(false);
  const [editingCapId, setEditingCapId] = useState<string | null>(null);
  const [capName, setCapName] = useState('');
  const [capDesc, setCapDesc] = useState('');
  const [capMechanism, setCapMechanism] = useState('');
  const [capProcess, setCapProcess] = useState('');
  const [capImprovement, setCapImprovement] = useState('');
  const [capStatus, setCapStatus] = useState<VECapabilityValidationStatus>('user_provided');
  const [capEvidenceId, setCapEvidenceId] = useState<string>('');
  const [savingCap, setSavingCap] = useState(false);
  const [deletingCapId, setDeletingCapId] = useState<string | null>(null);

  // Evidence attach modal for an existing capability
  const [attachTargetCap, setAttachTargetCap] = useState<VESolutionCapabilityRecord | null>(null);

  // AI Solution Analysis state (VE-AI-06)
  const [runningAi, setRunningAi] = useState(false);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [latestAiPayload, setLatestAiPayload] = useState<VEAISolutionAnalysisResult | null>(
    (latest_ai_solution_runs?.[0]?.output_payload as VEAISolutionAnalysisResult | null) || null
  );

  const step2 = (detail.workflow_steps || []).find((s) => s.step_number === 2);

  useEffect(() => {
    setSolutionName(solution_profile?.solution_name || '');
    setVendorName(solution_profile?.vendor_name || '');
    setSolutionForm(solution_profile?.solution_form || '');
    setDeploymentModel(solution_profile?.deployment_model || '');
    setSolutionDescription(solution_profile?.solution_description || '');
    setProfileStatus((solution_profile?.profile_status as any) || 'draft');
    setOperationalImprovementsText(
      (solution_profile?.expected_operational_improvements || []).join('\n')
    );
    setBusinessBenefitsText((solution_profile?.expected_business_benefits || []).join('\n'));
  }, [solution_profile]);

  useEffect(() => {
    const serverLatest = latest_ai_solution_runs?.[0]?.output_payload || null;
    if (serverLatest) {
      setLatestAiPayload(serverLatest);
    }
  }, [latest_ai_solution_runs]);

  const loadEvidence = useCallback(async () => {
    try {
      const res = await valueEngineeringService.listEvidence(project.id, { organizationId });
      setProjectEvidence(res.evidence || []);
    } catch {
      // Non-blocking
    }
  }, [project.id, organizationId]);

  useEffect(() => {
    loadEvidence();
  }, [loadEvidence]);

  const evidenceMap = useMemo(
    () => new Map(projectEvidence.map((e) => [e.id, e])),
    [projectEvidence]
  );

  const resetCapForm = () => {
    setEditingCapId(null);
    setCapName('');
    setCapDesc('');
    setCapMechanism('');
    setCapProcess('');
    setCapImprovement('');
    setCapStatus('user_provided');
    setCapEvidenceId('');
    setShowCapForm(false);
  };

  const openEditCap = (cap: VESolutionCapabilityRecord) => {
    setEditingCapId(cap.id);
    setCapName(cap.capability_name);
    setCapDesc(cap.capability_description || '');
    setCapMechanism(cap.functional_mechanism || '');
    setCapProcess(cap.affected_business_process || '');
    setCapImprovement(cap.expected_operational_improvement || '');
    setCapStatus((cap.validation_status as VECapabilityValidationStatus) || 'user_provided');
    setCapEvidenceId(cap.evidence_record_id || '');
    setShowCapForm(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!solutionName.trim()) {
      onError('Actual Proposed Solution Name is required.');
      return;
    }
    setSavingProfile(true);
    try {
      const saved = await valueEngineeringService.upsertSolutionProfile(
        {
          ve_project_id: project.id,
          solution_name: solutionName.trim(),
          vendor_name: vendorName.trim(),
          solution_form: solutionForm.trim(),
          deployment_model: deploymentModel.trim(),
          solution_description: solutionDescription.trim(),
          solution_category_id: project.primary_solution_category_id || 'not_yet_determined',
          expected_operational_improvements: parseLineList(operationalImprovementsText),
          expected_business_benefits: parseLineList(businessBenefitsText),
          profile_status: profileStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Saved Solution Profile "${saved.solution_name}" (v${saved.version_number ?? 1}).`);
    } catch (err: any) {
      onError(err?.message || 'Failed to save Solution Profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveCapability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capName.trim()) {
      onError('Capability name is required.');
      return;
    }
    setSavingCap(true);
    try {
      const saved = await valueEngineeringService.upsertSolutionCapability(
        {
          ve_project_id: project.id,
          ...(editingCapId ? { capability_id: editingCapId } : {}),
          capability_name: capName.trim(),
          capability_description: capDesc.trim(),
          functional_mechanism: capMechanism.trim(),
          affected_business_process: capProcess.trim(),
          expected_operational_improvement: capImprovement.trim(),
          validation_status: capStatus,
          source_type: capEvidenceId ? 'documented_evidence' : 'user_provided',
          evidence_record_id: capEvidenceId || null
        },
        { organizationId }
      );
      resetCapForm();
      await onRefreshProject();
      onNotice(
        `${editingCapId ? 'Updated' : 'Added'} capability "${saved.capability_name}".`
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to save solution capability.');
    } finally {
      setSavingCap(false);
    }
  };

  const handleDeleteCapability = async (cap: VESolutionCapabilityRecord) => {
    setDeletingCapId(cap.id);
    try {
      await valueEngineeringService.deleteSolutionCapability(project.id, cap.id, {
        organizationId
      });
      await onRefreshProject();
      onNotice(`Removed capability "${cap.capability_name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to delete capability.');
    } finally {
      setDeletingCapId(null);
    }
  };

  const handleRunAiAnalysis = async () => {
    if (!solution_profile) {
      onError('Save the Solution Profile first before running VE-AI-06 Solution Analysis.');
      return;
    }
    setRunningAi(true);
    try {
      const res = await valueEngineeringService.runAiSolutionAnalysis(project.id, {
        organizationId
      });
      setLatestAiPayload(res.analysis);
      await onRefreshProject();
      onNotice('VE-AI-06 Solution Capability Analysis completed (human review required).');
    } catch (err: any) {
      onError(err?.message || 'Failed to run VE-AI-06 Solution Analysis.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleToggleStep2 = async () => {
    try {
      setUpdatingStep(true);
      const nextStatus = step2?.workflow_status === 'completed' ? 'in_progress' : 'completed';
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 2,
          workflow_status: nextStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(nextStatus === 'completed' ? 'Step 2 marked completed.' : 'Step 2 reopened.');
    } catch (err: any) {
      onError(err?.message || 'Failed to update Step 2 status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const catName = resolved_classification.solution_category.category?.name || 'Not Yet Determined';
  const domainName = resolved_classification.solution_category.domain?.name || 'Unassigned Domain';

  return (
    <div className="space-y-6">
      {/* Step 2 Boundary Banner */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
              Step 2 · Solution Definition &amp; Capability Mapping
            </div>
            <h2 className="text-lg font-bold text-text-primary">
              Actual Proposed Solution Profile
            </h2>
            <p className="text-xs text-text-secondary max-w-3xl">
              Define the actual solution proposed for <strong className="text-text-primary">{project.customer_organization_name}</strong> independently from its Solution Category. Capabilities are never inferred from category defaults without documented evidence or user validation.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection('evidence')}
              className="px-3.5 py-2 rounded-xl border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent/60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Evidence Repository ({detail.counts.evidence})
            </button>

            <button
              type="button"
              onClick={handleToggleStep2}
              disabled={updatingStep || !solution_profile}
              title={!solution_profile ? 'Save the Solution Profile first before marking Step 2 complete' : undefined}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
                step2?.workflow_status === 'completed'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                  : 'bg-bg-primary text-text-primary border-border hover:border-accent/40'
              }`}
            >
              {updatingStep ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span>{step2?.workflow_status === 'completed' ? 'Completed' : 'Mark Step 2 Complete'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/70 text-xs">
          <div>
            <span className="text-text-secondary">Assigned Solution Category (Taxonomy): </span>
            <strong className="text-text-primary">
              {domainName} / {catName}
            </strong>
          </div>
          <div>
            <span className="text-text-secondary">Actual Proposed Solution Record: </span>
            <strong className="text-text-primary">
              {solution_profile?.solution_name || 'Not saved yet'}
            </strong>
            {solution_profile?.version_number ? (
              <span className="text-text-secondary ml-1.5 font-mono tabular-nums">
                (v{solution_profile.version_number})
              </span>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Solution Profile Form + Capabilities Registry */}
        <div className="xl:col-span-7 space-y-6">
          <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary inline-flex items-center gap-2">
                <Layers className="h-4 w-4 text-accent" />
                <span>Proposed Solution Specification</span>
              </h3>
              <span className="text-[11px] font-mono text-text-secondary">
                Status: {solution_profile?.profile_status || 'unsaved'}
              </span>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-text-primary mb-1">
                    Actual Solution Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={solutionName}
                    onChange={(e) => setSolutionName(e.target.value)}
                    placeholder="e.g., Enterprise Workflow & Analytics Suite"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-text-primary mb-1">Vendor / Provider</label>
                  <input
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g., Internal Platform / Vendor Name"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-text-primary mb-1">Solution Form Factor</label>
                  <input
                    type="text"
                    value={solutionForm}
                    onChange={(e) => setSolutionForm(e.target.value)}
                    placeholder="e.g., SaaS Platform + Analytics Module + Managed Services"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-text-primary mb-1">Deployment Model</label>
                  <input
                    type="text"
                    value={deploymentModel}
                    onChange={(e) => setDeploymentModel(e.target.value)}
                    placeholder="e.g., Cloud SaaS / Private VPC / Hybrid"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-text-primary mb-1">
                    Solution Architecture &amp; Scope Description
                  </label>
                  <textarea
                    rows={3}
                    value={solutionDescription}
                    onChange={(e) => setSolutionDescription(e.target.value)}
                    placeholder="Describe the concrete modules, data integrations, and operational boundary of the proposed solution."
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent custom-scrollbar-vertical"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-text-primary mb-1">
                    Expected Operational Improvements
                  </label>
                  <textarea
                    rows={3}
                    value={operationalImprovementsText}
                    onChange={(e) => setOperationalImprovementsText(e.target.value)}
                    placeholder="e.g., Earlier anomaly identification&#10;Automated workflow routing"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent custom-scrollbar-vertical"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-text-primary mb-1">
                    Expected Business Benefits
                  </label>
                  <textarea
                    rows={3}
                    value={businessBenefitsText}
                    onChange={(e) => setBusinessBenefitsText(e.target.value)}
                    placeholder="e.g., Cycle-time risk avoidance&#10;Manual coordination effort savings"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent custom-scrollbar-vertical"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-text-primary mb-1">
                    Profile Governance Status
                  </label>
                  <select
                    value={profileStatus}
                    onChange={(e) => setProfileStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                  >
                    {SOLUTION_PROFILE_STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {savingProfile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Save Solution Profile</span>
                  </button>
                </div>
              </div>
            </form>
          </section>

          {/* Capabilities Registry */}
          <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-text-primary inline-flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-accent" />
                  <span>Documented Solution Capabilities ({solution_capabilities.length})</span>
                </h3>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  Each capability must state its functional mechanism, affected process, and validation status.
                </p>
              </div>
              <button
                type="button"
                disabled={!solution_profile}
                onClick={() => {
                  if (showCapForm) {
                    resetCapForm();
                  } else {
                    setShowCapForm(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-40 shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{showCapForm ? 'Cancel' : 'Add Capability'}</span>
              </button>
            </div>

            {!solution_profile && (
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
                Save the Proposed Solution Profile above before adding structured capabilities.
              </div>
            )}

            {showCapForm && solution_profile && (
              <form
                onSubmit={handleSaveCapability}
                className="p-4 rounded-xl border border-accent/40 bg-bg-primary/50 space-y-3 text-xs"
              >
                <div className="font-bold text-text-primary">
                  {editingCapId ? 'Edit Solution Capability' : 'New Solution Capability'}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-text-primary mb-1">
                      Capability Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={capName}
                      onChange={(e) => setCapName(e.target.value)}
                      placeholder="e.g., Predictive Bottleneck & Risk Scoring"
                      className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-text-primary mb-1">
                      Validation Status
                    </label>
                    <select
                      value={capStatus}
                      onChange={(e) => setCapStatus(e.target.value as VECapabilityValidationStatus)}
                      className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                    >
                      {VE_CAPABILITY_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-text-primary mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={capDesc}
                      onChange={(e) => setCapDesc(e.target.value)}
                      placeholder="What this capability does in practical operational terms."
                      className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-text-primary mb-1">
                      Functional Mechanism
                    </label>
                    <input
                      type="text"
                      value={capMechanism}
                      onChange={(e) => setCapMechanism(e.target.value)}
                      placeholder="How it operates (e.g., automated telemetry rules + alerts)"
                      className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-text-primary mb-1">
                      Affected Business Process
                    </label>
                    <input
                      type="text"
                      value={capProcess}
                      onChange={(e) => setCapProcess(e.target.value)}
                      placeholder="e.g., Site Monitoring & Exception Escalation"
                      className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-text-primary mb-1">
                      Expected Operational Improvement
                    </label>
                    <input
                      type="text"
                      value={capImprovement}
                      onChange={(e) => setCapImprovement(e.target.value)}
                      placeholder="e.g., Reduces exception triage lag"
                      className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-text-primary mb-1">
                      Primary Supporting Evidence (Optional)
                    </label>
                    <select
                      value={capEvidenceId}
                      onChange={(e) => setCapEvidenceId(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary"
                    >
                      <option value="">No evidence linked yet</option>
                      {projectEvidence.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.evidence_name} ({ev.validation_status})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={resetCapForm}
                    className="px-3 py-1.5 rounded-lg border border-border text-text-secondary hover:text-text-primary cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCap}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-black font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {savingCap && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{editingCapId ? 'Update Capability' : 'Save Capability'}</span>
                  </button>
                </div>
              </form>
            )}

            {solution_capabilities.length === 0 ? (
              <div className="py-8 text-center text-xs text-text-secondary border border-dashed border-border rounded-xl">
                No capabilities documented yet. Add explicit solution capabilities rather than relying on category labels.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
                {solution_capabilities.map((cap) => {
                  const linkedEv = cap.evidence_record_id
                    ? evidenceMap.get(cap.evidence_record_id)
                    : null;
                  return (
                    <div key={cap.id} className="p-4 space-y-2 text-xs bg-bg-surface">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-text-primary">{cap.capability_name}</div>
                          {cap.capability_description && (
                            <p className="text-text-secondary mt-0.5 leading-relaxed">
                              {cap.capability_description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setAttachTargetCap(cap)}
                            title="Attach or Upload Supporting Evidence"
                            className="px-2 py-1 rounded-lg border border-border text-[11px] font-semibold text-text-primary hover:border-accent inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Paperclip className="h-3 w-3 text-accent" />
                            <span>Evidence</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCap(cap)}
                            aria-label={`Edit ${cap.capability_name}`}
                            className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-text-primary cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingCapId === cap.id}
                            onClick={() => handleDeleteCapability(cap)}
                            aria-label={`Delete ${cap.capability_name}`}
                            className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-rose-500 cursor-pointer"
                          >
                            {deletingCapId === cap.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-secondary">
                        <span>
                          Status:{' '}
                          <strong
                            className={
                              cap.validation_status === 'documented' ||
                              cap.validation_status === 'customer_confirmed'
                                ? 'text-emerald-500'
                                : cap.validation_status === 'not_supported'
                                  ? 'text-rose-500'
                                  : 'text-amber-500'
                            }
                          >
                            {cap.validation_status.replace(/_/g, ' ')}
                          </strong>
                        </span>
                        {cap.affected_business_process && (
                          <span>Process: {cap.affected_business_process}</span>
                        )}
                        {cap.functional_mechanism && (
                          <span>Mechanism: {cap.functional_mechanism}</span>
                        )}
                        {linkedEv && (
                          <span className="text-accent font-medium">
                            Evidence: {linkedEv.evidence_name}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: VE-AI-06 Solution Capability Analyzer */}
        <aside className="xl:col-span-5 rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                <Sparkles className="h-3.5 w-3.5" />
                <span>VE-AI-06 · Solution Analyzer</span>
              </div>
              <h3 className="text-sm font-bold text-text-primary mt-0.5">
                Capability &amp; Evidence Sufficiency Check
              </h3>
            </div>
            <button
              type="button"
              disabled={runningAi || !solution_profile}
              onClick={handleRunAiAnalysis}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 shrink-0 cursor-pointer"
            >
              {runningAi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{runningAi ? 'Analyzing...' : 'Run VE-AI-06'}</span>
            </button>
          </div>

          <div className="p-3 rounded-xl border border-border bg-bg-primary/50 text-[11px] text-text-secondary flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              AI analysis never infers capabilities from the Solution Category alone and never auto-confirms claims without human review or linked documentation.
            </span>
          </div>

          {!latestAiPayload ? (
            <div className="py-10 text-center text-xs text-text-secondary space-y-1.5">
              <p>No VE-AI-06 solution analysis has been run for this project yet.</p>
              <p className="text-[11px]">
                Save the Solution Profile and capabilities, then run VE-AI-06 to audit unsupported claims and proof gaps.
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              {latest_ai_solution_runs?.[0] && (
                <div className="flex items-center justify-between text-[11px] font-mono text-text-secondary">
                  <span>
                    Confidence:{' '}
                    <strong className="text-text-primary capitalize">{latestAiPayload.confidence}</strong>
                  </span>
                  <span className="tabular-nums">
                    {formatVEDateTime(
                      latest_ai_solution_runs[0].completed_at ||
                        latest_ai_solution_runs[0].started_at
                    )}
                  </span>
                </div>
              )}

              <div className="p-3.5 rounded-xl border border-border bg-bg-primary/40 space-y-1">
                <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                  Executive Summary
                </div>
                <p className="text-text-primary leading-relaxed">{latestAiPayload.analysis_summary}</p>
              </div>

              {latestAiPayload.documented_capabilities.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-500 font-bold inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Documented Capabilities</span>
                  </div>
                  <ul className="space-y-1 text-text-primary list-disc pl-4">
                    {latestAiPayload.documented_capabilities.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {latestAiPayload.unsupported_claims.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-amber-500 font-bold inline-flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Unsupported / Unverified Claims</span>
                  </div>
                  <ul className="space-y-1 text-text-secondary list-disc pl-4">
                    {latestAiPayload.unsupported_claims.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {latestAiPayload.capability_gaps.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary font-bold">
                    Missing Solution Proof &amp; Gaps
                  </div>
                  <ul className="space-y-1 text-text-secondary list-disc pl-4">
                    {latestAiPayload.capability_gaps.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {latestAiPayload.verification_questions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-accent font-bold">
                    Recommended Verification Questions
                  </div>
                  <ul className="space-y-1 text-text-primary list-disc pl-4">
                    {latestAiPayload.verification_questions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {latestAiPayload.recommended_actions.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-border">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary font-bold">
                    Next Validation Actions
                  </div>
                  <ul className="space-y-1 text-text-secondary list-disc pl-4">
                    {latestAiPayload.recommended_actions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {attachTargetCap && (
        <VEEvidenceAttachModal
          isOpen={true}
          projectId={project.id}
          organizationId={organizationId}
          targetType="solution_capability"
          targetId={attachTargetCap.id}
          targetLabel={attachTargetCap.capability_name}
          defaultEvidenceType="documented_solution_capability"
          onClose={() => setAttachTargetCap(null)}
          onAttached={async ({ evidence }) => {
            await loadEvidence();
            await onRefreshProject();
            onNotice(`Linked "${evidence.evidence_name}" to "${attachTargetCap.capability_name}".`);
          }}
          onError={onError}
        />
      )}
    </div>
  );
};
