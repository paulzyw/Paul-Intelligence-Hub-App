import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Save,
  Sparkles,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import {
  CI_SCORE_STATES,
  CiComparisonCriterionRecord,
  CiComparisonScoreRecord,
  CiComparisonSummary,
  CiCompetitorRecord,
  CiScoreState
} from '../../../types/pipeline';
import { getCompetitorTypeShortLabel } from './ciStyles';

export interface CiComparisonTabProps {
  competitors: CiCompetitorRecord[];
  criteria: CiComparisonCriterionRecord[];
  scores: CiComparisonScoreRecord[];
  scorecard: CiComparisonSummary | null;
  canEdit: boolean;
  busyAction: string | null;
  onSaveComparison: (payload: {
    criteria?: CiComparisonCriterionRecord[];
    scores?: CiComparisonScoreRecord[];
  }) => Promise<void>;
  onScoreComparison: () => Promise<void>;
  onApproveComparisonScores: () => Promise<void>;
}

function makeCellKey(criterionId: string, entityId: string | null, isOur: boolean): string {
  return `${criterionId}::${isOur ? 'OUR' : entityId || 'UNKNOWN'}`;
}

export const CiComparisonTab: React.FC<CiComparisonTabProps> = ({
  competitors,
  criteria,
  scores,
  scorecard,
  canEdit,
  busyAction,
  onSaveComparison,
  onScoreComparison,
  onApproveComparisonScores
}) => {
  const [draftCriteria, setDraftCriteria] = useState<CiComparisonCriterionRecord[]>([]);
  const [draftScores, setDraftScores] = useState<Record<string, CiComparisonScoreRecord>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraftCriteria(criteria.map((c) => ({ ...c })));
  }, [criteria]);

  useEffect(() => {
    const next: Record<string, CiComparisonScoreRecord> = {};
    for (const s of scores) {
      next[makeCellKey(s.criterion_id, s.competitor_id, Boolean(s.is_our_solution))] = { ...s };
    }
    setDraftScores(next);
    setDirty(false);
  }, [scores]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => competitors.some((c) => c.id === id));
      return valid.length > 0 ? valid : competitors.map((c) => c.id);
    });
  }, [competitors]);

  const visibleCompetitors = useMemo(
    () => competitors.filter((c) => selectedIds.includes(c.id)),
    [competitors, selectedIds]
  );

  const totalWeightPct = useMemo(
    () => draftCriteria.reduce((sum, c) => sum + (Number(c.weight_pct) || 0), 0),
    [draftCriteria]
  );
  const weightIsValid = Math.abs(totalWeightPct - 100) < 0.01;

  const { topAdvantages, topGaps } = useMemo(() => {
    const matrix = scorecard?.comparative_matrix || [];
    const filtered = matrix.filter(
      (cell) =>
        selectedIds.includes(cell.competitor_id) &&
        typeof cell.comparative_difference === 'number'
    );
    const adv = filtered
      .filter((c) => (c.comparative_difference ?? 0) > 0)
      .sort((a, b) => (b.comparative_difference ?? 0) - (a.comparative_difference ?? 0))
      .slice(0, 3);
    const gaps = filtered
      .filter((c) => (c.comparative_difference ?? 0) < 0)
      .sort((a, b) => (a.comparative_difference ?? 0) - (b.comparative_difference ?? 0))
      .slice(0, 3);
    return { topAdvantages: adv, topGaps: gaps };
  }, [scorecard, selectedIds]);

  const toggleCompetitor = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const updateWeight = (criterionId: string, nextWeight: number) => {
    setDraftCriteria((prev) =>
      prev.map((c) =>
        c.id === criterionId
          ? { ...c, weight_pct: Math.max(0, Math.min(100, Number(nextWeight) || 0)) }
          : c
      )
    );
    setDirty(true);
  };

  const updateCell = (
    criterionId: string,
    competitorId: string | null,
    isOurSolution: boolean,
    scoreState: CiScoreState,
    scoreValue: number | null
  ) => {
    const key = makeCellKey(criterionId, competitorId, isOurSolution);
    setDraftScores((prev) => {
      const existing = prev[key];
      return {
        ...prev,
        [key]: {
          ...(existing || {
            pipeline_id: criteria[0]?.pipeline_id || '',
            criterion_id: criterionId,
            competitor_id: isOurSolution ? null : competitorId,
            is_our_solution: isOurSolution
          }),
          score_state: scoreState,
          score_value: scoreState === 'Scored' ? scoreValue ?? 3 : null
        }
      };
    });
    setDirty(true);
  };

  const handleSave = async () => {
    await onSaveComparison({
      criteria: draftCriteria,
      scores: Object.values(draftScores)
    });
    setDirty(false);
  };

  const isBusy = Boolean(busyAction);
  const scorecardEntities = scorecard
    ? [
        scorecard.our_solution,
        ...scorecard.competitors.filter((c) => selectedIds.includes(c.entity_id))
      ]
    : [];

  return (
    <div className="pt-3 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">Competitive Comparison Matrix</h3>
          <p className="text-xs text-text-secondary">
            Deterministic weighted scoring re-normalizes active weights excluding N/A; Unknown scores remain distinct from 0.
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy || competitors.length === 0 || criteria.length === 0}
              onClick={onScoreComparison}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyAction === 'score_comparison' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-accent" />
              )}
              <span>AI Scoring Assist</span>
            </button>
            <button
              type="button"
              disabled={isBusy || scores.length === 0}
              onClick={onApproveComparisonScores}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-primary hover:border-emerald-500/50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyAction === 'approve_scores' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
              <span>Approve Scores</span>
            </button>
            <button
              type="button"
              disabled={isBusy || !dirty || !weightIsValid}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyAction === 'save_comparison' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save Matrix</span>
            </button>
          </div>
        )}
      </div>

      {/* Criteria Weight Total Validation + Competitor Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-bg-primary border border-border text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-text-secondary font-medium mr-1">Compare:</span>
          {competitors.map((comp) => {
            const active = selectedIds.includes(comp.id);
            return (
              <button
                key={comp.id}
                type="button"
                onClick={() => toggleCompetitor(comp.id)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-accent/15 border-accent/50 text-text-primary'
                    : 'bg-bg-surface border-border text-text-secondary hover:text-text-primary'
                }`}
              >
                {comp.competitor_name}
              </button>
            );
          })}
        </div>

        <div
          className={`inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold shrink-0 ${
            weightIsValid ? 'text-emerald-500' : 'text-amber-500'
          }`}
        >
          {weightIsValid ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          <span>Weights Total: {totalWeightPct}%</span>
          {!weightIsValid && (
            <span className="font-sans font-normal text-[11px]">(must equal 100%)</span>
          )}
        </div>
      </div>

      {/* Deterministic Weighted Score Bars (--accent) & Coverage % */}
      {scorecardEntities.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {scorecardEntities.map((entity) => {
            const pct =
              entity.weighted_score !== null
                ? Math.max(0, Math.min(100, entity.weighted_score))
                : 0;
            return (
              <div
                key={entity.entity_id}
                className={`p-3 rounded-xl border space-y-2 ${
                  entity.is_our_solution
                    ? 'bg-accent/8 border-accent/40'
                    : 'bg-bg-primary border-border'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-text-primary truncate">
                    {entity.entity_name}
                  </span>
                  <span className="text-sm font-bold text-text-primary tabular-nums shrink-0">
                    {entity.weighted_score !== null ? `${entity.weighted_score.toFixed(1)}` : '—'}
                  </span>
                </div>

                {/* Deterministic score bar using --accent */}
                <div className="h-2 w-full rounded-full bg-bg-surface border border-border/60 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      entity.is_our_solution ? 'bg-accent' : 'bg-accent/55'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-text-secondary tabular-nums">
                  <span>
                    {entity.is_our_solution
                      ? 'Our Solution'
                      : getCompetitorTypeShortLabel(entity.competitor_type || '')}
                  </span>
                  <span>
                    Coverage {Math.round(entity.scored_coverage_pct)}% · Ev{' '}
                    {Math.round(entity.evidence_coverage_pct)}%
                  </span>
                </div>
                <div className="text-[11px] text-text-secondary tabular-nums">
                  Conf: {Math.round(entity.confidence_score)}% ({entity.confidence_label}) ·
                  Unknown: {entity.unknown_criteria_count}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dimension Advantage & Gap Callouts */}
      {(topAdvantages.length > 0 || topGaps.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-bg-primary border border-emerald-500/25 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
              <TrendingUp className="h-3.5 w-3.5 shrink-0" />
              <span>Top Dimension Advantages</span>
            </div>
            {topAdvantages.length === 0 ? (
              <p className="text-[11px] text-text-secondary">
                No positive scored deltas yet for selected competitors.
              </p>
            ) : (
              <ul className="space-y-1 text-xs">
                {topAdvantages.map((cell, i) => (
                  <li
                    key={`${cell.criterion_id}-${cell.competitor_id}-${i}`}
                    className="flex items-center justify-between gap-2 text-text-secondary"
                  >
                    <span className="truncate">
                      <strong className="text-text-primary">{cell.dimension_name}</strong> vs{' '}
                      {cell.competitor_name}
                    </span>
                    <span className="font-mono text-emerald-500 tabular-nums shrink-0">
                      +{(cell.comparative_difference ?? 0).toFixed(1)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-bg-primary border border-rose-500/25 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-500">
              <TrendingDown className="h-3.5 w-3.5 shrink-0" />
              <span>Key Competitive Gaps</span>
            </div>
            {topGaps.length === 0 ? (
              <p className="text-[11px] text-text-secondary">
                No negative scored gaps detected for selected competitors.
              </p>
            ) : (
              <ul className="space-y-1 text-xs">
                {topGaps.map((cell, i) => (
                  <li
                    key={`${cell.criterion_id}-${cell.competitor_id}-${i}`}
                    className="flex items-center justify-between gap-2 text-text-secondary"
                  >
                    <span className="truncate">
                      <strong className="text-text-primary">{cell.dimension_name}</strong> vs{' '}
                      {cell.competitor_name}
                    </span>
                    <span className="font-mono text-rose-500 tabular-nums shrink-0">
                      {(cell.comparative_difference ?? 0).toFixed(1)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {draftCriteria.length === 0 ? (
        <div className="p-6 rounded-xl border border-dashed border-border bg-bg-primary/40 text-center text-xs text-text-secondary">
          Activate Competitive Intelligence or add a competitor to initialize comparison criteria.
        </div>
      ) : (
        <div className="overflow-x-auto custom-scrollbar-horizontal-neutral border border-border rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-bg-primary border-b border-border text-text-secondary">
                <th className="py-2.5 px-3 font-semibold min-w-[200px]">Criterion</th>
                <th className="py-2.5 px-2.5 font-semibold text-right whitespace-nowrap">
                  Weight (%)
                </th>
                <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap min-w-[130px] text-accent">
                  Our Solution
                </th>
                {visibleCompetitors.map((comp) => (
                  <th
                    key={comp.id}
                    className="py-2.5 px-2.5 font-semibold whitespace-nowrap min-w-[130px]"
                  >
                    <div className="text-text-primary">{comp.competitor_name}</div>
                    <div className="text-[10px] font-normal text-text-secondary">
                      {getCompetitorTypeShortLabel(comp.competitor_type)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {draftCriteria.map((crit) => {
                const ourKey = makeCellKey(crit.id, null, true);
                const ourCell = draftScores[ourKey];
                const ourState: CiScoreState = ourCell?.score_state || 'Unknown';
                const ourVal = ourCell?.score_value ?? null;

                return (
                  <tr key={crit.id} className="hover:bg-bg-primary/40 transition-colors">
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-text-primary">{crit.dimension_name}</div>
                      <div className="text-[10px] text-text-secondary">
                        Priority: {crit.customer_priority_level}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap">
                      {canEdit ? (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          disabled={isBusy}
                          value={crit.weight_pct}
                          onChange={(e) => updateWeight(crit.id, Number(e.target.value))}
                          className="w-16 px-1.5 py-1 text-right rounded bg-bg-primary border border-border text-text-primary text-xs tabular-nums focus:outline-none focus:border-accent"
                        />
                      ) : (
                        <span className="text-text-secondary">{crit.weight_pct}%</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5">
                      {renderScoreControl(
                        canEdit && !isBusy,
                        ourState,
                        ourVal,
                        (st, val) => updateCell(crit.id, null, true, st, val)
                      )}
                    </td>
                    {visibleCompetitors.map((comp) => {
                      const key = makeCellKey(crit.id, comp.id, false);
                      const cell = draftScores[key];
                      const state: CiScoreState = cell?.score_state || 'Unknown';
                      const val = cell?.score_value ?? null;
                      return (
                        <td key={comp.id} className="py-2 px-2.5">
                          {renderScoreControl(
                            canEdit && !isBusy,
                            state,
                            val,
                            (st, nextVal) => updateCell(crit.id, comp.id, false, st, nextVal)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

function renderScoreControl(
  editable: boolean,
  state: CiScoreState,
  value: number | null,
  onChange: (state: CiScoreState, value: number | null) => void
) {
  if (!editable) {
    return (
      <span className="text-xs tabular-nums text-text-primary">
        {state === 'Scored' ? `${value ?? '—'}/5` : state}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <select
        value={state}
        onChange={(e) => {
          const nextState = e.target.value as CiScoreState;
          onChange(nextState, nextState === 'Scored' ? value ?? 3 : null);
        }}
        className="px-1.5 py-1 rounded bg-bg-primary border border-border text-[11px] text-text-primary focus:outline-none focus:border-accent"
      >
        {CI_SCORE_STATES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {state === 'Scored' && (
        <select
          value={value ?? 3}
          onChange={(e) => onChange('Scored', Number(e.target.value))}
          className="px-1.5 py-1 rounded bg-bg-primary border border-border text-[11px] text-text-primary tabular-nums focus:outline-none focus:border-accent"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
