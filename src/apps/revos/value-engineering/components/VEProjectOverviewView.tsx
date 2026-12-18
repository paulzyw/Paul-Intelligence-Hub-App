import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Calculator,
  CheckCircle2,
  Compass,
  FileText,
  FlaskConical,
  Gauge,
  GitBranch,
  GitMerge,
  Layers,
  Link2,
  MessageSquare,
  Sparkles,
  TrendingUp
} from 'lucide-react';
import type {
  VEProjectDetailPayload,
  VEWorkshopType,
  VEWorkspaceSection
} from '../types';
import {
  computeRecommendedNextAction,
  formatVEDateTime,
  formatVEPhaseLabel
} from '../services/valueEngineeringService';
import {
  VEStatusTag,
  getClassificationStatusMeta,
  getProjectHealthMeta,
  getWorkflowStatusMeta
} from './VEStatusLabel';

export interface VEProjectOverviewViewProps {
  detail: VEProjectDetailPayload;
  onNavigateSection: (section: VEWorkspaceSection) => void;
  onOpenWorkshop?: (workshopType: VEWorkshopType) => void;
}

export const VEProjectOverviewView: React.FC<VEProjectOverviewViewProps> = ({
  detail,
  onNavigateSection,
  onOpenWorkshop
}) => {
  const {
    project,
    latest_snapshot,
    solution_profile,
    workflow_steps,
    workshops,
    open_impact_flags,
    latest_ai_context_runs,
    resolved_classification,
    counts
  } = detail;

  const completedSteps = workflow_steps.filter((s) => s.workflow_status === 'completed').length;
  const completedWorkshops = workshops.filter((w) => w.status === 'completed').length;
  const clsMeta = getClassificationStatusMeta(project.classification_status);
  const healthMeta = getProjectHealthMeta(project.project_health);
  const nextAction = computeRecommendedNextAction(detail);

  const oppCtx = project.opportunity_context as Record<string, unknown> | undefined;
  const oppName = typeof oppCtx?.opportunity_name === 'string' ? oppCtx.opportunity_name : null;
  const latestAiRun = latest_ai_context_runs[0] || null;

  const problemsCount = (detail.business_problems || []).length;
  const rootCausesCount = (detail.root_causes || []).length;
  const assessedDimensionsCount = (detail.dimension_assessments || []).filter(
    (d) => d.assessment_status !== 'not_assessed' && d.assessment_status !== 'excluded'
  ).length;
  const impactsCount = (detail.business_impacts || []).length;
  const valueDriversCount = (detail.value_drivers || []).length;
  const mappingsCount = (detail.solution_mappings || []).length;
  const hypothesesList = detail.value_hypotheses || [];
  const acceptedHypothesesCount = hypothesesList.filter(
    (h) => h.review_status === 'accepted' || h.validation_status === 'confirmed'
  ).length;
  const kpisCount = (detail.baselines_kpis || []).length;
  const assumptionsCount = (detail.assumptions || []).length;
  const activeBenefitsCount = (detail.benefit_streams || []).filter((b) => b.is_active).length;
  const activeCostsCount = (detail.cost_streams || []).filter((c) => c.is_active).length;
  const latestCalcRun = detail.latest_calculation_run || null;
  const calcMetrics = latestCalcRun?.metric_results || null;
  const reportingCurrency = detail.financial_model?.reporting_currency || 'USD';
  const realizationPlansCount = (detail.realization_plans || []).length;
  const realizationActivitiesCount = (detail.realization_activities || []).length;
  const fmtCurrencyCompact = (val: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: reportingCurrency,
      notation: Math.abs(val) >= 1_000_000 ? 'compact' : 'standard',
      maximumFractionDigits: Math.abs(val) >= 1_000_000 ? 2 : 0
    }).format(val || 0);

  return (
    <div className="space-y-6">
      {/* Project Header Banner */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap text-xs text-text-secondary">
              <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                <Briefcase className="h-3.5 w-3.5 text-accent shrink-0" />
                {project.customer_organization_name}
              </span>
              {oppName && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-accent font-medium">
                    <Link2 className="h-3.5 w-3.5 shrink-0" />
                    {oppName}
                  </span>
                </>
              )}
              <span>·</span>
              <span className="tabular-nums">
                Context v{latest_snapshot?.version_number ?? 1}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                Updated {formatVEDateTime(project.updated_at)}
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-text-primary">
              {formatVEPhaseLabel(project.current_phase)}
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary max-w-3xl">
              {project.project_objective?.trim() ||
                project.project_description?.trim() ||
                'Add an engagement objective and finalize 3D project classifications in Step 1 before running customer discovery workshops.'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <VEStatusTag {...clsMeta} />
            <VEStatusTag {...healthMeta} />
          </div>
        </div>

        {/* Impact Alert if open flags exist */}
        {open_impact_flags.length > 0 && (
          <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  {open_impact_flags.length} Upstream Change Impact Flag{open_impact_flags.length > 1 ? 's' : ''}
                </div>
                <div className="opacity-90 mt-0.5">
                  {open_impact_flags[0].change_summary}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('step_1')}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Review in Step 1
            </button>
          </div>
        )}
      </section>

      {/* Key Project Indicators */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
            Workflow Steps
          </div>
          <div className="text-xl font-bold text-text-primary tabular-nums">
            {completedSteps} / {workflow_steps.length || 14}
          </div>
          <p className="text-[11px] text-text-secondary">Steps marked completed</p>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
            Workshops Ready
          </div>
          <div className="text-xl font-bold text-text-primary tabular-nums">
            {completedWorkshops} / {workshops.length || 6}
          </div>
          <p className="text-[11px] text-text-secondary">WS-01 to WS-06 seeded</p>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
            Evidence Records
          </div>
          <div className="text-xl font-bold text-text-primary tabular-nums">
            {counts.evidence}
          </div>
          <p className="text-[11px] text-text-secondary">Verified project evidence</p>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
            Business Cases
          </div>
          <div className="text-xl font-bold text-text-primary tabular-nums">
            {counts.business_cases}
          </div>
          <p className="text-[11px] text-text-secondary">Compiled under org</p>
        </div>
      </section>

      {/* Recommended Next Action + 3D Classification Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-5 rounded-2xl border border-border bg-bg-surface p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Recommended Next Action</span>
            </div>
            <h3 className="text-base font-bold text-text-primary">
              {nextAction.title}
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              {nextAction.description}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/70">
            <span className="text-[11px] text-text-secondary">
              {latestAiRun
                ? `Last VE-AI-01 run: ${formatVEDateTime(latestAiRun.completed_at || latestAiRun.started_at)}`
                : 'No VE-AI-01 run yet'}
            </span>
            <button
              type="button"
              onClick={() => onNavigateSection(nextAction.targetSection)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{nextAction.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        <section className="xl:col-span-7 rounded-2xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-text-secondary">
              <Layers className="h-3.5 w-3.5 text-accent" />
              <span>3D Contextual Classification Profile</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('step_1')}
              className="text-xs font-semibold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Edit Context &amp; Classification
            </button>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div className="p-3 rounded-xl border border-border/80 bg-bg-primary/40">
              <dt className="text-[11px] text-text-secondary">Customer Business Segment</dt>
              <dd className="font-semibold text-text-primary mt-0.5">
                {resolved_classification.customer_business_segment.segment
                  ? `${resolved_classification.customer_business_segment.sector?.name} / ${resolved_classification.customer_business_segment.segment.name}`
                  : 'Not Yet Determined'}
              </dd>
            </div>

            <div className="p-3 rounded-xl border border-border/80 bg-bg-primary/40">
              <dt className="text-[11px] text-text-secondary">Primary Solution Category</dt>
              <dd className="font-semibold text-text-primary mt-0.5">
                {resolved_classification.solution_category.category
                  ? `${resolved_classification.solution_category.domain?.name} / ${resolved_classification.solution_category.category.name}`
                  : 'Not Yet Determined'}
              </dd>
            </div>

            <div className="p-3 rounded-xl border border-border/80 bg-bg-primary/40">
              <dt className="text-[11px] text-text-secondary">Solution Engagement Motion</dt>
              <dd className="font-semibold text-text-primary mt-0.5">
                {resolved_classification.revenue_motion.solution_engagement_motion?.name ||
                  'Not Yet Determined'}
              </dd>
            </div>

            <div className="p-3 rounded-xl border border-border/80 bg-bg-primary/40">
              <dt className="text-[11px] text-text-secondary">Customer Growth Motion</dt>
              <dd className="font-semibold text-text-primary mt-0.5">
                {resolved_classification.revenue_motion.customer_growth_motion?.name ||
                  'Not Yet Determined'}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-between gap-2 pt-1 text-xs text-text-secondary">
            <button
              type="button"
              onClick={() => onNavigateSection('step_2')}
              className="text-left hover:underline cursor-pointer"
            >
              Proposed Solution:{' '}
              <strong className="text-text-primary">
                {solution_profile?.solution_name || 'Configure in Step 2'}
              </strong>
            </button>
            <span className="inline-flex items-center gap-1 text-[11px]">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              {resolved_classification.ready_for_discovery
                ? 'Discovery Ready'
                : `${resolved_classification.missing_classifications.length} classification gap(s)`}
            </span>
          </div>
        </section>
      </div>

      {/* Analytical Value Architecture (Steps 5–8) */}
      <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
            <GitMerge className="h-4 w-4 text-accent" />
            <span>Analytical Value Architecture (Steps 5–8)</span>
          </div>
          <span className="text-[11px] text-text-secondary font-mono">
            Evidence-Traceable Causal Chain
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
          <button
            type="button"
            onClick={() => onNavigateSection('step_5')}
            className="text-left p-4 hover:bg-bg-primary/50 transition-colors space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Step 5 · Causes
              </span>
              <GitBranch className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="text-lg font-bold text-text-primary tabular-nums">
              {problemsCount} <span className="text-xs font-normal text-text-secondary">problems</span> · {rootCausesCount} <span className="text-xs font-normal text-text-secondary">causes</span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <span>Analyze Root Causes</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('step_6')}
            className="text-left p-4 hover:bg-bg-primary/50 transition-colors space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Step 6 · Dimensions
              </span>
              <Compass className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="text-lg font-bold text-text-primary tabular-nums">
              {assessedDimensionsCount}/8 <span className="text-xs font-normal text-text-secondary">dims</span> · {impactsCount} <span className="text-xs font-normal text-text-secondary">impacts</span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <span>Assess VE Dimensions</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('step_7')}
            className="text-left p-4 hover:bg-bg-primary/50 transition-colors space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Step 7 · Driver Tree
              </span>
              <GitMerge className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="text-lg font-bold text-text-primary tabular-nums">
              {valueDriversCount} <span className="text-xs font-normal text-text-secondary">drivers</span> · {mappingsCount} <span className="text-xs font-normal text-text-secondary">mappings</span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <span>Build Driver Tree</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('step_8')}
            className="text-left p-4 hover:bg-bg-primary/50 transition-colors space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Step 8 · Hypotheses
              </span>
              <FlaskConical className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="text-lg font-bold text-text-primary tabular-nums">
              {hypothesesList.length} <span className="text-xs font-normal text-text-secondary">total</span> · {acceptedHypothesesCount} <span className="text-xs font-normal text-text-secondary">accepted</span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <span>Review Hypotheses</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>
        </div>
      </section>

      {/* Financial Model, Business Case & Value Realization (Steps 9–14) */}
      <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
            <Calculator className="h-4 w-4 text-accent" />
            <span>Financial Case &amp; Realization (Steps 9–14)</span>
          </div>
          <span className="text-[11px] text-text-secondary font-mono">
            {latestCalcRun ? `Calc Run #${latestCalcRun.run_number} (${reportingCurrency})` : 'Deterministic Calculation Pending'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
          <button
            type="button"
            onClick={() => onNavigateSection('step_9')}
            className="text-left p-4 hover:bg-bg-primary/50 transition-colors space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Step 9 · Baselines
              </span>
              <Gauge className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="text-lg font-bold text-text-primary tabular-nums">
              {kpisCount} <span className="text-xs font-normal text-text-secondary">KPIs</span> · {assumptionsCount} <span className="text-xs font-normal text-text-secondary">assump.</span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <span>Define Baselines &amp; KPIs</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection(activeBenefitsCount === 0 ? 'step_10' : 'step_11')}
            className="text-left p-4 hover:bg-bg-primary/50 transition-colors space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Steps 10–11 · Streams
              </span>
              <TrendingUp className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="text-lg font-bold text-text-primary tabular-nums">
              {activeBenefitsCount} <span className="text-xs font-normal text-text-secondary">benefits</span> · {activeCostsCount} <span className="text-xs font-normal text-text-secondary">costs</span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <span>Model Benefits &amp; TCO</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('step_12')}
            className="text-left p-4 hover:bg-bg-primary/50 transition-colors space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Step 12 · Outcomes
              </span>
              <Calculator className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="text-lg font-bold text-text-primary tabular-nums">
              {calcMetrics ? (
                <>
                  {calcMetrics.roi_percentage.toFixed(0)}% <span className="text-xs font-normal text-text-secondary">ROI</span> · {fmtCurrencyCompact(calcMetrics.npv)} <span className="text-xs font-normal text-text-secondary">NPV</span>
                </>
              ) : (
                <span className="text-sm font-semibold text-text-secondary">Not calculated yet</span>
              )}
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <span>{calcMetrics ? `Payback ${calcMetrics.payback_period_months ?? 'N/A'} mo` : 'Run Financial Model'}</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection(counts.business_cases === 0 ? 'step_13' : 'step_14')}
            className="text-left p-4 hover:bg-bg-primary/50 transition-colors space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                Steps 13–14 · Case &amp; Plan
              </span>
              <Activity className="h-3.5 w-3.5 text-accent" />
            </div>
            <div className="text-lg font-bold text-text-primary tabular-nums">
              {counts.business_cases} <span className="text-xs font-normal text-text-secondary">cases</span> · {realizationPlansCount > 0 ? `${realizationActivitiesCount} milestones` : 'no plan'}
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              <span>{counts.business_cases === 0 ? 'Synthesize Business Case' : 'Track Value Realization'}</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </button>
        </div>
      </section>

      {/* Discovery Workshops Readiness Table */}
      <section className="rounded-2xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
            <MessageSquare className="h-4 w-4 text-accent" />
            <span>Discovery Workshops (WS-01 to WS-06)</span>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <button
              type="button"
              onClick={() => onNavigateSection('evidence')}
              className="font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
            >
              Evidence Repository ({counts.evidence})
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('workshops')}
              className="font-semibold text-accent hover:underline cursor-pointer"
            >
              Open Workshops →
            </button>
          </div>
        </div>

        <div className="divide-y divide-border">
          {workshops.map((ws) => {
            const meta = getWorkflowStatusMeta(ws.status);
            const targetSection =
              ws.workshop_type === 'WS-01'
                ? 'step_3'
                : ws.workshop_type === 'WS-02'
                  ? 'step_4'
                  : 'workshops';
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => {
                  if (onOpenWorkshop) {
                    onOpenWorkshop(ws.workshop_type);
                  } else {
                    onNavigateSection(targetSection);
                  }
                }}
                className="w-full text-left px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-bg-primary/50 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-text-primary">
                    <span className="font-mono text-accent mr-2">{ws.workshop_type}</span>
                    {ws.workshop_name}
                  </div>
                  <p className="text-[11px] text-text-secondary mt-0.5">
                    {ws.description}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {typeof ws.questionnaire_completion === 'number' && (
                    <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                      {ws.questionnaire_completion}%
                    </span>
                  )}
                  <VEStatusTag {...meta} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Latest Snapshot Footer */}
      {latest_snapshot && (
        <section className="rounded-2xl border border-border bg-bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-text-secondary">
            <FileText className="h-4 w-4 text-accent shrink-0" />
            <span>
              Active Context Snapshot <strong className="text-text-primary tabular-nums">v{latest_snapshot.version_number}</strong> ·{' '}
              {latest_snapshot.change_summary}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('step_1')}
            className="text-xs font-semibold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect Snapshot History →
          </button>
        </section>
      )}
    </div>
  );
};
