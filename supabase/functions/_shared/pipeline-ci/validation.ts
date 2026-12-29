// ============================================================================
// RevOS Pipeline Assessment — Competitive Intelligence & Battlecard (PIPE-007)
// Anti-Hallucination Validation & Output Sanitization
// ============================================================================

import {
  COMPETITOR_PROFILE_DIMENSION_KEYS,
  COMPETITOR_TYPES,
  EVIDENCE_TIERS,
  INTELLIGENCE_COMPLETENESS_LEVELS,
  THREAT_TIERS,
  type CompetitorType,
  type EvidenceTier,
  type IntelligenceCompletenessLevel,
  type ScoreState,
  type ThreatTier
} from './types.ts';
import { sanitizeUntrustedCiText } from './prompts.ts';
import { clampInt } from './scoring.ts';

export const normalizeCompetitorType = (raw: unknown): CompetitorType => {
  const s = String(raw || '').trim();
  if ((COMPETITOR_TYPES as readonly string[]).includes(s)) {
    return s as CompetitorType;
  }
  const lower = s.toLowerCase();
  if (lower.includes('status quo') || lower.includes('no decision') || lower.includes('do nothing')) {
    return 'Status Quo / No Decision';
  }
  if (lower.includes('internal') || lower.includes('in-house') || lower.includes('build')) {
    return 'Internal / Build-in-House Alternative';
  }
  if (lower.includes('incumbent')) {
    return 'Incumbent Vendor';
  }
  if (lower.includes('emerging') || lower.includes('disrupt')) {
    return 'Emerging / Disruptive Entrant';
  }
  if (lower.includes('indirect') || lower.includes('substitute') || lower.includes('alternative')) {
    return 'Indirect / Substitute Solution';
  }
  return 'Direct Competitor';
};

export const normalizeThreatTier = (raw: unknown): ThreatTier => {
  const s = String(raw || '').trim();
  if ((THREAT_TIERS as readonly string[]).includes(s)) return s as ThreatTier;
  const lower = s.toLowerCase();
  if (lower.includes('prim')) return 'Primary';
  if (lower.includes('sec')) return 'Secondary';
  if (lower.includes('emerg')) return 'Emerging';
  return 'Monitor';
};

export const normalizeEvidenceTier = (raw: unknown): EvidenceTier => {
  const s = String(raw || '').trim().toUpperCase();
  if ((EVIDENCE_TIERS as readonly string[]).includes(s)) return s as EvidenceTier;
  return 'E3';
};

export const normalizeCompletenessLevel = (raw: unknown): IntelligenceCompletenessLevel => {
  const s = String(raw || '').trim();
  const matched = (INTELLIGENCE_COMPLETENESS_LEVELS as readonly string[]).find(
    (lvl) => lvl.toLowerCase() === s.toLowerCase()
  );
  return (matched as IntelligenceCompletenessLevel) || 'Partial';
};

/**
 * Strips any fabricated evidence IDs not present in the authoritative validEvidenceIdSet.
 */
export const filterValidEvidenceIds = (
  rawIds: unknown,
  validEvidenceIdSet: Set<string>,
  maxItems = 20
): string[] => {
  if (!Array.isArray(rawIds)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of rawIds) {
    const id = String(item || '').trim();
    if (!id || seen.has(id) || !validEvidenceIdSet.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= maxItems) break;
  }
  return out;
};

export const sanitizeStringList = (val: unknown, maxItems = 12, maxLen = 400): string[] => {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    const s = sanitizeUntrustedCiText(item, maxLen);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
};

/**
 * Validates score state & score value consistency matching SQL CHECK:
 * (score_state = 'Scored' AND 1..5) OR (score_state IN ('Unknown', 'N/A') AND score_value IS NULL)
 */
export const normalizeScoreEntry = (params: {
  rawState: unknown;
  rawValue: unknown;
  rawRationale?: unknown;
  rawEvidenceIds?: unknown;
  rawConfidence?: unknown;
  validEvidenceIdSet: Set<string>;
}): {
  score_state: ScoreState;
  score_value: number | null;
  rationale: string;
  evidence_ids: string[];
  confidence_score: number;
} => {
  const stateStr = String(params.rawState || '').trim().toLowerCase();
  const rationale = sanitizeUntrustedCiText(params.rawRationale, 600);
  const evidence_ids = filterValidEvidenceIds(params.rawEvidenceIds, params.validEvidenceIdSet, 12);
  const conf = clampInt(params.rawConfidence, 1, 5) ?? (evidence_ids.length > 0 ? 3 : 2);

  if (stateStr === 'n/a' || stateStr === 'na' || stateStr === 'not applicable') {
    return {
      score_state: 'N/A',
      score_value: null,
      rationale: rationale || 'Not applicable to this opportunity.',
      evidence_ids,
      confidence_score: conf
    };
  }

  const parsedNum = clampInt(params.rawValue, 1, 5);
  // Anti-hallucination guard: never coerce 0/null/"Unknown" into a score!
  const explicitUnknown =
    stateStr === 'unknown' ||
    stateStr === 'insufficient' ||
    params.rawValue === null ||
    params.rawValue === undefined ||
    params.rawValue === '' ||
    Number(params.rawValue) === 0;

  if (explicitUnknown || parsedNum === null) {
    return {
      score_state: 'Unknown',
      score_value: null,
      rationale:
        rationale ||
        'Insufficient verified information to assign a defensible capability score.',
      evidence_ids,
      confidence_score: Math.min(2, conf)
    };
  }

  return {
    score_state: 'Scored',
    score_value: parsedNum,
    rationale,
    evidence_ids,
    confidence_score: conf
  };
};

export const validateProfileDimensionsOutput = (
  rawProfile: any,
  validEvidenceIdSet: Set<string>,
  existingProfile?: Record<string, any> | null,
  preserveExistingApproved = false
) => {
  const rawDims =
    rawProfile?.profile_dimensions && typeof rawProfile.profile_dimensions === 'object'
      ? rawProfile.profile_dimensions
      : rawProfile && typeof rawProfile === 'object'
        ? rawProfile
        : {};

  const normalizedDimensions: Record<string, any> = {};
  for (const dimKey of COMPETITOR_PROFILE_DIMENSION_KEYS) {
    const existingDim = existingProfile?.profile_dimensions?.[dimKey];
    if (preserveExistingApproved && existingDim?.user_locked) {
      normalizedDimensions[dimKey] = existingDim;
      continue;
    }

    const src = rawDims[dimKey] && typeof rawDims[dimKey] === 'object' ? rawDims[dimKey] : {};
    const rawConf = src.confidence;
    const normConf =
      rawConf === null || rawConf === undefined || String(rawConf).toLowerCase() === 'unknown'
        ? null
        : clampInt(rawConf, 1, 5);

    normalizedDimensions[dimKey] = {
      summary:
        sanitizeUntrustedCiText(src.summary, 600) ||
        'Insufficient intelligence captured for this dimension.',
      supported_findings: sanitizeStringList(src.supported_findings, 8, 320),
      evidence_references: filterValidEvidenceIds(
        src.evidence_references,
        validEvidenceIdSet,
        12
      ),
      evidence_classification: sanitizeUntrustedCiText(
        src.evidence_classification || 'AI-Generated Hypothesis',
        80
      ),
      confidence: normConf,
      information_gaps: sanitizeStringList(src.information_gaps, 6, 300)
    };
  }

  return {
    competitor_overview: sanitizeUntrustedCiText(rawProfile?.competitor_overview, 900),
    profile_dimensions: normalizedDimensions,
    supported_strengths: sanitizeStringList(rawProfile?.supported_strengths, 10, 320),
    supported_vulnerabilities: sanitizeStringList(rawProfile?.supported_vulnerabilities, 10, 320),
    intelligence_completeness: normalizeCompletenessLevel(rawProfile?.intelligence_completeness),
    information_gaps: sanitizeStringList(rawProfile?.information_gaps, 10, 320),
    recommended_validation_questions: sanitizeStringList(
      rawProfile?.recommended_validation_questions,
      8,
      300
    ),
    evidence_references: filterValidEvidenceIds(
      rawProfile?.evidence_references,
      validEvidenceIdSet,
      20
    ),
    overall_confidence:
      rawProfile?.overall_confidence === null ||
      rawProfile?.overall_confidence === undefined ||
      String(rawProfile?.overall_confidence).toLowerCase() === 'unknown'
        ? null
        : clampInt(rawProfile?.overall_confidence, 1, 5)
  };
};

export const validateBattlecardOutput = (params: {
  rawBattlecard: any;
  competitor: { id: string; competitor_name: string; competitor_type: CompetitorType };
  validEvidenceIdSet: Set<string>;
}) => {
  const { rawBattlecard, competitor, validEvidenceIdSet } = params;
  const r = rawBattlecard && typeof rawBattlecard === 'object' ? rawBattlecard : {};

  const defaultCoI =
    competitor.competitor_type === 'Status Quo / No Decision'
      ? `Quantify the monthly operational, compliance, and opportunity cost of delaying a decision for ${competitor.competitor_name}.`
      : null;
  const defaultBuildVsBuy =
    competitor.competitor_type === 'Internal / Build-in-House Alternative'
      ? `Contrast engineering build cost, ongoing maintenance burden, and delayed time-to-value against ${competitor.competitor_name}.`
      : null;

  return {
    competitor_id: competitor.id,
    competitor_name: competitor.competitor_name,
    competitor_type: competitor.competitor_type,
    battlecard_title:
      sanitizeUntrustedCiText(r.battlecard_title, 200) ||
      `Battlecard: ${competitor.competitor_name}`,
    competitor_overview: sanitizeUntrustedCiText(r.competitor_overview, 900),
    why_customer_considers_them: sanitizeUntrustedCiText(r.why_customer_considers_them, 600),
    threat_summary: sanitizeUntrustedCiText(r.threat_summary, 500),
    competitor_strengths: sanitizeStringList(r.competitor_strengths, 10, 320),
    competitor_vulnerabilities: sanitizeStringList(r.competitor_vulnerabilities, 10, 320),
    our_competitive_advantages: sanitizeStringList(r.our_competitive_advantages, 10, 320),
    likely_competitor_arguments: sanitizeStringList(r.likely_competitor_arguments, 10, 350),
    recommended_counterarguments: sanitizeStringList(r.recommended_counterarguments, 10, 400),
    customer_facing_messages: sanitizeStringList(r.customer_facing_messages, 8, 350),
    discovery_questions: sanitizeStringList(r.discovery_questions, 10, 320),
    trap_questions: sanitizeStringList(r.trap_questions, 8, 320),
    proof_points: sanitizeStringList(r.proof_points, 10, 350),
    recommended_sales_actions: sanitizeStringList(r.recommended_sales_actions, 10, 350),
    information_gaps: sanitizeStringList(r.information_gaps, 10, 320),
    cost_of_inaction_framing:
      sanitizeUntrustedCiText(r.cost_of_inaction_framing, 800) || defaultCoI,
    build_vs_buy_framing:
      sanitizeUntrustedCiText(r.build_vs_buy_framing, 800) || defaultBuildVsBuy,
    evidence_references: filterValidEvidenceIds(r.evidence_references, validEvidenceIdSet, 25),
    overall_confidence: clampInt(r.overall_confidence, 1, 5)
  };
};

export const validateWinStrategyOutput = (params: {
  rawStrategy: any;
  validEvidenceIdSet: Set<string>;
}) => {
  const { rawStrategy, validEvidenceIdSet } = params;
  const r = rawStrategy && typeof rawStrategy === 'object' ? rawStrategy : {};

  const actions = Array.isArray(r.recommended_sales_actions)
    ? r.recommended_sales_actions
        .slice(0, 12)
        .map((act: any) => {
          if (typeof act === 'string') {
            return {
              action: sanitizeUntrustedCiText(act, 350),
              target_competitor: 'All Relevant Alternatives',
              priority: 'High',
              owner_role: 'Account Executive',
              timeframe: '14 Days',
              expected_outcome: 'Strengthen validated competitive position.'
            };
          }
          return {
            action: sanitizeUntrustedCiText(act?.action || act?.title, 350),
            strategic_rationale: sanitizeUntrustedCiText(act?.strategic_rationale, 350),
            target_competitor: sanitizeUntrustedCiText(
              act?.target_competitor || 'Competitive Landscape',
              160
            ),
            priority: ['Critical', 'High', 'Medium', 'Low'].includes(String(act?.priority))
              ? String(act.priority)
              : 'High',
            owner_role: sanitizeUntrustedCiText(act?.owner_role || 'Account Executive', 100),
            timeframe: sanitizeUntrustedCiText(act?.timeframe || '14 Days', 60),
            expected_outcome: sanitizeUntrustedCiText(act?.expected_outcome, 300)
          };
        })
        .filter((a: any) => Boolean(a.action))
    : [];

  return {
    competitive_win_strategy_summary: sanitizeUntrustedCiText(
      r.competitive_win_strategy_summary,
      1000
    ),
    competitive_situation: sanitizeUntrustedCiText(r.competitive_situation, 900),
    primary_competitive_threat: sanitizeUntrustedCiText(r.primary_competitive_threat, 500),
    customer_decision_priorities: sanitizeStringList(r.customer_decision_priorities, 10, 300),
    our_competitive_position: {
      overall_stance: sanitizeUntrustedCiText(
        r.our_competitive_position?.overall_stance || 'Contested',
        200
      ),
      strongest_anchors: sanitizeStringList(
        r.our_competitive_position?.strongest_anchors,
        8,
        300
      ),
      critical_vulnerabilities: sanitizeStringList(
        r.our_competitive_position?.critical_vulnerabilities,
        8,
        300
      )
    },
    priority_differentiators: sanitizeStringList(r.priority_differentiators, 10, 350),
    priority_threats: sanitizeStringList(r.priority_threats, 10, 350),
    competitive_positioning: sanitizeUntrustedCiText(r.competitive_positioning, 900),
    competitive_response_strategies: sanitizeStringList(
      r.competitive_response_strategies,
      10,
      400
    ),
    status_quo_defeat_plan: sanitizeUntrustedCiText(r.status_quo_defeat_plan, 700),
    build_vs_buy_counter_plan: sanitizeUntrustedCiText(r.build_vs_buy_counter_plan, 700),
    risk_mitigation_actions: sanitizeStringList(r.risk_mitigation_actions, 10, 350),
    recommended_sales_actions: actions,
    outstanding_intelligence_gaps: sanitizeStringList(
      r.outstanding_intelligence_gaps,
      10,
      350
    ),
    strategic_limitations: sanitizeStringList(r.strategic_limitations, 8, 350),
    evidence_references: filterValidEvidenceIds(r.evidence_references, validEvidenceIdSet, 30),
    overall_confidence: clampInt(r.overall_confidence, 1, 5)
  };
};
