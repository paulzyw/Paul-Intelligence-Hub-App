import React from 'react';
import { GitBranch, Info } from 'lucide-react';
import type {
  RIAnalysisRun,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIInsightRecord
} from '../types/revenueIntelligence.types';
import { InsightListSection } from './InsightListSection';
import { formatPct, getReadinessLabel, getReadinessToneClass } from './riFormatters';

interface CrossEngineTabProps {
  kpis: RIDeterministicKPIs | null;
  maturity: RIDataMaturityEvaluation | null;
  activeRun: RIAnalysisRun | null;
  onSelectInsight: (insight: RIInsightRecord) => void;
}

export const CrossEngineTab: React.FC<CrossEngineTabProps> = ({
  kpis,
  maturity,
  activeRun,
  onSelectInsight
}) => {
  const readiness = maturity?.domain_readiness.cross_engine;
  const crossInsights = (activeRun?.insights || []).filter((i) => i.domain === 'cross_engine');
  const ce = kpis?.cross_engine;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
              <span>Domain V · End-to-End Traceability &amp; Learning</span>
              {readiness && (
                <>
                  <span>·</span>
                  <span className={`font-semibold ${getReadinessToneClass(readiness.readiness_status)}`}>
                    {getReadinessLabel(readiness.readiness_status)}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-text-primary">Cross-Engine Systemic Intelligence</h2>
          </div>
          <GitBranch className="h-5 w-5 text-accent shrink-0" />
        </div>

        {activeRun?.domain_summaries.cross_engine && (
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            {activeRun.domain_summaries.cross_engine}
          </p>
        )}

        {ce && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Derived (Inherited) Pipeline</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {ce.derived_pipeline_count}
              </div>
              <div className="text-[11px] text-text-secondary">Promoted from OQ / SQL / MQL (Inherited)</div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Direct-Created (Created) Pipeline</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {ce.direct_created_pipeline_count}
              </div>
              <div className="text-[11px] text-text-secondary">Entered directly in Pipeline (Created)</div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Full-Chain Lineage</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {ce.linked_full_chain_count}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                Coverage: {formatPct(ce.traceability_coverage_pct)}
              </div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">RI Action Feedback Loop</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {ce.action_feedback_loop.outcomes_recorded} / {ce.action_feedback_loop.total_ri_actions}
              </div>
              <div className="text-[11px] text-text-secondary">
                {ce.action_feedback_loop.completed_ri_actions} completed actions
              </div>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-border bg-bg-primary/40 text-xs text-text-secondary">
          <Info className="h-4 w-4 text-accent shrink-0 mt-0.5" />
          <span>
            Derived opportunities carry verifiable upstream qualification lineage (`MQL → SQL → OQ → Pipeline`). Direct-Created opportunities are analyzed purely on their Pipeline Assessment and closed outcome records without fabricating upstream MQL/SQL attribution.
          </span>
        </div>
      </section>

      <InsightListSection
        title="Cross-Engine Systemic Insights"
        insights={crossInsights}
        onSelectInsight={onSelectInsight}
      />
    </div>
  );
};
