// ============================================================================
// RevOS Pipeline Assessment — Competitive Intelligence & Battlecard (PIPE-007)
// Dependency Graph, Staleness Propagation & Delta-Refresh Merge Helpers
// ============================================================================

import type {
  CiBattlecardRecord,
  CiComparisonScoreRecord,
  CiCompetitiveSwotRecord,
  CiCompetitorRecord,
  CiWinStrategyRecord
} from './types.ts';

export type CiStalenessTrigger =
  | 'our_company_updated'
  | 'our_solution_updated'
  | 'competitor_profile_updated'
  | 'evidence_mutated'
  | 'criteria_updated'
  | 'comparison_updated'
  | 'competitive_swot_updated'
  | 'battlecard_updated'
  | 'opportunity_context_updated';

export interface StalenessCascadePlan {
  markCompetitorIds: string[];
  markScoresForCompetitorIds: string[] | 'ALL';
  markCompetitiveSwot: boolean;
  markBattlecardCompetitorIds: string[] | 'ALL';
  markWinStrategy: boolean;
  reasonMessage: string;
}

export const computeStalenessCascadeTargets = (params: {
  trigger: CiStalenessTrigger;
  competitorId?: string | null;
  competitorName?: string | null;
  reasonDetail?: string | null;
  competitors: CiCompetitorRecord[];
  scores: CiComparisonScoreRecord[];
  competitiveSwot?: CiCompetitiveSwotRecord | null;
  battlecards: CiBattlecardRecord[];
  winStrategy?: CiWinStrategyRecord | null;
}): StalenessCascadePlan => {
  const {
    trigger,
    competitorId,
    competitorName,
    reasonDetail,
    competitors,
    scores,
    competitiveSwot,
    battlecards,
    winStrategy
  } = params;

  const targetCompId = competitorId ? String(competitorId) : null;
  const label = competitorName || (targetCompId ? `Competitor ${targetCompId}` : 'Competitive context');

  const generatedBattlecardCompIds = battlecards
    .filter((b) => b.ai_status && b.ai_status !== 'Not Generated')
    .map((b) => String(b.competitor_id));

  const hasCompetitiveSwot = Boolean(
    competitiveSwot && competitiveSwot.ai_status && competitiveSwot.ai_status !== 'Not Generated'
  );

  const hasWinStrategy = Boolean(
    winStrategy && winStrategy.ai_status && winStrategy.ai_status !== 'Not Generated'
  );

  switch (trigger) {
    case 'our_company_updated': {
      return {
        markCompetitorIds: [],
        markScoresForCompetitorIds: scores.length > 0 ? 'ALL' : [],
        markCompetitiveSwot: hasCompetitiveSwot,
        markBattlecardCompetitorIds: generatedBattlecardCompIds,
        markWinStrategy: hasWinStrategy,
        reasonMessage: reasonDetail || 'Our Company Profile updated.'
      };
    }

    case 'our_solution_updated': {
      return {
        markCompetitorIds: [],
        markScoresForCompetitorIds: scores.length > 0 ? 'ALL' : [],
        markCompetitiveSwot: hasCompetitiveSwot,
        markBattlecardCompetitorIds: generatedBattlecardCompIds,
        markWinStrategy: hasWinStrategy,
        reasonMessage: reasonDetail || 'Our Solution Profile updated.'
      };
    }

    case 'evidence_mutated': {
      const reason =
        reasonDetail ||
        (targetCompId
          ? `New or updated evidence recorded for ${label}.`
          : 'Competitive evidence ledger updated.');
      return {
        markCompetitorIds: targetCompId
          ? competitors
              .filter(
                (c) =>
                  String(c.id) === targetCompId &&
                  c.ai_generation_status !== 'Not Generated'
              )
              .map((c) => String(c.id))
          : [],
        markScoresForCompetitorIds: targetCompId ? [targetCompId] : 'ALL',
        markCompetitiveSwot: hasCompetitiveSwot,
        markBattlecardCompetitorIds: targetCompId
          ? generatedBattlecardCompIds.filter((id) => id === targetCompId)
          : generatedBattlecardCompIds,
        markWinStrategy: hasWinStrategy,
        reasonMessage: reason
      };
    }

    case 'competitor_profile_updated': {
      const reason =
        reasonDetail || `Competitor profile or threat tier updated for ${label}.`;
      return {
        markCompetitorIds: [],
        markScoresForCompetitorIds: targetCompId ? [targetCompId] : 'ALL',
        markCompetitiveSwot: hasCompetitiveSwot,
        markBattlecardCompetitorIds: targetCompId
          ? generatedBattlecardCompIds.filter((id) => id === targetCompId)
          : generatedBattlecardCompIds,
        markWinStrategy: hasWinStrategy,
        reasonMessage: reason
      };
    }

    case 'criteria_updated': {
      const reason =
        reasonDetail || 'Customer comparison criteria or priority weights changed.';
      return {
        markCompetitorIds: [],
        markScoresForCompetitorIds: scores.length > 0 ? 'ALL' : [],
        markCompetitiveSwot: hasCompetitiveSwot,
        markBattlecardCompetitorIds: generatedBattlecardCompIds,
        markWinStrategy: hasWinStrategy,
        reasonMessage: reason
      };
    }

    case 'comparison_updated': {
      const reason =
        reasonDetail ||
        (targetCompId
          ? `Comparative capability ratings updated for ${label}.`
          : 'Competitive comparison matrix scores updated.');
      return {
        markCompetitorIds: [],
        markScoresForCompetitorIds: [],
        markCompetitiveSwot: hasCompetitiveSwot,
        markBattlecardCompetitorIds: targetCompId
          ? generatedBattlecardCompIds.filter((id) => id === targetCompId)
          : generatedBattlecardCompIds,
        markWinStrategy: hasWinStrategy,
        reasonMessage: reason
      };
    }

    case 'competitive_swot_updated': {
      return {
        markCompetitorIds: [],
        markScoresForCompetitorIds: [],
        markCompetitiveSwot: false,
        markBattlecardCompetitorIds: generatedBattlecardCompIds,
        markWinStrategy: hasWinStrategy,
        reasonMessage: reasonDetail || 'Opportunity Competitive SWOT updated.'
      };
    }

    case 'battlecard_updated': {
      const reason = reasonDetail || `Battlecard refreshed or edited for ${label}.`;
      return {
        markCompetitorIds: [],
        markScoresForCompetitorIds: [],
        markCompetitiveSwot: false,
        markBattlecardCompetitorIds: [],
        markWinStrategy: hasWinStrategy,
        reasonMessage: reason
      };
    }

    case 'opportunity_context_updated':
    default: {
      return {
        markCompetitorIds: competitors
          .filter((c) => c.ai_generation_status !== 'Not Generated')
          .map((c) => String(c.id)),
        markScoresForCompetitorIds: scores.length > 0 ? 'ALL' : [],
        markCompetitiveSwot: hasCompetitiveSwot,
        markBattlecardCompetitorIds: generatedBattlecardCompIds,
        markWinStrategy: hasWinStrategy,
        reasonMessage:
          reasonDetail || 'Parent opportunity context changed materially.'
      };
    }
  }
};

export const appendUniqueReason = (
  existing: unknown,
  nextReason: string
): string[] => {
  const list = Array.isArray(existing) ? existing.map(String).filter(Boolean) : [];
  if (nextReason && !list.includes(nextReason)) {
    list.push(nextReason);
  }
  return list.slice(-10);
};

/**
 * Merges a freshly generated Battlecard payload with any non-conflicting user overrides
 * when refreshing stale battlecards or when review_status === 'User Approved'.
 */
export const mergeBattlecardPreservingUserEdits = (params: {
  generatedPayload: Record<string, any>;
  existingBattlecard?: CiBattlecardRecord | null;
  preserveApproved?: boolean;
}): {
  mergedPayload: Record<string, any>;
  preservedFields: string[];
} => {
  const { generatedPayload, existingBattlecard, preserveApproved = true } = params;
  const mergedPayload: Record<string, any> = { ...(generatedPayload || {}) };
  const preservedFields: string[] = [];

  if (!existingBattlecard || !preserveApproved) {
    return { mergedPayload, preservedFields };
  }

  const userEdits =
    existingBattlecard.user_edits && typeof existingBattlecard.user_edits === 'object'
      ? existingBattlecard.user_edits
      : {};

  const overrides: Record<string, any> =
    userEdits.field_overrides && typeof userEdits.field_overrides === 'object'
      ? userEdits.field_overrides
      : userEdits;

  const lockableBattlecardKeys = new Set([
    'battlecard_title',
    'executive_summary',
    'competitor_overview',
    'why_customer_considers_them',
    'threat_summary',
    'competitor_strengths',
    'competitor_vulnerabilities',
    'competitor_weaknesses',
    'our_competitive_advantages',
    'where_we_win',
    'where_we_are_vulnerable',
    'competitive_positioning',
    'swot_based_responses',
    'evidence_requirements',
    'validation_requirements',
    'likely_competitor_arguments',
    'recommended_counterarguments',
    'customer_facing_messages',
    'discovery_questions',
    'trap_questions',
    'landmines_to_set',
    'proof_points',
    'proof_points_required',
    'recommended_sales_actions',
    'cost_of_inaction_framing',
    'build_vs_buy_framing',
    'custom_seller_notes'
  ]);

  for (const [key, val] of Object.entries(overrides)) {
    if (!lockableBattlecardKeys.has(key)) continue;
    if (val === undefined || val === null) continue;
    if (typeof val === 'string' && !val.trim()) continue;
    if (Array.isArray(val) && val.length === 0) continue;
    mergedPayload[key] = val;
    preservedFields.push(key);
  }

  if (
    existingBattlecard.review_status === 'User Approved' &&
    Array.isArray(userEdits.approved_fields)
  ) {
    for (const field of userEdits.approved_fields) {
      const f = String(field || '').trim();
      if (
        f &&
        lockableBattlecardKeys.has(f) &&
        existingBattlecard.battlecard_payload?.[f] !== undefined &&
        !preservedFields.includes(f)
      ) {
        mergedPayload[f] = existingBattlecard.battlecard_payload[f];
        preservedFields.push(f);
      }
    }
  }

  return { mergedPayload, preservedFields };
};

export const mergeWinStrategyPreservingUserEdits = (params: {
  generatedPayload: Record<string, any>;
  existingStrategy?: CiWinStrategyRecord | null;
}): {
  mergedPayload: Record<string, any>;
  preservedFields: string[];
} => {
  const { generatedPayload, existingStrategy } = params;
  const mergedPayload: Record<string, any> = { ...(generatedPayload || {}) };
  const preservedFields: string[] = [];
  if (!existingStrategy) return { mergedPayload, preservedFields };

  const userEdits =
    existingStrategy.user_edits && typeof existingStrategy.user_edits === 'object'
      ? existingStrategy.user_edits
      : {};
  const overrides: Record<string, any> =
    userEdits.field_overrides && typeof userEdits.field_overrides === 'object'
      ? userEdits.field_overrides
      : userEdits;

  const lockableStrategyKeys = new Set([
    'competitive_win_strategy_summary',
    'competitive_situation',
    'competitive_situation_summary',
    'primary_competitive_threat',
    'competitive_positioning',
    'status_quo_defeat_plan',
    'build_vs_buy_counter_plan',
    'custom_seller_notes'
  ]);

  for (const [key, val] of Object.entries(overrides)) {
    if (!lockableStrategyKeys.has(key)) continue;
    if (typeof val === 'string' && val.trim()) {
      mergedPayload[key] = val;
      preservedFields.push(key);
    }
  }

  return { mergedPayload, preservedFields };
};
