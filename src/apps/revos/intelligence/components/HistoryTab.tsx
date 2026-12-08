import React, { useMemo, useState } from 'react';
import { GitCompare, Loader2, Trash2 } from 'lucide-react';
import { assessRunCompatibility } from '../services/revenueIntelligenceEngine';
import { revenueIntelligenceService } from '../services/revenueIntelligenceService';
import type {
  RIAnalysisRun,
  RIAnalysisRunListItem,
  RIScopeType
} from '../types/revenueIntelligence.types';
import { formatDateTime, getMaturityToneClass } from './riFormatters';

const SCOPE_BADGE_LABELS: Record<RIScopeType, string> = {
  personal: 'My Records',
  reporting_subtree: 'Descendants',
  unit_subtree: 'Team / Dept',
  organization: 'Organization'
};

interface HistoryTabProps {
  savedAnalyses: RIAnalysisRunListItem[];
  activeRun: RIAnalysisRun | null;
  authorizedUserId: string | null;
  loadingRunId: string | null;
  deletingRunId: string | null;
  onLoadRun: (analysisId: string) => Promise<RIAnalysisRun | null>;
  onDeleteRun: (analysisId: string) => Promise<boolean>;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  savedAnalyses,
  activeRun,
  authorizedUserId,
  loadingRunId,
  deletingRunId,
  onLoadRun,
  onDeleteRun
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [compareBaselineId, setCompareBaselineId] = useState<string>('');
  const [compareTargetId, setCompareTargetId] = useState<string>('');
  const [comparing, setComparing] = useState(false);
  const [compareRuns, setCompareRuns] = useState<{
    baseline: RIAnalysisRun;
    target: RIAnalysisRun;
  } | null>(null);

  const compatibility = useMemo(() => {
    if (!compareRuns) return null;
    return assessRunCompatibility(compareRuns.baseline, compareRuns.target);
  }, [compareRuns]);

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compareBaselineId || !compareTargetId || compareBaselineId === compareTargetId) return;
    setComparing(true);
    try {
      const [baseline, target] = await Promise.all([
        revenueIntelligenceService.getAnalysisDetail(compareBaselineId, authorizedUserId),
        revenueIntelligenceService.getAnalysisDetail(compareTargetId, authorizedUserId)
      ]);
      setCompareRuns({ baseline, target });
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-text-primary">
              Saved Analysis History &amp; Methodology Versioning
            </h2>
            <p className="text-xs text-text-secondary">
              Saved Revenue Intelligence runs remain persisted in your isolated Supabase workspace until you intentionally delete them.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-text-secondary">
            {savedAnalyses.length} saved run(s)
          </span>
        </div>

        {savedAnalyses.length === 0 ? (
          <p className="text-xs text-text-secondary">
            No saved Revenue Intelligence runs yet. Run an analysis and click "Save Insights" to store it permanently.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-secondary">
                  <th className="py-2 pr-3">Analysis Title</th>
                  <th className="py-2 pr-3">Scope &amp; Window</th>
                  <th className="py-2 pr-3">Maturity</th>
                  <th className="py-2 pr-3 text-right">Findings</th>
                  <th className="py-2 pr-3">Methodology</th>
                  <th className="py-2 pr-3">Saved</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {savedAnalyses.map((item) => {
                  const isActive = activeRun?.analysis_id === item.analysis_id;
                  const isLoading = loadingRunId === item.analysis_id;
                  const isDeleting = deletingRunId === item.analysis_id;

                  return (
                    <tr key={item.analysis_id}>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-text-primary">{item.analysis_title}</div>
                        <div className="text-[11px] font-mono text-text-secondary">
                          {item.analysis_id}
                          {isActive ? ' · Active' : ''}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-text-secondary">
                        <div>{item.analysis_scope === 'full' ? 'Full Cross-Engine' : 'Selected Domains'}</div>
                        <div className="text-[11px] flex items-center gap-1.5 flex-wrap">
                          <span>{item.time_period}</span>
                          {item.scope_type && (
                            <span className="px-1.5 py-0.5 rounded border border-border bg-bg-primary text-[10px] font-mono text-text-secondary">
                              {SCOPE_BADGE_LABELS[item.scope_type] || item.scope_type}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums">
                        <span className={`font-semibold ${getMaturityToneClass(item.overall_maturity_level)}`}>
                          {item.overall_maturity_level}
                        </span>{' '}
                        ({item.overall_maturity_score})
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-text-primary">
                        {item.insight_count} insights · {item.recommendation_count} recs
                      </td>
                      <td className="py-3 pr-3 text-[11px] font-mono text-text-secondary">
                        <div>{item.prompt_architecture_version} / {item.reasoning_strategy_version}</div>
                        <div>{item.model_identifier}</div>
                      </td>
                      <td className="py-3 pr-3 text-text-secondary whitespace-nowrap">
                        {formatDateTime(item.saved_at)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isLoading || isDeleting}
                            onClick={() => onLoadRun(item.analysis_id)}
                            className="px-2.5 py-1 rounded-lg border border-border font-semibold text-text-primary hover:bg-bg-primary disabled:opacity-40"
                          >
                            {isLoading ? 'Loading...' : isActive ? 'Reload' : 'Load'}
                          </button>

                          {item.can_delete !== false &&
                            (confirmDeleteId === item.analysis_id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={async () => {
                                    await onDeleteRun(item.analysis_id);
                                    setConfirmDeleteId(null);
                                    if (
                                      compareRuns &&
                                      (compareRuns.baseline.analysis_id === item.analysis_id ||
                                        compareRuns.target.analysis_id === item.analysis_id)
                                    ) {
                                      setCompareRuns(null);
                                    }
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white font-bold text-[11px]"
                                >
                                  {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-lg border border-border text-[11px] text-text-secondary"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.analysis_id)}
                                className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-rose-500"
                                aria-label={`Delete ${item.analysis_title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Run-to-Run Compatibility & Delta Comparison */}
      {savedAnalyses.length >= 2 && (
        <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-bold text-text-primary">
              Compare Two Saved Analysis Runs
            </h3>
          </div>

          <form onSubmit={handleCompare} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={compareBaselineId}
              onChange={(e) => setCompareBaselineId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
            >
              <option value="">Select Baseline Run...</option>
              {savedAnalyses.map((r) => (
                <option key={r.analysis_id} value={r.analysis_id}>
                  {r.analysis_title} ({formatDateTime(r.saved_at)})
                </option>
              ))}
            </select>

            <select
              value={compareTargetId}
              onChange={(e) => setCompareTargetId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
            >
              <option value="">Select Comparison Run...</option>
              {savedAnalyses.map((r) => (
                <option key={r.analysis_id} value={r.analysis_id}>
                  {r.analysis_title} ({formatDateTime(r.saved_at)})
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={!compareBaselineId || !compareTargetId || compareBaselineId === compareTargetId || comparing}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold disabled:opacity-40"
            >
              {comparing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Compare Runs
            </button>
          </form>

          {compareRuns && compatibility && (
            <div className="space-y-4 pt-2 border-t border-border">
              <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
                <div className="text-xs font-semibold text-text-primary">
                  Compatibility Status: {compatibility.status}
                </div>
                {compatibility.notes.length > 0 && (
                  <p className="text-xs text-text-secondary">
                    {compatibility.notes.join(' · ')}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
                  <div className="text-[11px] text-text-secondary">Maturity Delta</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-text-primary">
                    {compareRuns.baseline.maturity.overall_maturity_score} →{' '}
                    {compareRuns.target.maturity.overall_maturity_score}
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    {compareRuns.baseline.maturity.overall_maturity_level} vs{' '}
                    {compareRuns.target.maturity.overall_maturity_level}
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
                  <div className="text-[11px] text-text-secondary">Active Pipeline Opps</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-text-primary">
                    {compareRuns.baseline.kpi_snapshot.pipeline.active_opportunities} →{' '}
                    {compareRuns.target.kpi_snapshot.pipeline.active_opportunities}
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    Closed: {compareRuns.baseline.kpi_snapshot.outcomes.closed_total_count} →{' '}
                    {compareRuns.target.kpi_snapshot.outcomes.closed_total_count}
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1">
                  <div className="text-[11px] text-text-secondary">Insights &amp; Recommendations</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-text-primary">
                    {compareRuns.baseline.insights.length} → {compareRuns.target.insights.length} insights
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    {compareRuns.baseline.recommendations.length} →{' '}
                    {compareRuns.target.recommendations.length} recommendations
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
