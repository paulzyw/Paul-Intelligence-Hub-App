import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import type {
  RIAnalysisRun,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIInsightRecord
} from '../types/revenueIntelligence.types';
import { InsightListSection } from './InsightListSection';
import { formatPct, getReadinessLabel, getReadinessToneClass } from './riFormatters';

interface QualificationTabProps {
  kpis: RIDeterministicKPIs | null;
  maturity: RIDataMaturityEvaluation | null;
  activeRun: RIAnalysisRun | null;
  onSelectInsight: (insight: RIInsightRecord) => void;
}

export const QualificationTab: React.FC<QualificationTabProps> = ({
  kpis,
  maturity,
  activeRun,
  onSelectInsight
}) => {
  const readiness = maturity?.domain_readiness.qualification;
  const qualInsights = (activeRun?.insights || []).filter((i) => i.domain === 'qualification');

  const q = kpis?.qualification;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
              <span>Domain II · Lead Qualification (MQL / SQL / OQ)</span>
              {readiness && (
                <>
                  <span>·</span>
                  <span className={`font-semibold ${getReadinessToneClass(readiness.readiness_status)}`}>
                    {getReadinessLabel(readiness.readiness_status)}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-text-primary">Qualification Funnel Intelligence</h2>
          </div>
          <Link
            to="/product/revos/leads"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline shrink-0"
          >
            Open Lead Qualification
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {activeRun?.domain_summaries.qualification && (
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            {activeRun.domain_summaries.qualification}
          </p>
        )}

        {q && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">MQL Intake &amp; Handover</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {q.mql_handover_count} <span className="text-xs font-normal text-text-secondary">/ {q.total_leads} leads</span>
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                Lead→MQL {formatPct(q.lead_to_mql_rate_pct)} · {q.mql_qualified_count} Qualified · {q.mql_disqualified_count} Disq
              </div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">SQL Stage (Lead Canvas)</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {q.sql_stage_count ?? q.sql_assessed_count}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                {q.sql_assessed_count} assessed · MQL→SQL {formatPct(q.mql_to_sql_rate_pct)} · Avg {q.avg_sql_score ?? 'N/A'}
              </div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Opportunity Qual (OQ)</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {q.oq_assessed_count}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                SQL→OQ {formatPct(q.sql_to_oq_rate_pct)} · Avg {q.avg_oq_score ?? 'N/A'}
              </div>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Promoted to Pipeline</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {q.opportunity_column_count ?? q.oq_promoted_count}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                SQL→Opp {formatPct(q.sql_to_opp_rate_pct)} · {q.oq_promoted_count} OQ promoted ({formatPct(q.oq_to_pipeline_rate_pct)})
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Cohort Tables */}
      {q && (q.by_industry.length > 0 || q.by_revenue_motion.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border bg-bg-surface p-5 space-y-3">
            <h3 className="text-sm font-bold text-text-primary">Lead Cohorts by Industry</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-secondary">
                    <th className="py-2 pr-3">Industry</th>
                    <th className="py-2 pr-3 text-right">Leads</th>
                    <th className="py-2 pr-3 text-right">Qualified</th>
                    <th className="py-2 text-right">Promoted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono tabular-nums">
                  {q.by_industry.map((row) => (
                    <tr key={row.label}>
                      <td className="py-2 pr-3 font-sans font-semibold text-text-primary">{row.label}</td>
                      <td className="py-2 pr-3 text-right text-text-primary">{row.leads}</td>
                      <td className="py-2 pr-3 text-right text-text-secondary">{row.qualified}</td>
                      <td className="py-2 text-right text-text-primary">{row.promoted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-bg-surface p-5 space-y-3">
            <h3 className="text-sm font-bold text-text-primary">SQL / OQ by Revenue Motion</h3>
            {q.by_revenue_motion.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No SQL/OQ revenue motion cohorts recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-secondary">
                      <th className="py-2 pr-3">Motion</th>
                      <th className="py-2 pr-3 text-right">Opps</th>
                      <th className="py-2 pr-3 text-right">Qualified</th>
                      <th className="py-2 text-right">Promoted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono tabular-nums">
                    {q.by_revenue_motion.map((row) => (
                      <tr key={row.label}>
                        <td className="py-2 pr-3 font-sans font-semibold text-text-primary">{row.label}</td>
                        <td className="py-2 pr-3 text-right text-text-primary">{row.opps}</td>
                        <td className="py-2 pr-3 text-right text-text-secondary">{row.qualified}</td>
                        <td className="py-2 text-right text-text-primary">{row.promoted}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      <InsightListSection
        title="Qualification Funnel Insights"
        insights={qualInsights}
        onSelectInsight={onSelectInsight}
      />
    </div>
  );
};
