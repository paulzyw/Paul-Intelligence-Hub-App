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
import {
  formatCurrencyAmount,
  formatDays,
  formatPct,
  formatShortDate,
  getReadinessLabel,
  getReadinessToneClass
} from './riFormatters';

interface OutcomesTabProps {
  kpis: RIDeterministicKPIs | null;
  maturity: RIDataMaturityEvaluation | null;
  activeRun: RIAnalysisRun | null;
  onSelectInsight: (insight: RIInsightRecord) => void;
}

export const OutcomesTab: React.FC<OutcomesTabProps> = ({
  kpis,
  maturity,
  activeRun,
  onSelectInsight
}) => {
  const readiness = maturity?.domain_readiness.outcomes;
  const outcomeInsights = (activeRun?.insights || []).filter((i) => i.domain === 'outcomes');
  const o = kpis?.outcomes;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
              <span>Domain IV · Win / Loss Outcomes</span>
              {readiness && (
                <>
                  <span>·</span>
                  <span className={`font-semibold ${getReadinessToneClass(readiness.readiness_status)}`}>
                    {getReadinessLabel(readiness.readiness_status)}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-text-primary">Closed Deal Outcome Intelligence</h2>
          </div>
        </div>

        {activeRun?.domain_summaries.outcomes && (
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            {activeRun.domain_summaries.outcomes}
          </p>
        )}

        {o && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Closed Deals</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {o.closed_total_count}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                {o.closed_won_count} Won · {o.closed_lost_count} Lost
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Count Win Rate</div>
              <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {formatPct(o.count_win_rate_pct)}
              </div>
              <div className="text-[11px] text-text-secondary">Closed Won / Closed Total</div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Avg Cycle (Won / Lost)</div>
              <div className="text-lg font-bold font-mono tabular-nums text-text-primary">
                {formatDays(o.avg_sales_cycle_days_won)} / {formatDays(o.avg_sales_cycle_days_lost)}
              </div>
              <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                Median closed: {formatDays(o.median_sales_cycle_days_closed)}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Last Winability (W vs L)</div>
              <div className="text-lg font-bold font-mono tabular-nums text-text-primary">
                {formatPct(o.won_avg_winability)} vs {formatPct(o.lost_avg_winability)}
              </div>
              <div className="text-[11px] text-text-secondary">Assessment signal check</div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
              <div className="text-[11px] text-text-secondary">Origin Breakdown</div>
              <div className="text-xs font-mono tabular-nums text-text-primary pt-1">
                Derived: {o.won_vs_lost_origin.derived_won}W / {o.won_vs_lost_origin.derived_lost}L
              </div>
              <div className="text-xs font-mono tabular-nums text-text-secondary">
                Direct: {o.won_vs_lost_origin.direct_created_won}W / {o.won_vs_lost_origin.direct_created_lost}L
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Per-Currency Value Outcomes */}
      {o && o.currency_outcomes.length > 0 && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">
            Per-Currency Closed Value &amp; Value-Weighted Win Rate
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-secondary">
                  <th className="py-2 pr-3">Currency</th>
                  <th className="py-2 pr-3 text-right">Closed Won Value</th>
                  <th className="py-2 pr-3 text-right">Closed Lost Value</th>
                  <th className="py-2 text-right">Value Win Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono tabular-nums">
                {o.currency_outcomes.map((row) => (
                  <tr key={row.currency}>
                    <td className="py-2.5 pr-3 font-semibold text-text-primary">{row.currency}</td>
                    <td className="py-2.5 pr-3 text-right text-emerald-600 dark:text-emerald-400">
                      {formatCurrencyAmount(row.closed_won_value, row.currency)} ({row.closed_won_count})
                    </td>
                    <td className="py-2.5 pr-3 text-right text-rose-600 dark:text-rose-400">
                      {formatCurrencyAmount(row.closed_lost_value, row.currency)} ({row.closed_lost_count})
                    </td>
                    <td className="py-2.5 text-right font-semibold text-text-primary">
                      {formatPct(row.weighted_win_rate_pct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Closed Deal Ledger */}
      {o && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Closed Deals Cohort Ledger</h3>
          {o.recent_closed_deals.length === 0 ? (
            <p className="text-xs text-text-secondary">
              No Closed Won or Closed Lost opportunities exist in this scope yet. Record closed outcomes in Pipeline Assessment to unlock win/loss pattern learning.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-secondary">
                    <th className="py-2 pr-3">Opportunity</th>
                    <th className="py-2 pr-3">Outcome</th>
                    <th className="py-2 pr-3">Origin</th>
                    <th className="py-2 pr-3 text-right">Value</th>
                    <th className="py-2 pr-3 text-right">Cycle</th>
                    <th className="py-2 pr-3 text-right">Closed</th>
                    <th className="py-2 text-right">Record</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {o.recent_closed_deals.map((deal) => (
                    <tr key={deal.pipeline_id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-text-primary">{deal.opportunity_name}</div>
                        <div className="text-[11px] text-text-secondary">{deal.customer_name}</div>
                      </td>
                      <td className={`py-2.5 pr-3 font-semibold whitespace-nowrap ${deal.outcome === 'Closed Won' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {deal.outcome}
                      </td>
                      <td className="py-2.5 pr-3 text-text-secondary">{deal.origin}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-primary">
                        {formatCurrencyAmount(deal.deal_value, deal.currency)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-secondary">
                        {formatDays(deal.cycle_days)}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-text-secondary whitespace-nowrap">
                        {formatShortDate(deal.closed_at)}
                      </td>
                      <td className="py-2.5 text-right">
                        <Link
                          to={deal.target_url}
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
        title="Outcome Pattern Insights"
        insights={outcomeInsights}
        onSelectInsight={onSelectInsight}
      />
    </div>
  );
};
