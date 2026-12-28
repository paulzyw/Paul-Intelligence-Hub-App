import React, { useMemo, useState } from 'react';
import { trackFeatureEvent } from '../../services/fuimTelemetryService';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  Flag,
  Lightbulb,
  Loader2,
  Plus,
  Sparkles,
  Trash2
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  VE_KPI_DIRECTIONALITY_OPTIONS,
  VE_REALIZATION_GENERAL_KPI_FILTER,
  VE_REALIZATION_PHASES,
  buildRealizationVarianceChartData,
  computeRealizationVariance,
  isRealizationVarianceFavorable,
  resolveKpiAutoFillTarget,
  valueEngineeringService
} from '../services/valueEngineeringService';
import type {
  VEProjectDetailPayload,
  VERealizationActivityStatus,
  VEWorkspaceSection
} from '../types';

export interface VEValueRealizationViewProps {
  detail: VEProjectDetailPayload;
  organizationId: string | null;
  onRefreshProject: () => Promise<void>;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

interface VERealizationInsightsPayload {
  realization_summary?: string;
  variance_assessment?: string;
  recommended_activities?: Array<{
    phase: string;
    activity_name: string;
    activity_description: string;
    suggested_owner_role: string;
    milestone: boolean;
    measurement_frequency: 'weekly' | 'monthly' | 'quarterly';
    risks: string[];
  }>;
  telemetry_alerts?: string[];
  optimization_recommendations?: string[];
}

export const VEValueRealizationView: React.FC<VEValueRealizationViewProps> = ({
  detail,
  organizationId,
  onRefreshProject,
  onNotice,
  onError
}) => {
  const { project, workflow_steps } = detail;
  const plans = detail.realization_plans || [];
  const activePlan = detail.latest_realization_plan || plans[0] || null;
  const activities = detail.realization_activities || [];
  const measurements = detail.realization_measurements || [];
  const kpis = detail.baselines_kpis || [];
  const valueDrivers = detail.value_drivers || [];
  const businessCases = detail.business_cases || [];
  const step14 = workflow_steps.find((s) => s.step_number === 14);

  const persistedAiInsights = useMemo(() => {
    const match = (detail.latest_ai_financial_runs || []).find(
      (r) => r.reasoning_component_id === 'VE-AI-12' && r.output_status === 'completed'
    );
    return (match?.output_payload as VERealizationInsightsPayload | null) || null;
  }, [detail.latest_ai_financial_runs]);

  const [creatingPlan, setCreatingPlan] = useState(false);
  const [actEditorOpen, setActEditorOpen] = useState(false);
  const [actName, setActName] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [actPhaseSummary, setActPhaseSummary] = useState(VE_REALIZATION_PHASES[0].title);
  const [actOwner, setActOwner] = useState('');
  const [actDueDate, setActDueDate] = useState('');
  const [actStatus, setActStatus] = useState<VERealizationActivityStatus>('planned');
  const [actMilestone, setActMilestone] = useState(true);
  const [actDriverId, setActDriverId] = useState('');
  const [savingAct, setSavingAct] = useState(false);

  const [measEditorActivityId, setMeasEditorActivityId] = useState<string | null>(null);
  const [measPeriod, setMeasPeriod] = useState('Month 1');
  const [measKpiId, setMeasKpiId] = useState('');
  const [measTarget, setMeasTarget] = useState('');
  const [measActual, setMeasActual] = useState('');
  const [measNotes, setMeasNotes] = useState('');
  const [targetAutoFilled, setTargetAutoFilled] = useState(false);
  const [savingMeas, setSavingMeas] = useState(false);
  const [updatingStep, setUpdatingStep] = useState(false);
  const [chartKpiFilter, setChartKpiFilter] = useState<string>('all');

  const [generatingAi12, setGeneratingAi12] = useState(false);
  const [liveInsights, setLiveInsights] = useState<VERealizationInsightsPayload | null>(null);
  const [adoptingIdx, setAdoptingIdx] = useState<number | null>(null);

  const activeInsights = liveInsights || persistedAiInsights;

  const kpiById = useMemo(() => new Map(kpis.map((k) => [k.id, k])), [kpis]);
  const directionLabelByValue = useMemo(
    () => new Map(VE_KPI_DIRECTIONALITY_OPTIONS.map((opt) => [opt.value, opt.label])),
    []
  );

  const hasGeneralMeasurements = useMemo(
    () => measurements.some((m) => (m.target_value != null || m.actual_value != null) && !m.kpi_baseline_id),
    [measurements]
  );

  const hasAnyChartMeasurements = useMemo(
    () => measurements.some((m) => m.target_value != null || m.actual_value != null),
    [measurements]
  );

  const effectiveChartKpiFilter = useMemo(() => {
    if (chartKpiFilter === 'all') return 'all';
    if (chartKpiFilter === VE_REALIZATION_GENERAL_KPI_FILTER) {
      return hasGeneralMeasurements ? VE_REALIZATION_GENERAL_KPI_FILTER : 'all';
    }
    return kpiById.has(chartKpiFilter) ? chartKpiFilter : 'all';
  }, [chartKpiFilter, hasGeneralMeasurements, kpiById]);

  const selectedChartKpi = useMemo(
    () =>
      effectiveChartKpiFilter !== 'all' &&
      effectiveChartKpiFilter !== VE_REALIZATION_GENERAL_KPI_FILTER
        ? kpiById.get(effectiveChartKpiFilter) || null
        : null,
    [effectiveChartKpiFilter, kpiById]
  );

  const selectedMeasKpi = useMemo(
    () => (measKpiId ? kpiById.get(measKpiId) || null : null),
    [measKpiId, kpiById]
  );

  const varianceChartData = useMemo(
    () => buildRealizationVarianceChartData(measurements, kpis, effectiveChartKpiFilter),
    [measurements, kpis, effectiveChartKpiFilter]
  );

  const openMeasurementEditor = (activityId: string) => {
    setMeasEditorActivityId(activityId);
    setMeasKpiId('');
    setMeasTarget('');
    setMeasActual('');
    setMeasNotes('');
    setTargetAutoFilled(false);
  };

  const handleSelectMeasurementKpi = (nextKpiId: string) => {
    setMeasKpiId(nextKpiId);
    const nextKpi = nextKpiId ? kpiById.get(nextKpiId) : undefined;
    const autoTarget = resolveKpiAutoFillTarget(nextKpi);
    if (autoTarget !== '') {
      setMeasTarget(autoTarget);
      setTargetAutoFilled(true);
    } else if (targetAutoFilled) {
      setMeasTarget('');
      setTargetAutoFilled(false);
    }
  };

  const handleInitPlan = async (): Promise<string | null> => {
    try {
      setCreatingPlan(true);
      const created = await valueEngineeringService.upsertRealizationPlan(
        {
          ve_project_id: project.id,
          business_case_id: businessCases[0]?.id || null,
          plan_name: `${project.project_name} Value Realization Plan`,
          plan_status: 'active'
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice('Value Realization Plan created.');
      return created.id;
    } catch (err: any) {
      onError(err?.message || 'Failed to create Value Realization Plan.');
      return null;
    } finally {
      setCreatingPlan(false);
    }
  };

  const handleGenerateAiInsights = async () => {
    try {
      setGeneratingAi12(true);
      const res = await valueEngineeringService.generateValueRealizationInsights(project.id, {
        organizationId
      });
      setLiveInsights(res.insights || null);
      await onRefreshProject();
      onNotice('VE-AI-12 Value Realization Insights & 5-Phase Roadmap generated.');
    } catch (err: any) {
      onError(err?.message || 'Failed to generate VE-AI-12 insights.');
    } finally {
      setGeneratingAi12(false);
    }
  };

  const handleAdoptSuggestedActivity = async (
    item: NonNullable<VERealizationInsightsPayload['recommended_activities']>[number],
    idx: number
  ) => {
    try {
      setAdoptingIdx(idx);
      let planId = activePlan?.id || null;
      if (!planId) {
        planId = await handleInitPlan();
      }
      if (!planId) return;

      await valueEngineeringService.upsertRealizationActivity(
        {
          ve_project_id: project.id,
          realization_plan_id: planId,
          activity_name: item.activity_name,
          activity_description: item.activity_description || '',
          process_change_summary: item.phase || VE_REALIZATION_PHASES[0].title,
          owner_name: item.suggested_owner_role || 'Customer Value Lead',
          milestone: Boolean(item.milestone),
          activity_status: 'planned',
          measurement_frequency: item.measurement_frequency || 'monthly',
          risks: item.risks || []
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(`Adopted milestone '${item.activity_name}' into plan.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to adopt suggested activity.');
    } finally {
      setAdoptingIdx(null);
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan?.id || !actName.trim()) {
      onError('Realization plan and activity name are required.');
      return;
    }
    try {
      setSavingAct(true);
      await valueEngineeringService.upsertRealizationActivity(
        {
          ve_project_id: project.id,
          realization_plan_id: activePlan.id,
          activity_name: actName.trim(),
          activity_description: actDesc.trim(),
          process_change_summary: actPhaseSummary,
          related_value_driver_id: actDriverId || null,
          owner_name: actOwner.trim(),
          due_date: actDueDate || null,
          milestone: actMilestone,
          activity_status: actStatus
        },
        { organizationId }
      );
      setActEditorOpen(false);
      setActName('');
      setActDesc('');
      await onRefreshProject();
      onNotice('Realization milestone / activity added.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save activity.');
    } finally {
      setSavingAct(false);
    }
  };

  const handleDeleteActivity = async (id: string) => {
    try {
      await valueEngineeringService.deleteRealizationActivity(project.id, id, { organizationId });
      await onRefreshProject();
      onNotice('Activity removed.');
    } catch (err: any) {
      onError(err?.message || 'Failed to delete activity.');
    }
  };

  const handleSaveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!measEditorActivityId || !measPeriod.trim()) {
      onError('Measurement period is required.');
      return;
    }
    try {
      setSavingMeas(true);
      await valueEngineeringService.recordRealizationMeasurement(
        {
          ve_project_id: project.id,
          realization_activity_id: measEditorActivityId,
          kpi_baseline_id: measKpiId || null,
          measurement_period: measPeriod.trim(),
          target_value: measTarget.trim() !== '' ? Number(measTarget) : null,
          actual_value: measActual.trim() !== '' ? Number(measActual) : null,
          measurement_notes: measNotes.trim()
        },
        { organizationId }
      );
      setMeasEditorActivityId(null);
      setMeasKpiId('');
      setMeasTarget('');
      setMeasActual('');
      setMeasNotes('');
      setTargetAutoFilled(false);
      await onRefreshProject();
      onNotice('Actual vs Target measurement recorded.');
    } catch (err: any) {
      onError(err?.message || 'Failed to record measurement.');
    } finally {
      setSavingMeas(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Date', 'Period', 'Target Value', 'Actual Value', 'Variance', 'Notes'];
    const rows = measurements.map((m) => {
      const variance = computeRealizationVariance(m.target_value, m.actual_value) ?? '';
      return [
        m.measurement_date,
        `"${m.measurement_period}"`,
        m.target_value ?? '',
        m.actual_value ?? '',
        variance,
        `"${(m.measurement_notes || '').replace(/"/g, '""')}"`
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.project_name.replace(/\s+/g, '_')}_Value_Realization.csv`;
    a.click();
    URL.revokeObjectURL(url);
    trackFeatureEvent({
      featureId: 'T-VE-000',
      eventType: 'EXPORT',
      actionName: 've_value_realization_csv_export',
      resourceId: project.id,
      metadata: { row_count: measurements.length }
    });
  };

  const handleToggleStep14 = async () => {
    try {
      setUpdatingStep(true);
      const nextStatus = step14?.workflow_status === 'completed' ? 'in_progress' : 'completed';
      await valueEngineeringService.updateWorkflowStepStatus(
        {
          ve_project_id: project.id,
          step_number: 14,
          workflow_status: nextStatus
        },
        { organizationId }
      );
      await onRefreshProject();
      onNotice(nextStatus === 'completed' ? 'Step 14 marked completed.' : 'Step 14 reopened.');
    } catch (err: any) {
      onError(err?.message || 'Failed to update step status.');
    } finally {
      setUpdatingStep(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-bg-surface border border-border rounded-2xl p-6 flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
            <Activity className="w-4 h-4" />
            Step 14 · Value Realization Plan, Telemetry & AI Insights
          </div>
          <h2 className="text-xl font-bold text-text-primary">
            5-Phase Value Realization Roadmap & Telemetry Tracking
          </h2>
          <p className="text-sm text-text-secondary">
            Operationalize approved Business Case commitments across Baseline, Deploy, Adopt,
            Realize, and Optimize phases with ongoing Target vs. Actual KPI auditing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activePlan ? (
            <button
              type="button"
              onClick={() => handleInitPlan()}
              disabled={creatingPlan}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              {creatingPlan ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Create Realization Plan
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActEditorOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Milestone / Activity
            </button>
          )}

          <button
            type="button"
            onClick={handleGenerateAiInsights}
            disabled={generatingAi12}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg-primary border border-border text-text-primary text-xs font-semibold hover:border-accent/60 disabled:opacity-50 cursor-pointer"
          >
            {generatingAi12 ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300" />}
            VE-AI-12 Realization Insights
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent/40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export KPI CSV
          </button>

          <button
            type="button"
            onClick={handleToggleStep14}
            disabled={updatingStep || !activePlan}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              step14?.workflow_status === 'completed'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-bg-primary text-text-primary border-border hover:border-accent/40 disabled:opacity-40'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {step14?.workflow_status === 'completed' ? 'Completed' : 'Mark Step 14 Complete'}
          </button>
        </div>
      </div>

      {/* 5 Standard Realization Phases Architecture */}
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        {VE_REALIZATION_PHASES.map((phase) => {
          const count = activities.filter((a) =>
            (a.process_change_summary || '').includes(phase.title)
          ).length;
          return (
            <div key={phase.id} className="bg-bg-surface border border-border rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary">{phase.title}</span>
                <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-bg-primary border border-border text-text-primary">
                  {count}
                </span>
              </div>
              <p className="text-[11px] text-text-secondary leading-snug">{phase.focus}</p>
            </div>
          );
        })}
      </div>

      {/* VE-AI-12 Value Realization Insights & Adoptable 5-Phase Recommendations */}
      {activeInsights && (
        <div className="bg-bg-surface border border-accent/30 rounded-2xl p-6 space-y-5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
              <Sparkles className="w-4 h-4" />
              VE-AI-12 · 5-Phase Realization Planner & Telemetry Variance Intelligence
            </div>
            <span className="text-[11px] text-text-secondary">Human confirmation required before committing milestones</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {activeInsights.realization_summary && (
              <div className="bg-bg-primary border border-border rounded-xl p-3.5 space-y-1">
                <div className="font-bold text-text-primary">Executive Realization Summary</div>
                <p className="text-text-secondary leading-relaxed">{activeInsights.realization_summary}</p>
              </div>
            )}
            {activeInsights.variance_assessment && (
              <div className="bg-bg-primary border border-border rounded-xl p-3.5 space-y-1">
                <div className="font-bold text-text-primary">Target vs. Actual Variance Diagnosis</div>
                <p className="text-text-secondary leading-relaxed">{activeInsights.variance_assessment}</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {(activeInsights.telemetry_alerts || []).length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" /> Telemetry Alerts
                </div>
                <ul className="list-disc list-inside text-amber-900 dark:text-amber-100/90 space-y-1">
                  {activeInsights.telemetry_alerts?.map((alert, i) => (
                    <li key={i}>{alert}</li>
                  ))}
                </ul>
              </div>
            )}

            {(activeInsights.optimization_recommendations || []).length > 0 && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                  <Lightbulb className="w-3.5 h-3.5" /> Optimization Recommendations
                </div>
                <ul className="list-disc list-inside text-emerald-900 dark:text-emerald-100/90 space-y-1">
                  {activeInsights.optimization_recommendations?.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {(activeInsights.recommended_activities || []).length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-text-primary">
                Suggested 5-Phase Milestones ({activeInsights.recommended_activities?.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeInsights.recommended_activities?.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-bg-primary border border-border rounded-xl p-3.5 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-accent/15 text-accent font-semibold text-[11px]">
                          {item.phase}
                        </span>
                        <span className="text-[11px] text-text-secondary">
                          {item.suggested_owner_role} · {item.measurement_frequency}
                        </span>
                      </div>
                      <div className="font-bold text-text-primary">{item.activity_name}</div>
                      <p className="text-text-secondary text-[11px] leading-snug">{item.activity_description}</p>
                    </div>
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => handleAdoptSuggestedActivity(item, idx)}
                        disabled={adoptingIdx === idx}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        {adoptingIdx === idx ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                        Adopt into Plan
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recharts Target vs. Actual Realization Variance Chart */}
      {hasAnyChartMeasurements && (
        <div className="bg-bg-surface border border-border rounded-2xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Target vs. Actual Realization Variance Telemetry</h3>
              <p className="text-xs text-text-secondary">
                {selectedChartKpi
                  ? `${selectedChartKpi.kpi_name}${selectedChartKpi.unit ? ` · Unit: ${selectedChartKpi.unit}` : ''} · ${
                      directionLabelByValue.get(selectedChartKpi.directionality) || 'Increase is Better'
                    }${selectedChartKpi.target_value != null ? ` · Target: ${selectedChartKpi.target_value}` : ''}`
                  : effectiveChartKpiFilter === VE_REALIZATION_GENERAL_KPI_FILTER
                  ? 'Showing unlinked general realization measurements'
                  : 'Tracks periodic realized KPI / financial performance against committed targets'}
              </p>
            </div>
            {(kpis.length > 0 || hasGeneralMeasurements) && (
              <div className="flex items-center gap-2 print:hidden">
                <label htmlFor="ve-realization-chart-kpi-filter" className="text-xs font-medium text-text-secondary">
                  KPI Filter
                </label>
                <select
                  id="ve-realization-chart-kpi-filter"
                  aria-label="Filter chart by KPI"
                  value={effectiveChartKpiFilter}
                  onChange={(e) => setChartKpiFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="all">All KPIs &amp; Metrics</option>
                  {kpis.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.kpi_name}
                      {k.unit ? ` (${k.unit})` : ''}
                    </option>
                  ))}
                  {hasGeneralMeasurements && (
                    <option value={VE_REALIZATION_GENERAL_KPI_FILTER}>General / Unlinked</option>
                  )}
                </select>
              </div>
            )}
          </div>
          {varianceChartData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-text-secondary border border-dashed border-border rounded-xl">
              No telemetry readings recorded for the selected KPI yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={varianceChartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} stroke="var(--border-color)" />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} stroke="var(--border-color)" />
                  <Tooltip
                    labelFormatter={(label, payload) => {
                      const pt = payload?.[0]?.payload as { kpiName?: string; unit?: string | null } | undefined;
                      if (!pt?.kpiName) return String(label);
                      return `${label} · ${pt.kpiName}${pt.unit ? ` (${pt.unit})` : ''}`;
                    }}
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: '8px',
                      fontSize: '12px'
                    }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, color: 'var(--text-secondary)' }} />
                  <Bar dataKey="Target" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Actual" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Line type="monotone" dataKey="Variance" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* Activity Creator */}
      {actEditorOpen && (
        <form
          onSubmit={handleCreateActivity}
          className="bg-bg-surface border border-border rounded-2xl p-6 space-y-4 print:hidden"
        >
          <div className="text-sm font-semibold text-text-primary">New Realization Activity / Milestone</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-text-primary mb-1">Activity / Milestone Name *</label>
              <input
                type="text"
                value={actName}
                onChange={(e) => setActName(e.target.value)}
                placeholder="e.g., Deploy centralized executive dashboard & verify baseline cadence"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Realization Phase</label>
              <select
                value={actPhaseSummary}
                onChange={(e) => setActPhaseSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              >
                {VE_REALIZATION_PHASES.map((p) => (
                  <option key={p.id} value={p.title}>{p.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Owner Name</label>
              <input
                type="text"
                value={actOwner}
                onChange={(e) => setActOwner(e.target.value)}
                placeholder="VP Operations"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Due Date</label>
              <input
                type="date"
                value={actDueDate}
                onChange={(e) => setActDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Linked Value Driver</label>
              <select
                value={actDriverId}
                onChange={(e) => setActDriverId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">-- Optional Driver --</option>
                {valueDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.value_driver_code} · {d.value_driver_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Status</label>
              <select
                value={actStatus}
                onChange={(e) => setActStatus(e.target.value as VERealizationActivityStatus)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="planned">Planned</option>
                <option value="in_progress">In Progress</option>
                <option value="at_risk">At Risk</option>
                <option value="completed">Completed</option>
                <option value="blocked">Blocked</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={actMilestone}
                onChange={(e) => setActMilestone(e.target.checked)}
                className="accent-accent"
              />
              Executive Milestone Gate
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActEditorOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAct}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-black text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                {savingAct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Activity
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Activities Table */}
      <div className="bg-bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-text-primary">
              {activePlan?.plan_name || 'Realization Milestones & Activities'}
            </h3>
            <p className="text-xs text-text-secondary">
              Track operational deployment milestones and record periodic actual vs target KPI telemetry
            </p>
          </div>
          <span className="text-xs font-semibold text-text-secondary tabular-nums">
            {activities.length} activities · {measurements.length} measurements
          </span>
        </div>

        {activities.length === 0 ? (
          <div className="p-10 text-center text-sm text-text-secondary">
            {activePlan
              ? 'No realization activities scheduled yet. Click Add Milestone / Activity or VE-AI-12 Realization Insights above.'
              : 'Initialize the Value Realization Plan or run VE-AI-12 Insights to populate post-sale delivery milestones.'}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {activities.map((act) => {
              const actMeas = measurements.filter((m) => m.realization_activity_id === act.id);
              return (
                <div key={act.id} className="p-5 px-6 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {act.milestone && <Flag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                        <span className="text-xs font-semibold text-accent">
                          {act.process_change_summary || 'Realization'}
                        </span>
                        <span className="text-text-secondary/50">·</span>
                        <span className="text-sm font-bold text-text-primary">{act.activity_name}</span>
                      </div>
                      {act.activity_description && (
                        <p className="text-xs text-text-secondary">{act.activity_description}</p>
                      )}
                      <div className="text-xs text-text-secondary flex items-center gap-4">
                        <span>Owner: {act.owner_name || 'Unassigned'}</span>
                        <span>Due: {act.due_date || 'TBD'}</span>
                        <span className="capitalize font-medium text-text-primary">
                          Status: {act.activity_status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 print:hidden">
                      <button
                        type="button"
                        onClick={() => openMeasurementEditor(act.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs font-semibold hover:border-accent/60 cursor-pointer"
                      >
                        + Log Measurement
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteActivity(act.id)}
                        className="p-1.5 text-text-secondary hover:text-rose-500 rounded hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Measurement Recorder */}
                  {measEditorActivityId === act.id && (
                    <form
                      onSubmit={handleSaveMeasurement}
                      className="bg-bg-primary/60 border border-border rounded-xl p-4 space-y-3"
                    >
                      <div className="text-xs font-semibold text-text-primary">
                        Record Actual vs Target Value ({act.activity_name})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          value={measPeriod}
                          onChange={(e) => setMeasPeriod(e.target.value)}
                          placeholder="Period (e.g., Q1 2027)"
                          className="px-2.5 py-1.5 text-xs border border-border rounded bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
                          required
                        />
                        <select
                          aria-label="Measurement KPI"
                          value={measKpiId}
                          onChange={(e) => handleSelectMeasurementKpi(e.target.value)}
                          className="px-2.5 py-1.5 text-xs border border-border rounded bg-bg-primary text-text-primary focus:outline-none focus:border-accent"
                        >
                          <option value="">-- Optional KPI --</option>
                          {kpis.map((k) => (
                            <option key={k.id} value={k.id}>
                              {k.kpi_name}
                              {k.unit ? ` (${k.unit})` : ''}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="any"
                          value={measTarget}
                          onChange={(e) => {
                            setMeasTarget(e.target.value);
                            setTargetAutoFilled(false);
                          }}
                          placeholder={selectedMeasKpi?.unit ? `Target (${selectedMeasKpi.unit})` : 'Target Value'}
                          className="px-2.5 py-1.5 text-xs border border-border rounded bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
                        />
                        <input
                          type="number"
                          step="any"
                          value={measActual}
                          onChange={(e) => setMeasActual(e.target.value)}
                          placeholder={
                            selectedMeasKpi?.unit ? `Actual (${selectedMeasKpi.unit})` : 'Actual Realized Value'
                          }
                          className="px-2.5 py-1.5 text-xs border border-border rounded bg-bg-primary text-text-primary font-mono focus:outline-none focus:border-accent"
                        />
                      </div>
                      {selectedMeasKpi && (
                        <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-1.5">
                          <span>{selectedMeasKpi.kpi_name}</span>
                          {selectedMeasKpi.unit && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Unit: {selectedMeasKpi.unit}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            {directionLabelByValue.get(selectedMeasKpi.directionality) || 'Increase is Better'}
                          </span>
                          {selectedMeasKpi.target_value != null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {targetAutoFilled
                                  ? 'Baseline target auto-filled (editable)'
                                  : `Baseline target: ${selectedMeasKpi.target_value}`}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3">
                        <input
                          type="text"
                          value={measNotes}
                          onChange={(e) => setMeasNotes(e.target.value)}
                          placeholder="Verification notes or telemetry observations..."
                          className="flex-1 px-2.5 py-1.5 text-xs border border-border rounded bg-bg-primary text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          onClick={() => setMeasEditorActivityId(null)}
                          className="text-xs text-text-secondary hover:text-text-primary cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingMeas}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                        >
                          {savingMeas ? 'Saving...' : 'Save Reading'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Recorded Measurements */}
                  {actMeas.length > 0 && (
                    <div className="bg-bg-primary/50 border border-border rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-border text-text-secondary">
                            <th className="py-1.5 px-3">Period</th>
                            <th className="py-1.5 px-3">KPI</th>
                            <th className="py-1.5 px-3 text-right">Target</th>
                            <th className="py-1.5 px-3 text-right">Actual</th>
                            <th className="py-1.5 px-3 text-right">Variance</th>
                            <th className="py-1.5 px-3">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {actMeas.map((m) => {
                            const kpi = m.kpi_baseline_id ? kpiById.get(m.kpi_baseline_id) : undefined;
                            const variance = computeRealizationVariance(m.target_value, m.actual_value);
                            const favorable = isRealizationVarianceFavorable(variance, kpi?.directionality);
                            const varianceColorClass =
                              variance == null
                                ? 'text-text-secondary'
                                : favorable === true
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : favorable === false
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-text-primary';
                            return (
                              <tr key={m.id}>
                                <td className="py-1.5 px-3 font-medium text-text-primary">{m.measurement_period}</td>
                                <td className="py-1.5 px-3 text-text-secondary">
                                  <span>{kpi?.kpi_name || 'General'}</span>
                                  {kpi?.directionality === 'decrease_is_better' && (
                                    <span className="ml-1.5 text-[10px] text-text-secondary/80">
                                      · Lower is better
                                    </span>
                                  )}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono text-text-primary">{m.target_value ?? '—'}</td>
                                <td className="py-1.5 px-3 text-right font-mono font-semibold text-accent">
                                  {m.actual_value ?? '—'}
                                </td>
                                <td
                                  className={`py-1.5 px-3 text-right font-mono font-semibold ${varianceColorClass}`}
                                >
                                  {variance != null ? `${variance >= 0 ? '+' : ''}${variance}` : '—'}
                                </td>
                                <td className="py-1.5 px-3 text-text-secondary">{m.measurement_notes}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
