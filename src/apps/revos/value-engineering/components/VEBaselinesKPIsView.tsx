import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Gauge,
  Loader2,
  Paperclip,
  Plus,
  Sparkles,
  Trash2
} from 'lucide-react';
import {
  VE_ASSUMPTION_CATEGORY_OPTIONS,
  VE_KPI_DIRECTIONALITY_OPTIONS,
  valueEngineeringService
} from '../services/valueEngineeringService';
import type {
  VEAssumptionCategory,
  VEAssumptionRecord,
  VEBaselineKPIRecord,
  VEConfidenceLevel,
  VEKPIDirectionality,
  VEKPIValidationStatus,
  VEProjectDetailPayload,
  VEWorkspaceSection
} from '../types';
import { VEEvidenceAttachModal } from './VEEvidenceAttachModal';

export interface VEBaselinesKPIsViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export const VEBaselinesKPIsView: React.FC<VEBaselinesKPIsViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNavigateSection,
  onNotice,
  onError
}) => {
  const { project, workflow_steps } = detail;
  const kpis = detail.baselines_kpis || [];
  const assumptions = detail.assumptions || [];
  const evidenceLinks = detail.evidence_links || [];
  const step9 = workflow_steps.find((s) => s.step_number === 9);

  const [kpiEditorOpen, setKpiEditorOpen] = useState(false);
  const [editingKpiId, setEditingKpiId] = useState<string | null>(null);
  const [kpiCode, setKpiCode] = useState('');
  const [kpiName, setKpiName] = useState('');
  const [definition, setDefinition] = useState('');
  const [unit, setUnit] = useState('count');
  const [period, setPeriod] = useState('annual');
  const [directionality, setDirectionality] = useState<VEKPIDirectionality>('increase_is_better');
  const [baselineVal, setBaselineVal] = useState('');
  const [targetVal, setTargetVal] = useState('');
  const [kpiValidation, setKpiValidation] = useState<VEKPIValidationStatus>('unreviewed');
  const [savingKpi, setSavingKpi] = useState(false);

  const [assumpEditorOpen, setAssumpEditorOpen] = useState(false);
  const [editingAssumpId, setEditingAssumpId] = useState<string | null>(null);
  const [assumpName, setAssumpName] = useState('');
  const [assumpDesc, setAssumpDesc] = useState('');
  const [assumpCat, setAssumpCat] = useState<VEAssumptionCategory>('operational');
  const [assumpUnit, setAssumpUnit] = useState('');
  const [assumpValueNum, setAssumpValueNum] = useState('');
  const [assumpRationale, setAssumpRationale] = useState('');
  const [assumpConfidence, setAssumpConfidence] = useState<VEConfidenceLevel>('unvalidated');
  const [assumpImportance, setAssumpImportance] = useState<'high' | 'medium' | 'low'>('medium');
  const [savingAssump, setSavingAssump] = useState(false);

  const [runningAi, setRunningAi] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<Record<string, any> | null>(null);
  const [adoptingKey, setAdoptingKey] = useState<string | null>(null);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [attachTarget, setAttachTarget] = useState<{
    objectType: 'kpi_baseline' | 'assumption';
    id: string;
    label: string;
  } | null>(null);

  const latestAiKpiRun = useMemo(() => {
    const runs = detail.latest_ai_financial_runs || [];
    return (
      runs.find(
        (r) =>
          r.reasoning_component_id === 'VE-AI-09' &&
          Array.isArray(r.output_payload?.proposed_kpis)
      ) || null
    );
  }, [detail.latest_ai_financial_runs]);

  const effectiveAiOutput = aiAnalysis || latestAiKpiRun?.output_payload || null;

  const resetKpiForm = (existing?: VEBaselineKPIRecord) => {
    if (existing) {
      setEditingKpiId(existing.id);
      setKpiCode(existing.kpi_code || '');
      setKpiName(existing.kpi_name);
      setDefinition(existing.definition || '');
      setUnit(existing.unit || 'count');
      setPeriod(existing.measurement_period || 'annual');
      setDirectionality(existing.directionality || 'increase_is_better');
      setBaselineVal(existing.baseline_value != null ? String(existing.baseline_value) : '');
      setTargetVal(existing.target_value != null ? String(existing.target_value) : '');
      setKpiValidation(existing.validation_status || 'unreviewed');
    } else {
      setEditingKpiId(null);
      setKpiCode(`KPI-${String(kpis.length + 1).padStart(2, '0')}`);
      setKpiName('');
      setDefinition('');
      setUnit('count');
      setPeriod('annual');
      setDirectionality('increase_is_better');
      setBaselineVal('');
      setTargetVal('');
      setKpiValidation('unreviewed');
    }
    setKpiEditorOpen(true);
  };

  const resetAssumpForm = (existing?: VEAssumptionRecord) => {
    if (existing) {
      setEditingAssumpId(existing.id);
      setAssumpName(existing.assumption_name);
      setAssumpDesc(existing.assumption_description || '');
      setAssumpCat(existing.assumption_category || 'operational');
      setAssumpUnit(existing.unit || '');
      setAssumpValueNum(
        existing.assumption_value?.numeric_value != null
          ? String(existing.assumption_value.numeric_value)
          : ''
      );
      setAssumpRationale(existing.rationale || '');
      setAssumpConfidence(existing.confidence_level || 'unvalidated');
      setAssumpImportance(existing.sensitivity_importance || 'medium');
    } else {
      setEditingAssumpId(null);
      setAssumpName('');
      setAssumpDesc('');
      setAssumpCat('operational');
      setAssumpUnit('');
      setAssumpValueNum('');
      setAssumpRationale('');
      setAssumpConfidence('unvalidated');
      setAssumpImportance('medium');
    }
    setAssumpEditorOpen(true);
  };

  const handleSaveKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kpiName.trim()) {
      onError('KPI Name is required.');
      return;
    }
    try {
      setSavingKpi(true);
      await valueEngineeringService.upsertBaselineKPI(
        {
          ve_project_id: project.id,
          kpi_id: editingKpiId,
          kpi_code: kpiCode.trim() || null,
          kpi_name: kpiName.trim(),
          definition: definition.trim(),
          unit: unit.trim() || 'count',
          measurement_period: period.trim() || 'annual',
          directionality,
          baseline_value: baselineVal.trim() !== '' ? Number(baselineVal) : null,
          target_value: targetVal.trim() !== '' ? Number(targetVal) : null,
          validation_status: kpiValidation
        },
        { organizationId }
      );
      setKpiEditorOpen(false);
      await onRefreshProject();
      onNotice(editingKpiId ? 'KPI updated.' : 'Baseline KPI added.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save KPI.');
    } finally {
      setSavingKpi(false);
    }
  };

  const handleDeleteKpi = async (id: string) => {
    try {
      await valueEngineeringService.deleteBaselineKPI(project.id, id, { organizationId });
      await onRefreshProject();
      onNotice('KPI removed.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete KPI.');
    }
  };

  const handleSaveAssump = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assumpName.trim()) {
      onError('Assumption Name is required.');
      return;
    }
    try {
      setSavingAssump(true);
      await valueEngineeringService.upsertAssumption(
        {
          ve_project_id: project.id,
          assumption_id: editingAssumpId,
          assumption_name: assumpName.trim(),
          assumption_description: assumpDesc.trim(),
          assumption_category: assumpCat,
          unit: assumpUnit.trim() || null,
          assumption_value:
            assumpValueNum.trim() !== '' ? { numeric_value: Number(assumpValueNum) } : {},
          rationale: assumpRationale.trim(),
          confidence_level: assumpConfidence,
          sensitivity_importance: assumpImportance,
          validation_status: 'unreviewed'
        },
        { organizationId }
      );
      setAssumpEditorOpen(false);
      await onRefreshProject();
      onNotice(editingAssumpId ? 'Assumption updated.' : 'Assumption documented.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save assumption.');
    } finally {
      setSavingAssump(false);
    }
  };

  const handleDeleteAssump = async (id: string) => {
    try {
      await valueEngineeringService.deleteAssumption(project.id, id, { organizationId });
      await onRefreshProject();
      onNotice('Assumption removed.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete assumption.');
    }
  };

  const handleRunAiKpiAdvisor = async () => {
    try {
      setRunningAi(true);
      const res = await valueEngineeringService.runAiKpiBaselineAnalysis(project.id, {
        organizationId
      });
      setAiAnalysis(res.analysis);
      await onRefreshProject();
      onNotice('VE-AI-09 KPI & Baseline recommendations generated.');
    } catch (err: any) {
      onError(err?.message || 'Failed to run VE-AI-09 advisor.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleAdoptProposedKpi = async (item: Record<string, any>, idx: number) => {
    try {
      setAdoptingKey(`kpi-${idx}`);
      await valueEngineeringService.upsertBaselineKPI(
        {
          ve_project_id: project.id,
          kpi_code: item.kpi_code || `KPI-${String(kpis.length + 1).padStart(2, '0')}`,
          kpi_name: item.kpi_name,
          definition: item.definition || item.rationale || '',
          unit: item.unit || 'count',
          measurement_period: item.measurement_period || 'annual',
          directionality: item.directionality || 'increase_is_better',
          baseline_value: item.suggested_baseline ?? null,
          target_value: item.suggested_target ?? null,
          validation_status: 'unreviewed'
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Adopted KPI '${item.kpi_name}' for baseline verification.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to adopt KPI.');
    } finally {
      setAdoptingKey(null);
    }
  };

  const handleAdoptProposedAssump = async (item: Record<string, any>, idx: number) => {
    try {
      setAdoptingKey(`assump-${idx}`);
      await valueEngineeringService.upsertAssumption(
        {
          ve_project_id: project.id,
          assumption_name: item.assumption_name,
          assumption_description: item.assumption_description || '',
          assumption_category: item.assumption_category || 'operational',
          rationale: item.rationale || '',
          confidence_level: item.confidence_level || 'unvalidated',
          sensitivity_importance: item.sensitivity_importance || 'medium',
          validation_status: 'unreviewed'
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Adopted assumption '${item.assumption_name}'.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to adopt assumption.');
    } finally {
      setAdoptingKey(null);
    }
  };

  const handleToggleStep9 = async () => {
    try {
      setUpdatingStep(true);
      const nextStatus = step9?.workflow_status === 'completed' ? 'in_progress' : 'completed';
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 9,
          workflow_status: nextStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(nextStatus === 'completed' ? 'Step 9 marked completed.' : 'Step 9 reopened.');
    } catch (err: any) {
      onError(err?.message || 'Failed to update step status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  const linkCountFor = (type: string, id: string) =>
    evidenceLinks.filter((l) => l.related_object_type === type && l.related_object_id === id).length;

  return (
    <div className="space-y-6">
      {/* Step Header */}
      <div className="bg-bg-surface border border-border rounded-2xl p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
            <Gauge className="w-4 h-4" />
            Step 9 · Baselines, 3-Level KPIs & Assumptions
          </div>
          <h2 className="text-xl font-bold text-text-primary">
            Operational KPI Model & Verification Baselines
          </h2>
          <p className="text-sm text-text-secondary">
            Establish current customer baselines vs target improvements across Activity, Operational,
            and Outcome KPIs, and document explicit assumptions ahead of financial modeling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRunAiKpiAdvisor}
            disabled={runningAi}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-xs font-semibold hover:border-accent/60 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {runningAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300" />}
            Run VE-AI-09 KPI Advisor
          </button>

          <button
            type="button"
            onClick={() => resetKpiForm()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add KPI Baseline
          </button>

          <button
            type="button"
            onClick={handleToggleStep9}
            disabled={updatingStep || kpis.length === 0}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              step9?.workflow_status === 'completed'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-bg-primary text-text-primary border-border hover:border-accent/40 disabled:opacity-40'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {step9?.workflow_status === 'completed' ? 'Completed' : 'Mark Step 9 Complete'}
          </button>
        </div>
      </div>

      {/* VE-AI-09 Advisor Suggestions */}
      {effectiveAiOutput && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                VE-AI-09 Proposal · Confirmation Required
              </span>
              <p className="text-sm text-text-primary mt-1 leading-relaxed">{effectiveAiOutput.analysis_summary}</p>
            </div>
          </div>

          {Array.isArray(effectiveAiOutput.proposed_kpis) && effectiveAiOutput.proposed_kpis.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {effectiveAiOutput.proposed_kpis.map((item: any, idx: number) => (
                <div
                  key={idx}
                  className="bg-bg-surface border border-amber-500/30 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-text-secondary font-medium">
                      <span>{item.kpi_code || 'KPI'} · {String(item.kpi_level || 'operational').replace(/_/g, ' ')}</span>
                      <span>{item.unit} / {item.measurement_period}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-text-primary mt-0.5">{item.kpi_name}</h4>
                    <p className="text-xs text-text-secondary mt-1">{item.definition}</p>
                    <div className="flex items-center gap-4 mt-2 text-xs font-mono text-text-primary">
                      <span>Baseline: {item.suggested_baseline ?? 'TBD'}</span>
                      <span>Target: {item.suggested_target ?? 'TBD'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdoptProposedKpi(item, idx)}
                    disabled={adoptingKey === `kpi-${idx}`}
                    className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {adoptingKey === `kpi-${idx}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                    Adopt KPI
                  </button>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(effectiveAiOutput.proposed_assumptions) && effectiveAiOutput.proposed_assumptions.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">Proposed Planning Assumptions</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {effectiveAiOutput.proposed_assumptions.map((a: any, idx: number) => (
                  <div key={idx} className="bg-bg-surface border border-amber-500/30 rounded-xl p-3 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-text-primary">{a.assumption_name}</div>
                      <div className="text-xs text-text-secondary mt-0.5">{a.assumption_description}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdoptProposedAssump(a, idx)}
                      disabled={adoptingKey === `assump-${idx}`}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-bg-primary border border-border text-text-primary text-xs font-semibold hover:border-accent/60 cursor-pointer"
                    >
                      Adopt
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* KPI Baseline Table */}
      <div className="bg-bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-text-primary">Baseline vs Target KPI Registry</h3>
            <p className="text-xs text-text-secondary">
              Verified operational baselines and target metrics anchored to customer evidence
            </p>
          </div>
          <span className="text-xs font-semibold text-text-secondary tabular-nums">{kpis.length} KPIs defined</span>
        </div>

        {kpiEditorOpen && (
          <form onSubmit={handleSaveKpi} className="p-6 bg-bg-primary/60 border-b border-border space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">KPI Code</label>
                <input
                  type="text"
                  value={kpiCode}
                  onChange={(e) => setKpiCode(e.target.value)}
                  placeholder="KPI-01"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-text-primary mb-1">KPI Name *</label>
                <input
                  type="text"
                  value={kpiName}
                  onChange={(e) => setKpiName(e.target.value)}
                  placeholder="e.g., Cycle Time / On-Time Delivery Rate"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Directionality</label>
                <select
                  value={directionality}
                  onChange={(e) => setDirectionality(e.target.value as VEKPIDirectionality)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  {VE_KPI_DIRECTIONALITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Baseline Value</label>
                <input
                  type="number"
                  step="any"
                  value={baselineVal}
                  onChange={(e) => setBaselineVal(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Target Value</label>
                <input
                  type="number"
                  step="any"
                  value={targetVal}
                  onChange={(e) => setTargetVal(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Unit</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="months, %, USD, hours"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Cadence</label>
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Validation</label>
                <select
                  value={kpiValidation}
                  onChange={(e) => setKpiValidation(e.target.value as VEKPIValidationStatus)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="unreviewed">Unreviewed</option>
                  <option value="requires_verification">Requires Verification</option>
                  <option value="validated">Validated</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Definition & Calculation Notes</label>
              <textarea
                rows={2}
                value={definition}
                onChange={(e) => setDefinition(e.target.value)}
                placeholder="How is this metric measured in current customer systems?"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setKpiEditorOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingKpi}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {savingKpi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingKpiId ? 'Save KPI Changes' : 'Create KPI'}
              </button>
            </div>
          </form>
        )}

        {kpis.length === 0 ? (
          <div className="p-10 text-center text-sm text-text-secondary">
            No KPIs defined yet. Click <strong className="text-text-primary">Add KPI Baseline</strong> or run{' '}
            <strong className="text-text-primary">VE-AI-09 KPI Advisor</strong> to populate baseline metrics.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-bg-primary/60 text-[11px] font-bold uppercase tracking-wider text-text-secondary">
                  <th className="py-3 px-4">KPI</th>
                  <th className="py-3 px-4">Baseline</th>
                  <th className="py-3 px-4">Target</th>
                  <th className="py-3 px-4">Delta / Direction</th>
                  <th className="py-3 px-4">Validation</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {kpis.map((kpi) => {
                  const delta =
                    kpi.baseline_value != null && kpi.target_value != null
                      ? kpi.target_value - kpi.baseline_value
                      : null;
                  const evCount = linkCountFor('kpi_baseline', kpi.id);
                  return (
                    <tr key={kpi.id} className="hover:bg-bg-primary/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-text-secondary">
                            {kpi.kpi_code || 'KPI'}
                          </span>
                          <span className="font-semibold text-text-primary">{kpi.kpi_name}</span>
                        </div>
                        {kpi.definition && (
                          <div className="text-xs text-text-secondary mt-0.5 line-clamp-1">
                            {kpi.definition}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-text-primary">
                        {kpi.baseline_value != null ? `${kpi.baseline_value} ${kpi.unit}` : '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-accent">
                        {kpi.target_value != null ? `${kpi.target_value} ${kpi.unit}` : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-text-secondary">
                        <div className="font-mono tabular-nums text-text-primary">
                          {delta != null ? `${delta > 0 ? '+' : ''}${Number(delta.toFixed(2))} ${kpi.unit}` : '—'}
                        </div>
                        <div className="text-[11px] text-text-secondary/80">
                          {kpi.directionality.replace(/_/g, ' ')} · {kpi.measurement_period}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold border ${
                            kpi.validation_status === 'validated'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : kpi.validation_status === 'requires_verification'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              : 'bg-bg-primary text-text-secondary border-border'
                          }`}
                        >
                          {kpi.validation_status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() =>
                            setAttachTarget({ objectType: 'kpi_baseline', id: kpi.id, label: kpi.kpi_name })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs text-text-secondary hover:text-accent rounded hover:bg-bg-primary cursor-pointer"
                          title="Link supporting evidence"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          {evCount > 0 && <span className="font-mono">{evCount}</span>}
                        </button>
                        <button
                          type="button"
                          onClick={() => resetKpiForm(kpi)}
                          className="p-1.5 text-text-secondary hover:text-accent rounded hover:bg-bg-primary cursor-pointer"
                          title="Edit KPI"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteKpi(kpi.id)}
                          className="p-1.5 text-text-secondary hover:text-rose-500 rounded hover:bg-rose-500/10 cursor-pointer"
                          title="Delete KPI"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Planning Assumptions Registry */}
      <div className="bg-bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-text-primary">Financial & Operational Assumptions Register</h3>
            <p className="text-xs text-text-secondary">
              Transparent disclosure of modeling assumptions separating customer data from estimates
            </p>
          </div>
          <button
            type="button"
            onClick={() => resetAssumpForm()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent/50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Assumption
          </button>
        </div>

        {assumpEditorOpen && (
          <form onSubmit={handleSaveAssump} className="p-6 bg-bg-primary/60 border-b border-border space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-text-primary mb-1">Assumption Title *</label>
                <input
                  type="text"
                  value={assumpName}
                  onChange={(e) => setAssumpName(e.target.value)}
                  placeholder="e.g., Downstream schedule compression factor"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Category</label>
                <select
                  value={assumpCat}
                  onChange={(e) => setAssumpCat(e.target.value as VEAssumptionCategory)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  {VE_ASSUMPTION_CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Numeric Value (optional)</label>
                <input
                  type="number"
                  step="any"
                  value={assumpValueNum}
                  onChange={(e) => setAssumpValueNum(e.target.value)}
                  placeholder="e.g., 70"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Unit</label>
                <input
                  type="text"
                  value={assumpUnit}
                  onChange={(e) => setAssumpUnit(e.target.value)}
                  placeholder="%, USD, days"
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Confidence</label>
                <select
                  value={assumpConfidence}
                  onChange={(e) => setAssumpConfidence(e.target.value as VEConfidenceLevel)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                  <option value="unvalidated">Unvalidated</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Sensitivity Importance</label>
                <select
                  value={assumpImportance}
                  onChange={(e) => setAssumpImportance(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Description</label>
                <textarea
                  rows={2}
                  value={assumpDesc}
                  onChange={(e) => setAssumpDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1">Supporting Rationale</label>
                <textarea
                  rows={2}
                  value={assumpRationale}
                  onChange={(e) => setAssumpRationale(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssumpEditorOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAssump}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {savingAssump && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingAssumpId ? 'Save Assumption' : 'Create Assumption'}
              </button>
            </div>
          </form>
        )}

        {assumptions.length === 0 ? (
          <div className="p-8 text-center text-sm text-text-secondary">
            No formal assumptions recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {assumptions.map((a) => (
              <div key={a.id} className="p-4 px-6 flex items-start justify-between gap-4 hover:bg-bg-primary/40 transition-colors">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold uppercase tracking-wide text-accent">
                      {a.assumption_category}
                    </span>
                    <span className="text-text-secondary/50">·</span>
                    <span className="text-sm font-semibold text-text-primary">{a.assumption_name}</span>
                    {a.assumption_value?.numeric_value != null && (
                      <span className="font-mono text-xs px-1.5 py-0.5 bg-bg-primary border border-border rounded text-text-primary">
                        {String(a.assumption_value.numeric_value)} {a.unit || ''}
                      </span>
                    )}
                  </div>
                  {a.assumption_description && (
                    <p className="text-xs text-text-secondary">{a.assumption_description}</p>
                  )}
                  {a.rationale && (
                    <p className="text-xs text-text-secondary">
                      <strong className="text-text-primary">Rationale:</strong> {a.rationale}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs text-text-secondary capitalize">{a.confidence_level} conf.</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachTarget({ objectType: 'assumption', id: a.id, label: a.assumption_name })
                    }
                    className="p-1.5 text-text-secondary hover:text-accent rounded hover:bg-bg-primary cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => resetAssumpForm(a)}
                    className="p-1.5 text-text-secondary hover:text-accent rounded hover:bg-bg-primary cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAssump(a.id)}
                    className="p-1.5 text-text-secondary hover:text-rose-500 rounded hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Next Action Bar */}
      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <AlertCircle className="w-4 h-4 text-text-secondary" />
          Baselines anchor Step 10 Benefit Streams & Step 14 Target-vs-Actual Tracking.
        </div>
        <button
          type="button"
          onClick={() => onNavigateSection('step_10')}
          className="px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
        >
          Proceed to Step 10 · Economic Benefits →
        </button>
      </div>

      {attachTarget && (
        <VEEvidenceAttachModal
          isOpen={Boolean(attachTarget)}
          projectId={project.id}
          organizationId={organizationId}
          targetType={attachTarget.objectType}
          targetId={attachTarget.id}
          targetLabel={attachTarget.label}
          onAttached={() => {
            onRefreshProject().catch(() => {});
            onNotice(`Linked evidence to "${attachTarget.label}".`);
          }}
          onClose={() => setAttachTarget(null)}
          onError={onError}
        />
      )}
    </div>
  );
};
