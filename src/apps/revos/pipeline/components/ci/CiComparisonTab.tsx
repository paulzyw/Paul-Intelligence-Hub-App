import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Layers,
  RefreshCw,
  Save,
  Sparkles,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import {
  CI_SCORE_STATES,
  CiComparisonCriterionRecord,
  CiComparisonLevel,
  CiComparisonScoreRecord,
  CiComparisonSummary,
  CiCompetitorRecord,
  CiLevelScorecard,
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
  onScoreComparison: (unsavedScores?: CiComparisonScoreRecord[]) => Promise<void>;
  onApproveComparisonScores: () => Promise<void>;
}

function makeCellKey(criterionId: string, entityId: string | null, isOur: boolean): string {
  return `${criterionId}::${isOur ? 'OUR' : entityId || 'UNKNOWN'}`;
}

function roundWeight(val: number): number {
  return Math.round(val * 100) / 100;
}

function normalizeWeightsTo100(
  items: CiComparisonCriterionRecord[]
): CiComparisonCriterionRecord[] {
  if (items.length === 0) return items;
  const total = items.reduce((sum, c) => sum + Math.max(0, Number(c.weight_pct) || 0), 0);
  const raw =
    total > 0
      ? items.map((c) => (Math.max(0, Number(c.weight_pct) || 0) / total) * 100)
      : items.map(() => 100 / items.length);
  const rounded = raw.map((v) => Math.floor(v));
  let remainder = 100 - rounded.reduce((s, v) => s + v, 0);
  const fracOrder = raw
    .map((v, idx) => ({ idx, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < fracOrder.length && remainder > 0; i += 1) {
    rounded[fracOrder[i].idx] += 1;
    remainder -= 1;
  }
  return items.map((c, idx) => ({ ...c, weight_pct: roundWeight(rounded[idx]) }));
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
  const [criteriaDirty, setCriteriaDirty] = useState(false);
  const [dirtyScoreKeys, setDirtyScoreKeys] = useState<string[]>([]);

  useEffect(() => {
    setDraftCriteria(criteria.map((c) => ({ ...c })));
    setCriteriaDirty(false);
  }, [criteria]);

  useEffect(() => {
    const next: Record<string, CiComparisonScoreRecord> = {};
    for (const s of scores) {
      next[makeCellKey(s.criterion_id, s.competitor_id, Boolean(s.is_our_solution))] = { ...s };
    }
    setDraftScores(next);
    setDirtyScoreKeys([]);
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

  const companyCriteria = useMemo(
    () => draftCriteria.filter((c) => c.comparison_level === 'company'),
    [draftCriteria]
  );
  const solutionCriteria = useMemo(
    () => draftCriteria.filter((c) => (c.comparison_level || 'solution') !== 'company'),
    [draftCriteria]
  );

  const companyWeightPct = useMemo(
    () => companyCriteria.reduce((sum, c) => sum + (Number(c.weight_pct) || 0), 0),
    [companyCriteria]
  );
  const solutionWeightPct = useMemo(
    () => solutionCriteria.reduce((sum, c) => sum + (Number(c.weight_pct) || 0), 0),
    [solutionCriteria]
  );

  const companyWeightValid =
    companyCriteria.length === 0 || Math.abs(companyWeightPct - 100) < 0.01;
  const solutionWeightValid =
    solutionCriteria.length === 0 || Math.abs(solutionWeightPct - 100) < 0.01;
  const allWeightsValid = companyWeightValid && solutionWeightValid;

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
      .slice(0, 4);
    const gaps = filtered
      .filter((c) => (c.comparative_difference ?? 0) < 0)
      .sort((a, b) => (a.comparative_difference ?? 0) - (b.comparative_difference ?? 0))
      .slice(0, 4);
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

  const scoresDirty = dirtyScoreKeys.length > 0;
  const dirty = criteriaDirty || scoresDirty;
  const canSaveMatrix = dirty && (!criteriaDirty || allWeightsValid);

  const updateWeight = (criterionId: string, nextWeight: number) => {
    setDraftCriteria((prev) =>
      prev.map((c) =>
        c.id === criterionId
          ? { ...c, weight_pct: Math.max(0, Math.min(100, Number(nextWeight) || 0)) }
          : c
      )
    );
    setCriteriaDirty(true);
  };

  const handleAutoBalanceWeights = () => {
    const balancedCompany = normalizeWeightsTo100(companyCriteria);
    const balancedSolution = normalizeWeightsTo100(solutionCriteria);
    const byId = new Map<string, number>();
    for (const c of [...balancedCompany, ...balancedSolution]) {
      byId.set(c.id, c.weight_pct);
    }
    setDraftCriteria((prev) =>
      prev.map((c) => (byId.has(c.id) ? { ...c, weight_pct: byId.get(c.id)! } : c))
    );
    setCriteriaDirty(true);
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
          score_value: scoreState === 'Scored' ? scoreValue ?? 3 : null,
          review_status: 'User Reviewed'
        }
      };
    });
    setDirtyScoreKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const getModifiedScoresPayload = (): CiComparisonScoreRecord[] =>
    dirtyScoreKeys
      .map((key) => draftScores[key])
      .filter((s): s is CiComparisonScoreRecord => Boolean(s));

  const handleSave = async () => {
    const modifiedScores = getModifiedScoresPayload();
    await onSaveComparison({
      ...(criteriaDirty && allWeightsValid ? { criteria: draftCriteria } : {}),
      ...(modifiedScores.length > 0 ? { scores: modifiedScores } : {})
    });
  };

  const handleAiScoreClick = async () => {
    const modifiedScores = getModifiedScoresPayload();
    await onScoreComparison(modifiedScores.length > 0 ? modifiedScores : undefined);
  };

  const isBusy = Boolean(busyAction);

  return (
    <div className="pt-3 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            Dual-Level Competitive Comparison Matrix
          </h3>
          <p className="text-xs text-text-secondary">
            Evaluates Company-Level credibility &amp; delivery independently from Solution-Level capability &amp; TCO fit. Each level normalizes to 100% excluding N/A.
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy || competitors.length === 0 || criteria.length === 0}
              onClick={() => void handleAiScoreClick()}
              title={
                scoresDirty
                  ? 'Saves your edited cells first, then fills only non-protected cells with AI'
                  : 'Fills unscored/AI cells without overwriting user-edited or approved scores'
              }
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
              disabled={isBusy || !canSaveMatrix}
              onClick={() => void handleSave()}
              title={
                !dirty
                  ? 'Modify a score cell or criterion weight to enable saving'
                  : criteriaDirty && !allWeightsValid
                    ? 'Each level must total 100% before saving modified weights'
                    : scoresDirty && !allWeightsValid
                      ? 'Saves your edited score cells without modifying unbalanced weights'
                      : 'Save comparison matrix changes'
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Competitor Filter Chips + Dual Weight Validation */}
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

        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums font-semibold shrink-0">
          {companyCriteria.length > 0 && (
            <span className={companyWeightValid ? 'text-emerald-500' : 'text-amber-500'}>
              Company Weights: {companyWeightPct}%
            </span>
          )}
          {solutionCriteria.length > 0 && (
            <span className={solutionWeightValid ? 'text-emerald-500' : 'text-amber-500'}>
              Solution Weights: {solutionWeightPct}%
            </span>
          )}
          {!allWeightsValid && (
            <span className="inline-flex flex-wrap items-center gap-2 text-amber-500 font-sans font-normal text-[11px]">
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {scoresDirty && !criteriaDirty
                    ? 'Weights do not total 100% yet (you can still save modified scores)'
                    : 'Each level must total 100%'}
                </span>
              </span>
              {canEdit && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleAutoBalanceWeights}
                  className="px-2 py-0.5 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  Auto-Balance 100%
                </button>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Combined Advantage & Gap Callouts */}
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
                      <span className="text-[10px] uppercase text-text-secondary mr-1">
                        [{cell.comparison_level === 'company' ? 'Co' : 'Sol'}]
                      </span>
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
                      <span className="text-[10px] uppercase text-text-secondary mr-1">
                        [{cell.comparison_level === 'company' ? 'Co' : 'Sol'}]
                      </span>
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
          Activate Competitive Intelligence or add a competitor to initialize Company-Level and Solution-Level comparison criteria.
        </div>
      ) : (
        <div className="space-y-5">
          {companyCriteria.length > 0 && (
            <ComparisonLevelSection
              level="company"
              title="Level 1 · Company-Level Comparison (Our Company vs. Competitor Organizations)"
              ourColumnLabel="Our Company"
              criteriaRows={companyCriteria}
              levelScorecard={scorecard?.company_scorecard}
              visibleCompetitors={visibleCompetitors}
              selectedIds={selectedIds}
              draftScores={draftScores}
              weightPct={companyWeightPct}
              weightValid={companyWeightValid}
              canEdit={canEdit}
              isBusy={isBusy}
              onUpdateWeight={updateWeight}
              onUpdateCell={updateCell}
            />
          )}

          {solutionCriteria.length > 0 && (
            <ComparisonLevelSection
              level="solution"
              title="Level 2 · Solution-Level Comparison (Our Solution vs. Competing Offerings)"
              ourColumnLabel="Our Solution"
              criteriaRows={solutionCriteria}
              levelScorecard={scorecard?.solution_scorecard}
              visibleCompetitors={visibleCompetitors}
              selectedIds={selectedIds}
              draftScores={draftScores}
              weightPct={solutionWeightPct}
              weightValid={solutionWeightValid}
              canEdit={canEdit}
              isBusy={isBusy}
              onUpdateWeight={updateWeight}
              onUpdateCell={updateCell}
            />
          )}
        </div>
      )}
    </div>
  );
};

interface ComparisonLevelSectionProps {
  level: CiComparisonLevel;
  title: string;
  ourColumnLabel: string;
  criteriaRows: CiComparisonCriterionRecord[];
  levelScorecard?: CiLevelScorecard;
  visibleCompetitors: CiCompetitorRecord[];
  selectedIds: string[];
  draftScores: Record<string, CiComparisonScoreRecord>;
  weightPct: number;
  weightValid: boolean;
  canEdit: boolean;
  isBusy: boolean;
  onUpdateWeight: (criterionId: string, nextWeight: number) => void;
  onUpdateCell: (
    criterionId: string,
    competitorId: string | null,
    isOurSolution: boolean,
    scoreState: CiScoreState,
    scoreValue: number | null
  ) => void;
}

const ComparisonLevelSection: React.FC<ComparisonLevelSectionProps> = ({
  level,
  title,
  ourColumnLabel,
  criteriaRows,
  levelScorecard,
  visibleCompetitors,
  selectedIds,
  draftScores,
  weightPct,
  weightValid,
  canEdit,
  isBusy,
  onUpdateWeight,
  onUpdateCell
}) => {
  const scorecardEntities = levelScorecard
    ? [
        levelScorecard.our_entity,
        ...levelScorecard.competitors.filter((c) => selectedIds.includes(c.entity_id))
      ]
    : [];

  return (
    <div
      className="p-4 rounded-xl bg-bg-primary border border-border space-y-3"
      data-testid={`ci-comparison-level-${level}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {level === 'company' ? (
            <Building2 className="h-4 w-4 text-accent shrink-0" />
          ) : (
            <Layers className="h-4 w-4 text-accent shrink-0" />
          )}
          <h4 className="text-xs font-bold text-text-primary">{title}</h4>
        </div>
        <div className="flex items-center gap-3 text-[11px] tabular-nums">
          {levelScorecard && levelScorecard.our_win_margin_vs_top_competitor !== null && (
            <span
              className={
                levelScorecard.our_win_margin_vs_top_competitor >= 0
                  ? 'text-emerald-500 font-semibold'
                  : 'text-rose-500 font-semibold'
              }
            >
              Margin vs Top:{' '}
              {levelScorecard.our_win_margin_vs_top_competitor >= 0 ? '+' : ''}
              {levelScorecard.our_win_margin_vs_top_competitor.toFixed(1)}
            </span>
          )}
          <span className={`font-mono font-semibold ${weightValid ? 'text-emerald-500' : 'text-amber-500'}`}>
            Weight: {weightPct}%
          </span>
        </div>
      </div>

      {/* Level Weighted Score Cards */}
      {scorecardEntities.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {scorecardEntities.map((entity) => {
            const pct =
              entity.weighted_score !== null
                ? Math.max(0, Math.min(100, entity.weighted_score))
                : 0;
            return (
              <div
                key={`${level}-${entity.entity_id}`}
                className={`p-2.5 rounded-xl border space-y-1.5 ${
                  entity.is_our_solution
                    ? 'bg-accent/8 border-accent/40'
                    : 'bg-bg-surface border-border'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-text-primary truncate">
                    {entity.is_our_solution ? ourColumnLabel : entity.entity_name}
                  </span>
                  <span className="text-sm font-bold text-text-primary tabular-nums shrink-0">
                    {entity.weighted_score !== null ? entity.weighted_score.toFixed(1) : '—'}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-bg-primary border border-border/60 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      entity.is_our_solution ? 'bg-accent' : 'bg-accent/55'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-text-secondary tabular-nums">
                  <span>
                    {entity.is_our_solution
                      ? level === 'company'
                        ? 'Our Company'
                        : 'Our Solution'
                      : getCompetitorTypeShortLabel(entity.competitor_type || '')}
                  </span>
                  <span>
                    Cov {Math.round(entity.scored_coverage_pct)}% · Conf{' '}
                    {Math.round(entity.confidence_score)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Criteria Scoring Table */}
      <div className="overflow-x-auto custom-scrollbar-horizontal-neutral border border-border rounded-xl bg-bg-surface">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-bg-primary border-b border-border text-text-secondary">
              <th className="py-2.5 px-3 font-semibold min-w-[200px]">Criterion</th>
              <th className="py-2.5 px-2.5 font-semibold text-right whitespace-nowrap">
                Weight (%)
              </th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap min-w-[130px] text-accent">
                {ourColumnLabel}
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
            {criteriaRows.map((crit) => {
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
                        onChange={(e) => onUpdateWeight(crit.id, Number(e.target.value))}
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
                      (st, val) => onUpdateCell(crit.id, null, true, st, val)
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
                          (st, nextVal) => onUpdateCell(crit.id, comp.id, false, st, nextVal)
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
