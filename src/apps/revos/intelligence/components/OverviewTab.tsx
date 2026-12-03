import React from 'react';
import { ArrowRight, Play, ShieldAlert } from 'lucide-react';
import type {
  RIAnalysisRun,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIInsightRecord
} from '../types/revenueIntelligence.types';
import { DataMaturityReadinessPanel } from './DataMaturityReadinessPanel';
import { InsightListSection } from './InsightListSection';
import {
  formatCurrencyTotalsList,
  formatDays,
  formatPct,
  getDecisionToneClass,
  getPriorityToneClass
} from './riFormatters';

interface OverviewTabProps {
  kpis: RIDeterministicKPIs | null;
  maturity: RIDataMaturityEvaluation | null;
  activeRun: RIAnalysisRun | null;
  onOpenConfigModal: () => void;
  onSelectInsight: (insight: RIInsightRecord) => void;
  onNavigateRecommendations: () => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  kpis,
  maturity,
  activeRun,
  onOpenConfigModal,
  onSelectInsight,
  onNavigateRecommendations
}) => {
  const exec = activeRun?.executive_summary;

  return (
    <div className="space-y-6">
      {/* KPI Snapshot Strip */}
      {kpis && (
        <section className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-medium text-text-secondary">GTMOS Strategies</div>
            <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
              {kpis.strategic.strategy_count}
            </div>
            <div className="text-[11px] text-text-secondary font-mono tabular-nums">
              {formatPct(kpis.strategic.pillar_coverage_pct)} pillar depth
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-medium text-text-secondary">Lead Funnel</div>
            <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
              {kpis.qualification.total_leads}
            </div>
            <div className="text-[11px] text-text-secondary font-mono tabular-nums">
              {kpis.qualification.mql_handover_count} MQL · {kpis.qualification.sql_stage_count ?? kpis.qualification.sql_qualified_count} SQL · {kpis.qualification.opportunity_column_count ?? kpis.qualification.oq_promoted_count} Opp
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-medium text-text-secondary">Open Pipeline</div>
            <div className="text-base font-bold font-mono tabular-nums text-text-primary truncate" title={formatCurrencyTotalsList(kpis.pipeline.currency_totals, 'open')}>
              {formatCurrencyTotalsList(kpis.pipeline.currency_totals, 'open')}
            </div>
            <div className="text-[11px] text-text-secondary font-mono tabular-nums">
              {kpis.pipeline.active_opportunities} active ({kpis.pipeline.active_derived_count ?? kpis.pipeline.derived_count} Inherited · {kpis.pipeline.active_direct_count ?? kpis.pipeline.direct_created_count} Created)
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-medium text-text-secondary">Risk-Adj Winability</div>
            <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
              {formatPct(kpis.pipeline.avg_risk_adjusted_winability)}
            </div>
            <div className="text-[11px] text-text-secondary font-mono tabular-nums">
              {kpis.pipeline.open_risk_count} open risk(s)
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-medium text-text-secondary">Count Win Rate</div>
            <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
              {formatPct(kpis.outcomes.count_win_rate_pct)}
            </div>
            <div className="text-[11px] text-text-secondary font-mono tabular-nums">
              {kpis.outcomes.closed_won_count}W / {kpis.outcomes.closed_lost_count}L closed
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-bg-surface space-y-1">
            <div className="text-[11px] font-medium text-text-secondary">Closed Cycle Median</div>
            <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
              {formatDays(kpis.outcomes.median_sales_cycle_days_closed)}
            </div>
            <div className="text-[11px] text-text-secondary font-mono tabular-nums">
              {kpis.cross_engine.action_feedback_loop.outcomes_recorded} RI outcomes
            </div>
          </div>
        </section>
      )}

      {/* Executive Summary Banner */}
      {activeRun && exec ? (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-border pb-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-mono text-text-secondary flex-wrap">
                <span className="font-semibold text-text-primary">Executive Intelligence Brief</span>
                <span>·</span>
                <span>{activeRun.analysis_title}</span>
                <span>·</span>
                <span>{activeRun.time_period}</span>
                {activeRun.validation_report.validation_status === 'passed_with_warnings' && (
                  <>
                    <span>·</span>
                    <span className="text-amber-600 dark:text-amber-400">
                      Validated with {activeRun.validation_report.stripped_invalid_evidence_ids.length} citation warning(s)
                    </span>
                  </>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-text-primary leading-snug">
                {exec.headline}
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed max-w-4xl">
                {exec.summary}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Strongest Signal
              </div>
              <p className="text-xs text-text-primary leading-relaxed">{exec.strongest_signal}</p>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Primary Bottleneck
              </div>
              <p className="text-xs text-text-primary leading-relaxed">{exec.primary_bottleneck}</p>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                Highest-Leverage Focus
              </div>
              <p className="text-xs text-text-primary leading-relaxed">{exec.highest_leverage_focus}</p>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Maturity Caveat
              </div>
              <p className="text-xs text-text-secondary leading-relaxed">{exec.maturity_caveat}</p>
            </div>
          </div>

          {activeRun.execution_status === 'insufficient_data' && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 text-xs text-amber-700 dark:text-amber-300">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Synthesis stopped at the deterministic readiness gate because none of the selected domains contain sufficient records yet.
              </span>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-border bg-bg-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-text-primary">
              Ready to Synthesize Cross-Engine Intelligence
            </h2>
            <p className="text-xs text-text-secondary max-w-2xl leading-relaxed">
              Your workspace KPIs and 7-dimension Data Maturity telemetry are live below. Click Run Analysis to execute Gemini cross-engine reasoning across GTMOS, Lead Qualification, and Pipeline Assessment, then save the insights you want to keep.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenConfigModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            Run Analysis
          </button>
        </section>
      )}

      {/* Connected Revenue Lifecycle Visual (Spec: Derived vs Direct-Created + Feedback Loop) */}
      {kpis && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Connected Revenue System Architecture
              </h3>
              <p className="text-xs text-text-secondary">
                Distinguishing full-lineage Derived pipeline from Direct-Created pipeline opportunities without fabricated qualification history.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-text-secondary">
              Lineage coverage: {formatPct(kpis.cross_engine.traceability_coverage_pct)}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold text-text-secondary">1. GTMOS</div>
              <div className="font-mono font-bold tabular-nums text-text-primary">
                {kpis.strategic.strategy_count} Strategies
              </div>
              <div className="text-[11px] text-text-secondary">
                {formatPct(kpis.strategic.pillar_coverage_pct)} avg completion
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold text-text-secondary">2. MQL</div>
              <div className="font-mono font-bold tabular-nums text-text-primary">
                {kpis.qualification.total_leads} Leads
              </div>
              <div className="text-[11px] text-text-secondary">
                {kpis.qualification.mql_handover_count} MQL Col ({formatPct(kpis.qualification.lead_to_mql_rate_pct)}) · {kpis.qualification.mql_qualified_count} Qual
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold text-text-secondary">3. SQL</div>
              <div className="font-mono font-bold tabular-nums text-text-primary">
                {kpis.qualification.sql_stage_count ?? kpis.qualification.sql_assessed_count} SQL
              </div>
              <div className="text-[11px] text-text-secondary">
                {kpis.qualification.sql_assessed_count} assessed · MQL→SQL {formatPct(kpis.qualification.mql_to_sql_rate_pct)}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold text-text-secondary">4. OQ Gate</div>
              <div className="font-mono font-bold tabular-nums text-text-primary">
                {kpis.qualification.oq_assessed_count} Evaluated
              </div>
              <div className="text-[11px] text-text-secondary">
                {kpis.qualification.oq_promoted_count} Promoted · SQL→Opp {formatPct(kpis.qualification.sql_to_opp_rate_pct)}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold text-text-secondary">5. Pipeline</div>
              <div className="font-mono font-bold tabular-nums text-text-primary">
                {kpis.pipeline.total_opportunities} Total Opps
              </div>
              <div className="text-[11px] text-text-secondary">
                {kpis.pipeline.derived_count} Derived (Inherited) · {kpis.pipeline.direct_created_count} Direct (Created) · {kpis.pipeline.assessed_active_opportunities} assessed open
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] font-semibold text-text-secondary">6. Closed &amp; Loop</div>
              <div className="font-mono font-bold tabular-nums text-text-primary">
                {kpis.outcomes.closed_won_count}W / {kpis.outcomes.closed_lost_count}L
              </div>
              <div className="text-[11px] text-text-secondary">
                {kpis.cross_engine.action_feedback_loop.outcomes_recorded} logged outcomes
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Data Maturity & Readiness */}
      {maturity && (
        <DataMaturityReadinessPanel
          maturity={maturity}
          interpretation={activeRun?.maturity_interpretation}
          compact={Boolean(activeRun)}
        />
      )}

      {/* Key Insights */}
      <InsightListSection
        title="Key Intelligence Insights"
        insights={activeRun?.insights || []}
        onSelectInsight={onSelectInsight}
      />

      {/* Priority Recommendations Preview */}
      {activeRun && activeRun.recommendations.length > 0 && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary">
              Priority Strategic &amp; Execution Recommendations
            </h3>
            <button
              type="button"
              onClick={onNavigateRecommendations}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              Manage Decisions &amp; Actions
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-border">
            {activeRun.recommendations.slice(0, 4).map((rec) => (
              <div key={rec.recommendation_uid} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-mono text-text-secondary flex-wrap">
                    <span className="font-semibold text-text-primary">{rec.recommendation_code}</span>
                    <span>·</span>
                    <span>{rec.target_domain}</span>
                    <span>·</span>
                    <span className={`font-semibold ${getPriorityToneClass(rec.priority)}`}>
                      {rec.priority}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-text-primary">{rec.title}</div>
                </div>
                <span className={`text-xs font-semibold shrink-0 ${getDecisionToneClass(rec.decision_status)}`}>
                  {rec.decision_status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
