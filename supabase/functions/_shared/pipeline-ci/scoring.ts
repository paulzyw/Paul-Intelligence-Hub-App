// ============================================================================
// RevOS Pipeline Assessment — Competitive Intelligence & Battlecard (PIPE-007)
// Deterministic Analytical Engine (Zero Math Hallucination in Gemini)
// ============================================================================

import type {
  CiBattlecardRecord,
  CiComparisonCriterionRecord,
  CiComparisonScoreRecord,
  CiCompetitorRecord,
  CiEvidenceRecord,
  CiWinStrategyRecord,
  CiWorkspaceRecord,
  ComparativeDifferenceCell,
  CustomerPriorityLevel,
  DeterministicComparisonSummary,
  DeterministicEntityScorecard,
  EvidenceTier,
  OverallWorkspaceStatus,
  ScoreState,
  ThreatPriorityLevel
} from './types.ts';

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export const clampInt = (val: unknown, min: number, max: number): number | null => {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
};

/**
 * Computes Threat Priority Score = Likelihood (1..5) * Impact (1..5) -> 1..25
 * Keeps evidence confidence & mitigation feasibility strictly independent.
 */
export const computeThreatPriority = (
  likelihoodRaw: unknown,
  impactRaw: unknown
): {
  likelihood_score: number | null;
  impact_score: number | null;
  threat_priority_score: number | null;
  threat_priority_level: ThreatPriorityLevel | null;
} => {
  const likelihood_score = clampInt(likelihoodRaw, 1, 5);
  const impact_score = clampInt(impactRaw, 1, 5);
  if (likelihood_score === null || impact_score === null) {
    return {
      likelihood_score,
      impact_score,
      threat_priority_score: null,
      threat_priority_level: null
    };
  }
  const threat_priority_score = likelihood_score * impact_score;
  let threat_priority_level: ThreatPriorityLevel = 'Low';
  if (threat_priority_score >= 17) {
    threat_priority_level = 'Critical';
  } else if (threat_priority_score >= 10) {
    threat_priority_level = 'High';
  } else if (threat_priority_score >= 5) {
    threat_priority_level = 'Moderate';
  }
  return {
    likelihood_score,
    impact_score,
    threat_priority_score,
    threat_priority_level
  };
};

export const classifyComparativeDifference = (
  diff: number | null
): ComparativeDifferenceCell['difference_classification'] => {
  if (diff === null || !Number.isFinite(diff)) return 'Insufficient Information';
  if (diff >= 3) return 'Significant Advantage';
  if (diff >= 1) return 'Advantage';
  if (diff === 0) return 'Competitive Parity';
  if (diff >= -2) return 'Disadvantage';
  return 'Significant Disadvantage';
};

export const confidenceScoreToLabel = (
  score: number
): DeterministicEntityScorecard['confidence_label'] => {
  if (score >= 5) return 'Very High';
  if (score === 4) return 'High';
  if (score === 3) return 'Moderate';
  if (score === 2) return 'Low';
  return 'Very Low';
};

const priorityToWeightFallback = (priority: CustomerPriorityLevel | string | undefined): number => {
  switch (priority) {
    case 'Critical':
      return 5;
    case 'High':
      return 4;
    case 'Medium':
      return 3;
    case 'Low':
      return 1;
    default:
      return 3;
  }
};

export interface EvidenceDistributionStats {
  total_count: number;
  verified_count: number;
  unverified_count: number;
  contradicted_count: number;
  customer_confirmed_count: number;
  tier_distribution: Record<EvidenceTier, number>;
  avg_credibility: number;
}

export const summarizeEvidenceLedger = (
  evidenceList: CiEvidenceRecord[]
): EvidenceDistributionStats => {
  const tier_distribution: Record<EvidenceTier, number> = {
    E1: 0,
    E2: 0,
    E3: 0,
    E4: 0,
    E5: 0
  };
  let verified_count = 0;
  let unverified_count = 0;
  let contradicted_count = 0;
  let customer_confirmed_count = 0;
  let credSum = 0;

  for (const ev of evidenceList || []) {
    const tier = (ev?.evidence_tier || 'E3') as EvidenceTier;
    if (tier in tier_distribution) tier_distribution[tier] += 1;
    if (ev?.validation_status === 'Verified') verified_count += 1;
    else if (ev?.validation_status === 'Contradicted') contradicted_count += 1;
    else unverified_count += 1;
    if (ev?.customer_confirmed) customer_confirmed_count += 1;
    credSum += Number.isFinite(Number(ev?.credibility_rating))
      ? Number(ev.credibility_rating)
      : 3;
  }

  const total_count = (evidenceList || []).length;
  return {
    total_count,
    verified_count,
    unverified_count,
    contradicted_count,
    customer_confirmed_count,
    tier_distribution,
    avg_credibility: total_count > 0 ? round2(credSum / total_count) : 0
  };
};

/**
 * Normalizes weights across active (non-N/A) criteria, keeps Unknown distinct from 0,
 * calculates 0..100 weighted scores using Σ (NormalizedWeight * (Score / 5)) * 100,
 * computes Evidence Coverage, Confidence Penalties, and Comparative Differences.
 */
export const calculateDeterministicScorecard = (
  criteriaInput: CiComparisonCriterionRecord[],
  scoresInput: CiComparisonScoreRecord[],
  competitorsInput: CiCompetitorRecord[],
  evidenceInput: CiEvidenceRecord[] = []
): DeterministicComparisonSummary => {
  const criteria = [...(criteriaInput || [])].sort(
    (a, b) => Number(a.display_order ?? 0) - Number(b.display_order ?? 0)
  );
  const evidenceById = new Map<string, CiEvidenceRecord>();
  for (const ev of evidenceInput || []) {
    if (ev?.id) evidenceById.set(String(ev.id), ev);
  }

  const scoreByKey = new Map<string, CiComparisonScoreRecord>();
  for (const s of scoresInput || []) {
    const targetKey = s.is_our_solution ? 'OUR_SOLUTION' : String(s.competitor_id || '');
    if (!targetKey || !s.criterion_id) continue;
    scoreByKey.set(`${s.criterion_id}::${targetKey}`, s);
  }

  const rawWeightFor = (c: CiComparisonCriterionRecord): number => {
    const w = Number(c.weight_pct ?? 0);
    if (Number.isFinite(w) && w > 0) return w;
    return priorityToWeightFallback(c.customer_priority_level);
  };

  // Determine globally applicable criteria (not N/A across Our Solution)
  const computeEntityCard = (
    entityId: string,
    entityName: string,
    isOurSolution: boolean,
    competitorType?: CiCompetitorRecord['competitor_type'] | null
  ): DeterministicEntityScorecard => {
    const targetKey = isOurSolution ? 'OUR_SOLUTION' : entityId;
    const applicableRows: Array<{
      criterion: CiComparisonCriterionRecord;
      rawWeight: number;
      scoreRow: CiComparisonScoreRecord | null;
      scoreState: ScoreState;
      scoreValue: number | null;
    }> = [];
    let naCount = 0;

    for (const c of criteria) {
      const row = scoreByKey.get(`${c.id}::${targetKey}`) || null;
      const state: ScoreState =
        row?.score_state === 'Scored' && row?.score_value !== null && row?.score_value !== undefined
          ? 'Scored'
          : row?.score_state === 'N/A'
            ? 'N/A'
            : 'Unknown';

      if (state === 'N/A') {
        naCount += 1;
        continue;
      }

      const numericVal =
        state === 'Scored' ? clampInt(row?.score_value, 1, 5) : null;

      applicableRows.push({
        criterion: c,
        rawWeight: rawWeightFor(c),
        scoreRow: row,
        scoreState: numericVal !== null ? 'Scored' : 'Unknown',
        scoreValue: numericVal
      });
    }

    const totalApplicableWeight = applicableRows.reduce((sum, r) => sum + r.rawWeight, 0);
    const useEqualApplicable = totalApplicableWeight <= 0 && applicableRows.length > 0;

    const getNormalizedPct = (rawW: number): number => {
      if (applicableRows.length === 0) return 0;
      if (useEqualApplicable) return 100 / applicableRows.length;
      return (rawW / totalApplicableWeight) * 100;
    };

    const scoredRows = applicableRows.filter((r) => r.scoreState === 'Scored' && r.scoreValue !== null);
    const unknownRows = applicableRows.filter((r) => r.scoreState === 'Unknown');

    const totalScoredRawWeight = scoredRows.reduce((sum, r) => sum + r.rawWeight, 0);
    const useEqualScored = totalScoredRawWeight <= 0 && scoredRows.length > 0;

    let weightedScore: number | null = null;
    if (scoredRows.length > 0) {
      let acc = 0;
      for (const r of scoredRows) {
        const wFrac = useEqualScored
          ? 1 / scoredRows.length
          : r.rawWeight / totalScoredRawWeight;
        acc += wFrac * ((r.scoreValue as number) / 5) * 100;
      }
      weightedScore = round2(acc);
    }

    let scoredCoveragePct = 0;
    let evidenceCoveragePct = 0;
    let verifiedEvidencePct = 0;
    let unknownWeightPct = 0;
    const missingCriteria: string[] = [];
    const unsubstantiatedScoredCriteria: string[] = [];
    let hasContradictedEvidence = false;
    let credibilitySum = 0;
    let linkedEvidenceCount = 0;

    for (const r of applicableRows) {
      const normPct = getNormalizedPct(r.rawWeight);
      if (r.scoreState !== 'Scored') {
        unknownWeightPct += normPct;
        missingCriteria.push(r.criterion.dimension_name);
        continue;
      }

      scoredCoveragePct += normPct;
      const evIds = Array.isArray(r.scoreRow?.evidence_ids)
        ? r.scoreRow!.evidence_ids.map(String).filter((id) => evidenceById.has(id))
        : [];
      const matchingLedgerEvidence = (evidenceInput || []).filter((ev) => {
        const matchesEntity = isOurSolution ? !ev.competitor_id : String(ev.competitor_id || '') === entityId;
        const matchesDim = !ev.dimension_key || ev.dimension_key === r.criterion.dimension_key;
        return matchesEntity && matchesDim;
      });
      const linkedItems = [
        ...evIds.map((id) => evidenceById.get(id)!),
        ...matchingLedgerEvidence.filter((ev) => !evIds.includes(String(ev.id)))
      ];

      const hasRationale = String(r.scoreRow?.rationale || '').trim().length >= 12;
      if (linkedItems.length > 0 || hasRationale) {
        evidenceCoveragePct += normPct;
      } else {
        unsubstantiatedScoredCriteria.push(r.criterion.dimension_name);
      }

      const hasVerified = linkedItems.some(
        (ev) => ev.validation_status === 'Verified' || ev.evidence_tier === 'E1' || ev.evidence_tier === 'E2'
      );
      if (hasVerified) {
        verifiedEvidencePct += normPct;
      }
      if (linkedItems.some((ev) => ev.validation_status === 'Contradicted')) {
        hasContradictedEvidence = true;
      }
      for (const ev of linkedItems) {
        credibilitySum += Number(ev.credibility_rating || 3);
        linkedEvidenceCount += 1;
      }
    }

    scoredCoveragePct = round2(Math.min(100, scoredCoveragePct));
    evidenceCoveragePct = round2(Math.min(100, evidenceCoveragePct));
    verifiedEvidencePct = round2(Math.min(100, verifiedEvidencePct));
    unknownWeightPct = round2(Math.min(100, unknownWeightPct));

    // Deterministic Confidence Calculation (1..5) + explicit penalty reasons
    const penalties: string[] = [];
    let rawConf = 5;
    if (applicableRows.length === 0 || scoredRows.length === 0) {
      rawConf = 1;
      penalties.push('No scored applicable criteria available yet.');
    } else {
      if (unknownWeightPct > 50) {
        rawConf = Math.min(rawConf, 2);
        penalties.push(`${unknownWeightPct}% of customer priority weight remains Unknown.`);
      } else if (unknownWeightPct > 20) {
        rawConf = Math.min(rawConf, 3);
        penalties.push(`${unknownWeightPct}% of customer priority weight remains Unknown.`);
      } else if (unknownWeightPct > 0) {
        rawConf = Math.min(rawConf, 4);
        penalties.push(`Partial Unknown criteria (${unknownWeightPct}% weight).`);
      }

      if (evidenceCoveragePct < 50) {
        rawConf = Math.min(rawConf, 2);
        penalties.push(`Low evidence coverage (${evidenceCoveragePct}%).`);
      } else if (evidenceCoveragePct < 80) {
        rawConf = Math.min(rawConf, 3);
        penalties.push(`Partial evidence coverage (${evidenceCoveragePct}%).`);
      }

      if (unsubstantiatedScoredCriteria.length > 0) {
        rawConf = Math.max(1, rawConf - 1);
        penalties.push(
          `${unsubstantiatedScoredCriteria.length} scored criterion/criteria lack linked evidence or detailed rationale.`
        );
      }

      if (verifiedEvidencePct === 0) {
        rawConf = Math.min(rawConf, 3);
        penalties.push('No Verified (or E1/E2) evidence linked to scored criteria.');
      }

      const avgCred = linkedEvidenceCount > 0 ? credibilitySum / linkedEvidenceCount : 3;
      if (linkedEvidenceCount > 0 && avgCred < 2.5) {
        rawConf = Math.max(1, rawConf - 1);
        penalties.push(`Low average source credibility (${round2(avgCred)}/5).`);
      }

      if (hasContradictedEvidence) {
        rawConf = Math.max(1, rawConf - 1);
        penalties.push('Contradicted evidence items linked to evaluation.');
      }
    }

    const confidence_score = Math.max(1, Math.min(5, Math.round(rawConf)));
    const is_provisional =
      scoredRows.length === 0 ||
      unknownRows.length > 0 ||
      evidenceCoveragePct < 100 ||
      unsubstantiatedScoredCriteria.length > 0;

    return {
      entity_id: entityId,
      entity_name: entityName,
      is_our_solution: isOurSolution,
      competitor_type: competitorType || null,
      weighted_score: weightedScore,
      is_provisional,
      scored_criteria_count: scoredRows.length,
      unknown_criteria_count: unknownRows.length,
      na_criteria_count: naCount,
      total_applicable_criteria: applicableRows.length,
      scored_coverage_pct: scoredCoveragePct,
      evidence_coverage_pct: evidenceCoveragePct,
      verified_evidence_pct: verifiedEvidencePct,
      unknown_weight_pct: unknownWeightPct,
      confidence_score,
      confidence_label: confidenceScoreToLabel(confidence_score),
      confidence_penalty_reasons: penalties,
      missing_criteria: missingCriteria,
      unsubstantiated_scored_criteria: unsubstantiatedScoredCriteria
    };
  };

  const ourCard = computeEntityCard('OUR_SOLUTION', 'Our Solution', true, null);
  const competitorCards = (competitorsInput || []).map((comp) =>
    computeEntityCard(comp.id, comp.competitor_name, false, comp.competitor_type)
  );

  // Normalized weights reference table (excluding criteria marked N/A for Our Solution when active)
  const activeBaseCriteria = criteria.filter((c) => {
    const row = scoreByKey.get(`${c.id}::OUR_SOLUTION`);
    return row?.score_state !== 'N/A';
  });
  const totalBaseWeight = activeBaseCriteria.reduce((sum, c) => sum + rawWeightFor(c), 0);
  const normWeightMap = new Map<string, number>();

  const normalized_criteria = criteria.map((c) => {
    const isOurNa = scoreByKey.get(`${c.id}::OUR_SOLUTION`)?.score_state === 'N/A';
    const rawW = rawWeightFor(c);
    let normPct = 0;
    if (!isOurNa && activeBaseCriteria.length > 0) {
      normPct =
        totalBaseWeight > 0
          ? round2((rawW / totalBaseWeight) * 100)
          : round2(100 / activeBaseCriteria.length);
    }
    normWeightMap.set(c.id, normPct);
    return {
      criterion_id: c.id,
      dimension_key: c.dimension_key,
      dimension_name: c.dimension_name,
      customer_priority_level: c.customer_priority_level,
      raw_weight_pct: round2(rawW),
      normalized_weight_pct: normPct
    };
  });

  // Comparative Matrix (Criteria × Competitors)
  const comparative_matrix: ComparativeDifferenceCell[] = [];
  for (const c of criteria) {
    const ourRow = scoreByKey.get(`${c.id}::OUR_SOLUTION`) || null;
    const ourState: ScoreState =
      ourRow?.score_state === 'Scored' && ourRow?.score_value != null
        ? 'Scored'
        : ourRow?.score_state === 'N/A'
          ? 'N/A'
          : 'Unknown';
    const ourVal = ourState === 'Scored' ? clampInt(ourRow?.score_value, 1, 5) : null;

    for (const comp of competitorsInput || []) {
      const compRow = scoreByKey.get(`${c.id}::${comp.id}`) || null;
      const compState: ScoreState =
        compRow?.score_state === 'Scored' && compRow?.score_value != null
          ? 'Scored'
          : compRow?.score_state === 'N/A'
            ? 'N/A'
            : 'Unknown';
      const compVal = compState === 'Scored' ? clampInt(compRow?.score_value, 1, 5) : null;

      const diff = ourVal !== null && compVal !== null ? ourVal - compVal : null;
      comparative_matrix.push({
        criterion_id: c.id,
        dimension_key: c.dimension_key,
        dimension_name: c.dimension_name,
        customer_priority_level: c.customer_priority_level,
        raw_weight_pct: round2(rawWeightFor(c)),
        normalized_weight_pct: normWeightMap.get(c.id) ?? 0,
        our_score_state: ourState,
        our_score_value: ourVal,
        competitor_id: comp.id,
        competitor_name: comp.competitor_name,
        competitor_score_state: compState,
        competitor_score_value: compVal,
        comparative_difference: diff,
        difference_classification: classifyComparativeDifference(diff)
      });
    }
  }

  const allCards = [ourCard, ...competitorCards].filter((c) => c.weighted_score !== null);
  allCards.sort((a, b) => (b.weighted_score ?? -1) - (a.weighted_score ?? -1));
  const leading = allCards[0] || null;

  const topComp = [...competitorCards]
    .filter((c) => c.weighted_score !== null)
    .sort((a, b) => (b.weighted_score ?? -1) - (a.weighted_score ?? -1))[0];

  const ourWinMargin =
    ourCard.weighted_score !== null && topComp?.weighted_score !== null
      ? round2(ourCard.weighted_score - (topComp.weighted_score as number))
      : null;

  const allCov = [ourCard, ...competitorCards].map((c) => c.evidence_coverage_pct);
  const overallCov =
    allCov.length > 0 ? round2(allCov.reduce((s, v) => s + v, 0) / allCov.length) : 0;

  return {
    normalized_criteria,
    our_solution: ourCard,
    competitors: competitorCards,
    comparative_matrix,
    leading_entity_id: leading?.entity_id || null,
    leading_entity_name: leading?.entity_name || null,
    our_win_margin_vs_top_competitor: ourWinMargin,
    overall_evidence_coverage_pct: overallCov,
    has_incomplete_data: [ourCard, ...competitorCards].some((c) => c.is_provisional)
  };
};

export const computeWorkspaceOverallStatus = (params: {
  workspace?: Partial<CiWorkspaceRecord> | null;
  competitors: CiCompetitorRecord[];
  scores: CiComparisonScoreRecord[];
  battlecards: CiBattlecardRecord[];
  winStrategy?: CiWinStrategyRecord | null;
}): OverallWorkspaceStatus => {
  const { competitors, scores, battlecards, winStrategy } = params;

  const hasAnyArtifact =
    competitors.length > 0 ||
    scores.some((s) => s.score_state === 'Scored') ||
    battlecards.some((b) => b.ai_status !== 'Not Generated') ||
    Boolean(winStrategy && winStrategy.ai_status !== 'Not Generated');

  if (!hasAnyArtifact) {
    return 'Not Started';
  }

  const anyFailed =
    competitors.some((c) => c.ai_generation_status === 'Failed') ||
    battlecards.some((b) => b.ai_status === 'Failed') ||
    winStrategy?.ai_status === 'Failed';
  if (anyFailed && competitors.length === 0 && battlecards.length === 0) {
    return 'Failed';
  }

  const anyStale =
    competitors.some((c) => c.staleness_status === 'Requires Update') ||
    scores.some((s) => s.staleness_status === 'Requires Update') ||
    battlecards.some((b) => b.staleness_status === 'Requires Update') ||
    winStrategy?.staleness_status === 'Requires Update';

  if (anyStale) {
    return 'Requires Update';
  }

  const hasConfirmedComp = competitors.some((c) => c.is_confirmed);
  const hasGeneratedBattlecard = battlecards.some(
    (b) => b.ai_status === 'Generated' || b.ai_status === 'Partial'
  );
  const hasWinStrategy = Boolean(
    winStrategy && (winStrategy.ai_status === 'Generated' || winStrategy.ai_status === 'Partial')
  );

  if (hasConfirmedComp && hasGeneratedBattlecard && hasWinStrategy) {
    return 'Ready';
  }

  return 'In Progress';
};

/**
 * Deterministic 64-bit FNV-1a dual hash string so source_fingerprint changes whenever any
 * CI configuration, competitor, evidence, criteria/score, battlecard, or win strategy updates.
 */
export const computeCiSourceFingerprint = (params: {
  use_competitive_intelligence: boolean;
  competitors: CiCompetitorRecord[];
  evidence: CiEvidenceRecord[];
  criteria: CiComparisonCriterionRecord[];
  scores: CiComparisonScoreRecord[];
  battlecards: CiBattlecardRecord[];
  winStrategy?: CiWinStrategyRecord | null;
}): string => {
  const canonical = JSON.stringify({
    active: Boolean(params.use_competitive_intelligence),
    competitors: [...(params.competitors || [])]
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .map((c) => [
        c.id,
        c.competitor_name,
        c.competitor_type,
        c.threat_tier,
        c.likelihood_score,
        c.impact_score,
        c.is_confirmed,
        c.review_status,
        c.staleness_status,
        c.updated_at || ''
      ]),
    evidence: [...(params.evidence || [])]
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .map((e) => [
        e.id,
        e.competitor_id || '',
        e.evidence_tier,
        e.validation_status,
        e.credibility_rating,
        e.customer_confirmed,
        e.updated_at || ''
      ]),
    criteria: [...(params.criteria || [])]
      .sort((a, b) => String(a.dimension_key).localeCompare(String(b.dimension_key)))
      .map((cr) => [cr.dimension_key, cr.weight_pct, cr.customer_priority_level]),
    scores: [...(params.scores || [])]
      .sort((a, b) =>
        `${a.criterion_id}:${a.competitor_id || 'OUR'}`.localeCompare(
          `${b.criterion_id}:${b.competitor_id || 'OUR'}`
        )
      )
      .map((s) => [
        s.criterion_id,
        s.is_our_solution ? 'OUR' : s.competitor_id,
        s.score_state,
        s.score_value,
        s.staleness_status || 'Current'
      ]),
    battlecards: [...(params.battlecards || [])]
      .sort((a, b) => String(a.competitor_id).localeCompare(String(b.competitor_id)))
      .map((b) => [
        b.competitor_id,
        b.version_number || 1,
        b.review_status,
        b.staleness_status,
        b.generated_at || '',
        b.updated_at || ''
      ]),
    winStrategy: params.winStrategy
      ? [
          params.winStrategy.version_number || 1,
          params.winStrategy.review_status,
          params.winStrategy.staleness_status,
          params.winStrategy.generated_at || '',
          params.winStrategy.updated_at || ''
        ]
      : null
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `ci_fp_${p1}${p2}`;
};
