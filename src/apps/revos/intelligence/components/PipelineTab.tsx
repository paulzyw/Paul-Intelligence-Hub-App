import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { PipelineConfigService } from '../../pipeline/services/PipelineConfigService';
import type {
  RIAnalysisRun,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIInsightRecord
} from '../types/revenueIntelligence.types';
import { InsightListSection } from './InsightListSection';
import {
  formatCurrencyAmount,
  formatCurrencyTotalsList,
  formatPct,
  getReadinessLabel,
  getReadinessToneClass
} from './riFormatters';

const PADF_HEALTH_COLORS: Record<'Strong' | 'Moderate' | 'Weak' | 'Critical', string> = {
  Strong: '#10b981',   // bg-emerald-500 (>= 75)
  Moderate: '#f59e0b', // bg-amber-500 (55 - 74)
  Weak: '#ef4444',     // bg-red-500 (35 - 54)
  Critical: '#b91c1c'  // bg-red-700 (< 35)
};

function resolvePadfHealthVisual(avgScore: number | null): {
  healthLabel: string;
  healthColor: string;
} {
  if (avgScore === null || !Number.isFinite(avgScore)) {
    return { healthLabel: 'Unassessed', healthColor: '#64748b' };
  }
  const { label } = PipelineConfigService.resolveDimensionAssessmentMeta(avgScore);
  return {
    healthLabel: label,
    healthColor: PADF_HEALTH_COLORS[label]
  };
}

interface PipelineTabProps {
  kpis: RIDeterministicKPIs | null;
  maturity: RIDataMaturityEvaluation | null;
  activeRun: RIAnalysisRun | null;
  onSelectInsight: (insight: RIInsightRecord) => void;
}

export const PipelineTab: React.FC<PipelineTabProps> = ({
  kpis,
  maturity,
  activeRun,
  onSelectInsight
}) => {
  const readiness = maturity?.domain_readiness.pipeline;
  const pipelineInsights = (activeRun?.insights || []).filter((i) => i.domain === 'pipeline');
  const p = kpis?.pipeline;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
              <span>Domain III · Pipeline Assessment (PADF PA1–PA8)</span>
              {readiness && (
                <>
                  <span>·</span>
                  <span className={`font-semibold ${getReadinessToneClass(readiness.readiness_status)}`}>
                    {getReadinessLabel(readiness.readiness_status)}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-text-primary">Pipeline Health &amp; Risk Intelligence</h2>
          </div>
          <Link
            to="/product/revos/pipeline"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline shrink-0"
          >
            Open Pipeline Assessment
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {activeRun?.domain_summaries.pipeline && (
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            {activeRun.domain_summaries.pipeline}
          </p>
        )}

        {p && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Open Pipeline Value</div>
              <div className="text-sm font-bold font-mono tabular-nums text-text-primary truncate" title={formatCurrencyTotalsList(p.currency_totals, 'open')}>
                {formatCurrencyTotalsList(p.currency_totals, 'open')}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                {p.active_opportunities} open of {p.total_opportunities} total ({p.assessed_active_opportunities} assessed)
              </div>
              <div className="text-[10px] text-text-secondary font-mono tabular-nums">
                {p.active_derived_count ?? p.derived_count} Inherited · {p.active_direct_count ?? p.direct_created_count} Created open
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Base Winability</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {formatPct(p.avg_base_winability)}
              </div>
              <div className="text-[11px] text-text-secondary">Unadjusted PADF mean</div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Confidence-Adj Winability</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {formatPct(p.avg_confidence_adjusted_winability)}
              </div>
              <div className="text-[11px] text-text-secondary">Evidence-weighted mean</div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Risk-Adj Winability</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {formatPct(p.avg_risk_adjusted_winability)}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                {p.critical_or_at_risk_count} at-risk deals
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Risks &amp; Actions</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {p.open_risk_count} / {p.total_actions_count}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                {p.critical_risk_count} critical · {p.overdue_actions_count} overdue
              </div>
            </div>
          </div>
        )}
      </section>

      {/* PA1 - PA8 Chart + Stage Breakdown */}
      {p && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border bg-bg-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary">
                PADF Dimension Health (PA1–PA8)
              </h3>
              {(() => {
                const thresholds = PipelineConfigService.getAssessmentRulesConfig().radarThresholds;
                return (
                  <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-mono text-text-secondary">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-red-700" />
                      Critical (&lt;{thresholds.critical})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-red-500" />
                      Weak ({thresholds.critical}–{thresholds.moderate - 1})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-amber-500" />
                      Moderate ({thresholds.moderate}–{thresholds.healthy - 1})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-sm bg-emerald-500" />
                      Strong ({thresholds.healthy}+)
                    </span>
                  </div>
                );
              })()}
            </div>
            {p.padf_dimension_averages.every((d) => d.avg_score === null) ? (
              <p className="text-xs text-text-secondary">
                No PADF dimension scores computed yet. Run Pipeline Assessments to populate PA1–PA8 averages.
              </p>
            ) : (
              (() => {
                const padfChartData = p.padf_dimension_averages.map((d) => {
                  const visual = resolvePadfHealthVisual(d.avg_score);
                  return {
                    ...d,
                    scoreValue: d.avg_score ?? 0,
                    healthLabel: visual.healthLabel,
                    healthColor: visual.healthColor
                  };
                });

                return (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={padfChartData}
                        layout="vertical"
                        margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                        <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} unit="%" />
                        <YAxis
                          type="category"
                          dataKey="dimension_name"
                          width={150}
                          tick={{ fontSize: 11, fill: '#94a3b8' }}
                        />
                        <Tooltip
                          formatter={(val: unknown, _name: unknown, item: any) => [
                            `${val}% (${item?.payload?.healthLabel || 'Score'})`,
                            'Avg PADF Score'
                          ]}
                          contentStyle={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-color)',
                            borderRadius: 12,
                            fontSize: 12
                          }}
                        />
                        <Bar dataKey="scoreValue" radius={[0, 6, 6, 0]} barSize={16}>
                          {padfChartData.map((entry) => (
                            <Cell key={entry.dimension_id} fill={entry.healthColor} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                );
              })()
            )}
          </div>

          <div className="rounded-2xl border border-border bg-bg-surface p-5 space-y-3">
            <h3 className="text-sm font-bold text-text-primary">
              Stage Distribution (Currency-Separated)
            </h3>
            {p.stage_breakdown.length === 0 ? (
              <p className="text-xs text-text-secondary">No pipeline stages populated yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-secondary">
                      <th className="py-2 pr-3">Stage</th>
                      <th className="py-2 pr-3 text-right">Deals</th>
                      <th className="py-2 text-right">Value by Currency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {p.stage_breakdown.map((row) => (
                      <tr key={row.stage}>
                        <td className="py-2.5 pr-3 font-semibold text-text-primary">{row.stage}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-primary">
                          {row.count}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-text-secondary">
                          {row.by_currency
                            .map((c) => formatCurrencyAmount(c.value, c.currency))
                            .join(' + ') || '—'}
                        </td>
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
        title="Pipeline Execution Insights"
        insights={pipelineInsights}
        onSelectInsight={onSelectInsight}
      />
    </div>
  );
};
