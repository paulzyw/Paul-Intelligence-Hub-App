import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type {
  RIAnalysisRun,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIInsightRecord
} from '../types/revenueIntelligence.types';
import { InsightListSection } from './InsightListSection';
import { formatPct, getReadinessLabel, getReadinessToneClass } from './riFormatters';

interface StrategicTabProps {
  kpis: RIDeterministicKPIs | null;
  maturity: RIDataMaturityEvaluation | null;
  activeRun: RIAnalysisRun | null;
  onSelectInsight: (insight: RIInsightRecord) => void;
}

export const StrategicTab: React.FC<StrategicTabProps> = ({
  kpis,
  maturity,
  activeRun,
  onSelectInsight
}) => {
  const readiness = maturity?.domain_readiness.strategic;
  const strategicInsights = (activeRun?.insights || []).filter((i) => i.domain === 'strategic');

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
              <span>Domain I · GTMOS Strategy</span>
              {readiness && (
                <>
                  <span>·</span>
                  <span className={`font-semibold ${getReadinessToneClass(readiness.readiness_status)}`}>
                    {getReadinessLabel(readiness.readiness_status)}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-text-primary">Strategic GTM Intelligence</h2>
          </div>
          <Link
            to="/product/revos/gtmos"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline shrink-0"
          >
            Open GTMOS Workspace
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {activeRun?.domain_summaries.strategic && (
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            {activeRun.domain_summaries.strategic}
          </p>
        )}

        {kpis && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-border bg-bg-primary/40">
              <div className="text-[11px] text-text-secondary">Total Strategies</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {kpis.strategic.strategy_count}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-border bg-bg-primary/40">
              <div className="text-[11px] text-text-secondary">Completed (Step 22)</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {kpis.strategic.completed_strategies}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-border bg-bg-primary/40">
              <div className="text-[11px] text-text-secondary">Avg Readiness Score</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {formatPct(kpis.strategic.avg_readiness_score)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-border bg-bg-primary/40">
              <div className="text-[11px] text-text-secondary">9-Pillar Completion</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {formatPct(kpis.strategic.pillar_coverage_pct)}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 9-Pillar Coverage Bar Chart */}
      {kpis && kpis.strategic.pillar_scores.length > 0 && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-text-primary">
              GTMOS Nine-Pillar Architectural Coverage
            </h3>
            <p className="text-xs text-text-secondary">
              Average depth populated across the 9 GTMOS commercial pillars (Step 11 Draft &amp; Step 12 Canvas) in scoped strategies.
            </p>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={kpis.strategic.pillar_scores}
                layout="vertical"
                margin={{ top: 4, right: 20, bottom: 4, left: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} unit="%" />
                <YAxis
                  type="category"
                  dataKey="pillar_name"
                  width={225}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                />
                <Tooltip
                  formatter={(val: unknown) => [`${val}%`, 'Completion']}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 12,
                    fontSize: 12
                  }}
                />
                <Bar dataKey="avg_completion_pct" fill="var(--accent)" radius={[0, 6, 6, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Strategy Registry Table */}
      {kpis && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Scoped GTMOS Strategy Registry</h3>
          {kpis.strategic.strategies.length === 0 ? (
            <p className="text-xs text-text-secondary">
              No GTMOS strategies exist in the selected workspace scope yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-secondary">
                    <th className="py-2 pr-4">Strategy</th>
                    <th className="py-2 pr-4">Segment</th>
                    <th className="py-2 pr-4">Step</th>
                    <th className="py-2 pr-4 text-right">Readiness</th>
                    <th className="py-2 pr-4 text-right">Actions</th>
                    <th className="py-2 text-right">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {kpis.strategic.strategies.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-4 font-semibold text-text-primary">{s.title}</td>
                      <td className="py-2.5 pr-4 text-text-secondary">{s.market_segment || '—'}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-text-secondary">
                        Step {s.current_step}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-text-primary">
                        {formatPct(s.readiness_score)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-text-secondary">
                        {s.completed_action_count} / {s.action_count}
                      </td>
                      <td className="py-2.5 text-right">
                        <Link
                          to={s.target_url}
                          className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                        >
                          Open
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <InsightListSection
        title="Strategic Intelligence Insights"
        insights={strategicInsights}
        onSelectInsight={onSelectInsight}
      />
    </div>
  );
};
