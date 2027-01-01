// ============================================================================
// RevOS Pipeline Assessment — Competitive Intelligence & Battlecard (PIPE-007)
// Anti-Hallucination Validation, Own-Entity Guardrails & Output Sanitization
// ============================================================================

import {
  COMPETITOR_PROFILE_DIMENSION_KEYS,
  COMPETITOR_TYPES,
  EVIDENCE_SUBJECT_TYPES,
  EVIDENCE_TIERS,
  INTELLIGENCE_COMPLETENESS_LEVELS,
  OUR_COMPANY_PROFILE_DIMENSION_KEYS,
  OUR_SOLUTION_PROFILE_DIMENSION_KEYS,
  SWOT_ASSESSMENT_LEVELS,
  THREAT_TIERS,
  type CiCompetitiveSwotFindingItem,
  type CompetitorType,
  type EvidenceSubjectType,
  type EvidenceTier,
  type IntelligenceCompletenessLevel,
  type ScoreState,
  type SwotAssessmentLevel,
  type ThreatTier,
  type ValidationStatus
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

export const normalizeEvidenceSubjectType = (raw: unknown): EvidenceSubjectType => {
  const s = String(raw || '').trim().toLowerCase();
  if ((EVIDENCE_SUBJECT_TYPES as readonly string[]).includes(s)) {
    return s as EvidenceSubjectType;
  }
  if (s.includes('company')) return 'our_company';
  if (s.includes('solution')) return 'our_solution';
  if (s.includes('swot')) return 'swot';
  if (s.includes('comp') && s.includes('aris')) return 'comparison';
  if (s.includes('competitor')) return 'competitor';
  return 'general';
};

export const normalizeCompletenessLevel = (raw: unknown): IntelligenceCompletenessLevel => {
  const s = String(raw || '').trim();
  const matched = (INTELLIGENCE_COMPLETENESS_LEVELS as readonly string[]).find(
    (lvl) => lvl.toLowerCase() === s.toLowerCase()
  );
  return (matched as IntelligenceCompletenessLevel) || 'Partial';
};

export const normalizeSwotAssessmentLevel = (raw: unknown): SwotAssessmentLevel => {
  const s = String(raw || '').trim();
  const matched = (SWOT_ASSESSMENT_LEVELS as readonly string[]).find(
    (lvl) => lvl.toLowerCase() === s.toLowerCase()
  );
  if (matched) return matched as SwotAssessmentLevel;
  const lower = s.toLowerCase();
  if (lower.includes('combined')) return 'Combined Company and Solution';
  if (lower.includes('company')) return 'Company-Level';
  if (lower.includes('solution') || lower.includes('product')) return 'Solution-Level';
  if (lower.includes('market') || lower.includes('opportunity')) return 'Opportunity/Market-Level';
  return 'Combined Company and Solution';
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

const normalizeEntityTokens = (text: string): string =>
  text
    .toLowerCase()
    .replace(/\b(inc|corp|corporation|llc|ltd|limited|co|company|gmbh|plc|sa|technologies|technology|software|solutions|platform|suite|cloud|ai|group|holdings)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const extractDomainStem = (websiteRaw: unknown): string => {
  const s = String(websiteRaw || '').trim().toLowerCase();
  if (!s) return '';
  try {
    const withProto = s.startsWith('http://') || s.startsWith('https://') ? s : `https://${s}`;
    const host = new URL(withProto).hostname.replace(/^www\./, '');
    const parts = host.split('.');
    return parts[0] && parts[0].length >= 3 ? parts[0] : '';
  } catch {
    return '';
  }
};

export const detectSelfOrAmbiguousEntityMatch = (params: {
  candidateName: string;
  ourCompanyName?: string | null;
  ourCompanyWebsite?: string | null;
  ourCompanyAliases?: string[];
  ourSolutionName?: string | null;
  ourSolutionAliases?: string[];
}): {
  matchType: 'exact_self' | 'ambiguous' | 'external';
  matchedTarget?: 'our_company' | 'our_solution';
  matchedValue?: string;
  matchReason?: string;
} => {
  const candRaw = String(params.candidateName || '').trim();
  const candLower = candRaw.toLowerCase();
  const candNorm = normalizeEntityTokens(candRaw);
  if (!candLower) return { matchType: 'external' };

  // Never exclude explicit structural alternatives like Status Quo or Internal Build unless exact alias match
  const isStructuralNoDecision =
    candLower.includes('status quo') ||
    candLower.includes('no decision') ||
    candLower.includes('build in-house') ||
    candLower.includes('build-in-house') ||
    candLower.includes('internal build');

  const targets: Array<{ target: 'our_company' | 'our_solution'; value: string; kind: 'name' | 'alias' | 'domain' }> = [];
  if (params.ourCompanyName?.trim()) {
    targets.push({ target: 'our_company', value: params.ourCompanyName.trim(), kind: 'name' });
  }
  const domainStem = extractDomainStem(params.ourCompanyWebsite);
  if (domainStem) {
    targets.push({ target: 'our_company', value: domainStem, kind: 'domain' });
  }
  for (const a of params.ourCompanyAliases || []) {
    if (String(a || '').trim()) {
      targets.push({ target: 'our_company', value: String(a).trim(), kind: 'alias' });
    }
  }
  if (params.ourSolutionName?.trim()) {
    targets.push({ target: 'our_solution', value: params.ourSolutionName.trim(), kind: 'name' });
  }
  for (const a of params.ourSolutionAliases || []) {
    if (String(a || '').trim()) {
      targets.push({ target: 'our_solution', value: String(a).trim(), kind: 'alias' });
    }
  }

  // Pass 1: Exact normalized / alias / domain stem match -> deterministic self exclusion
  for (const t of targets) {
    const tLower = t.value.toLowerCase();
    const tNorm = normalizeEntityTokens(t.value);
    if (candLower === tLower || (candNorm && tNorm && candNorm === tNorm)) {
      return {
        matchType: 'exact_self',
        matchedTarget: t.target,
        matchedValue: t.value,
        matchReason: `Exact ${t.kind} match with ${t.target === 'our_company' ? 'Our Company' : 'Our Solution'} (${t.value}).`
      };
    }
  }

  if (isStructuralNoDecision) {
    return { matchType: 'external' };
  }

  // Pass 2: Ambiguous partial/subsidiary/brand-stem overlap -> flag for explicit human resolution
  const candTokens = new Set(candNorm.split(' ').filter((w) => w.length >= 4));
  for (const t of targets) {
    const tNorm = normalizeEntityTokens(t.value);
    if (!tNorm || tNorm.length < 4) continue;
    const tTokens = tNorm.split(' ').filter((w) => w.length >= 4);
    const containsEither =
      (candNorm.length >= 4 && (candNorm.includes(tNorm) || tNorm.includes(candNorm)));
    const sharedTokens = tTokens.filter((w) => candTokens.has(w));
    if (containsEither || sharedTokens.length > 0) {
      return {
        matchType: 'ambiguous',
        matchedTarget: t.target,
        matchedValue: t.value,
        matchReason: `Potential name/brand overlap with ${t.target === 'our_company' ? 'Our Company' : 'Our Solution'} ("${t.value}"). Please confirm whether this is an external competitor or an own-entity/subsidiary variant.`
      };
    }
  }

  return { matchType: 'external' };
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

const normalizeDimensionMap = (
  rawProfile: any,
  dimensionKeys: readonly string[],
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
  for (const dimKey of dimensionKeys) {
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
  return normalizedDimensions;
};

export const EMPTY_CI_DIMENSION_PLACEHOLDER =
  'Insufficient intelligence captured for this dimension.';

export const isCiDimensionFilled = (dim: unknown): boolean => {
  if (!dim) return false;
  if (typeof dim === 'string') {
    const trimmed = dim.trim();
    return Boolean(trimmed) && trimmed.toLowerCase() !== EMPTY_CI_DIMENSION_PLACEHOLDER.toLowerCase();
  }
  if (typeof dim !== 'object') return false;
  const entry = dim as Record<string, unknown>;
  const summary = typeof entry.summary === 'string' ? entry.summary.trim() : '';
  const hasRealSummary =
    Boolean(summary) && summary.toLowerCase() !== EMPTY_CI_DIMENSION_PLACEHOLDER.toLowerCase();
  const hasFindings =
    Array.isArray(entry.supported_findings) &&
    entry.supported_findings.some((item) => typeof item === 'string' && item.trim().length > 0);
  return hasRealSummary || hasFindings;
};

const normalizeOwnProfileDimensionsWithPreservation = (
  rawProfile: any,
  dimensionKeys: readonly string[],
  validEvidenceIdSet: Set<string>,
  baselineDimensions?: Record<string, any> | null,
  preserveFilledDimensions = true
) => {
  const rawDims =
    rawProfile?.profile_dimensions && typeof rawProfile.profile_dimensions === 'object'
      ? rawProfile.profile_dimensions
      : rawProfile && typeof rawProfile === 'object'
        ? rawProfile
        : {};
  const normalizedDimensions: Record<string, any> = {};
  const preservedKeys: string[] = [];
  const filledKeys: string[] = [];

  for (const dimKey of dimensionKeys) {
    const existingDim = baselineDimensions?.[dimKey];
    if (preserveFilledDimensions && isCiDimensionFilled(existingDim)) {
      normalizedDimensions[dimKey] = existingDim;
      preservedKeys.push(dimKey);
      continue;
    }

    const src = rawDims[dimKey] && typeof rawDims[dimKey] === 'object' ? rawDims[dimKey] : {};
    const rawConf = src.confidence;
    const normConf =
      rawConf === null || rawConf === undefined || String(rawConf).toLowerCase() === 'unknown'
        ? null
        : clampInt(rawConf, 1, 5);
    const summaryText = sanitizeUntrustedCiText(src.summary, 600);
    const findings = sanitizeStringList(src.supported_findings, 8, 320);

    normalizedDimensions[dimKey] = {
      summary: summaryText || EMPTY_CI_DIMENSION_PLACEHOLDER,
      supported_findings: findings,
      evidence_references: filterValidEvidenceIds(src.evidence_references, validEvidenceIdSet, 12),
      evidence_classification: sanitizeUntrustedCiText(
        src.evidence_classification || 'AI-Generated Hypothesis',
        80
      ),
      confidence: normConf,
      information_gaps: sanitizeStringList(src.information_gaps, 6, 300),
      user_edited: false,
      user_locked: false
    };
    filledKeys.push(dimKey);
  }

  return { normalizedDimensions, preservedKeys, filledKeys };
};

export const validateProfileDimensionsOutput = (
  rawProfile: any,
  validEvidenceIdSet: Set<string>,
  existingProfile?: Record<string, any> | null,
  preserveExistingApproved = false
) => {
  const normalizedDimensions = normalizeDimensionMap(
    rawProfile,
    COMPETITOR_PROFILE_DIMENSION_KEYS,
    validEvidenceIdSet,
    existingProfile,
    preserveExistingApproved
  );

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

export const validateOurCompanyProfileOutput = (params: {
  rawProfile: any;
  validEvidenceIdSet: Set<string>;
  existingDimensions?: Record<string, any> | null;
  preserveFilledDimensions?: boolean;
}) => {
  const { rawProfile, validEvidenceIdSet, existingDimensions, preserveFilledDimensions = true } = params;
  const r = rawProfile && typeof rawProfile === 'object' ? rawProfile : {};
  const { normalizedDimensions, preservedKeys, filledKeys } =
    normalizeOwnProfileDimensionsWithPreservation(
      r,
      OUR_COMPANY_PROFILE_DIMENSION_KEYS,
      validEvidenceIdSet,
      existingDimensions,
      preserveFilledDimensions
    );

  return {
    profile_dimensions: normalizedDimensions,
    preserved_dimension_keys: preservedKeys,
    filled_dimension_keys: filledKeys,
    key_capabilities: sanitizeStringList(r.key_capabilities, 12, 320),
    potential_company_strengths: sanitizeStringList(r.potential_company_strengths, 12, 320),
    potential_company_limitations: sanitizeStringList(r.potential_company_limitations, 10, 320),
    opportunity_relevance: sanitizeStringList(r.opportunity_relevance, 10, 320),
    validation_requirements: sanitizeStringList(r.validation_requirements, 10, 320),
    evidence_references: filterValidEvidenceIds(r.evidence_references, validEvidenceIdSet, 20),
    overall_completeness: normalizeCompletenessLevel(r.overall_completeness || r.intelligence_completeness),
    overall_confidence:
      r.overall_confidence === null ||
      r.overall_confidence === undefined ||
      String(r.overall_confidence).toLowerCase() === 'unknown'
        ? null
        : clampInt(r.overall_confidence, 1, 5)
  };
};

export const validateOurSolutionProfileOutput = (params: {
  rawProfile: any;
  validEvidenceIdSet: Set<string>;
  existingDimensions?: Record<string, any> | null;
  preserveFilledDimensions?: boolean;
}) => {
  const { rawProfile, validEvidenceIdSet, existingDimensions, preserveFilledDimensions = true } = params;
  const r = rawProfile && typeof rawProfile === 'object' ? rawProfile : {};
  const { normalizedDimensions, preservedKeys, filledKeys } =
    normalizeOwnProfileDimensionsWithPreservation(
      r,
      OUR_SOLUTION_PROFILE_DIMENSION_KEYS,
      validEvidenceIdSet,
      existingDimensions,
      preserveFilledDimensions
    );

  return {
    profile_dimensions: normalizedDimensions,
    preserved_dimension_keys: preservedKeys,
    filled_dimension_keys: filledKeys,
    customer_requirement_coverage: sanitizeStringList(r.customer_requirement_coverage, 12, 320),
    business_value_proposition: sanitizeStringList(r.business_value_proposition, 12, 320),
    potential_differentiators: sanitizeStringList(r.potential_differentiators, 12, 320),
    known_limitations: sanitizeStringList(r.known_limitations, 10, 320),
    integration_dependencies: sanitizeStringList(r.integration_dependencies, 10, 320),
    validation_requirements: sanitizeStringList(r.validation_requirements, 10, 320),
    evidence_references: filterValidEvidenceIds(r.evidence_references, validEvidenceIdSet, 20),
    overall_completeness: normalizeCompletenessLevel(r.overall_completeness || r.intelligence_completeness),
    overall_confidence:
      r.overall_confidence === null ||
      r.overall_confidence === undefined ||
      String(r.overall_confidence).toLowerCase() === 'unknown'
        ? null
        : clampInt(r.overall_confidence, 1, 5)
  };
};

export const validateCompetitiveSwotOutput = (params: {
  rawSwot: any;
  validEvidenceIdSet: Set<string>;
}) => {
  const { rawSwot, validEvidenceIdSet } = params;
  const r = rawSwot && typeof rawSwot === 'object' ? rawSwot : {};
  const rawFindings = r.swot_findings && typeof r.swot_findings === 'object' ? r.swot_findings : r;

  const normalizeItems = (arr: unknown, prefix: string): CiCompetitiveSwotFindingItem[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .slice(0, 12)
      .map((item: any, idx: number): CiCompetitiveSwotFindingItem | null => {
        if (typeof item === 'string') {
          const text = sanitizeUntrustedCiText(item, 400);
          if (!text) return null;
          return {
            id: `${prefix}-${idx + 1}`,
            title: text.slice(0, 120),
            description: text,
            assessment_level: 'Combined Company and Solution',
            related_competitor: null,
            supporting_evidence_ids: [],
            confidence_level: 3,
            validation_status: 'Unverified',
            impact_priority: 'Medium',
            action_implication: null
          };
        }
        const title = sanitizeUntrustedCiText(item?.title || item?.point || item?.summary, 180);
        const description = sanitizeUntrustedCiText(
          item?.description || item?.detail || item?.rationale || title,
          500
        );
        if (!title && !description) return null;
        const valStatus = (['Verified', 'Unverified', 'Contradicted'] as const).includes(
          item?.validation_status
        )
          ? (item.validation_status as ValidationStatus)
          : 'Unverified';
        const impactPriority = (['Critical', 'High', 'Medium', 'Low'] as const).includes(
          item?.impact_priority
        )
          ? (item.impact_priority as 'Critical' | 'High' | 'Medium' | 'Low')
          : 'High';

        return {
          id: sanitizeUntrustedCiText(item?.id || `${prefix}-${idx + 1}`, 60),
          title: title || description.slice(0, 120),
          description: description || title,
          assessment_level: normalizeSwotAssessmentLevel(item?.assessment_level),
          related_competitor: item?.related_competitor
            ? sanitizeUntrustedCiText(item.related_competitor, 140)
            : null,
          supporting_evidence_ids: filterValidEvidenceIds(
            item?.supporting_evidence_ids || item?.evidence_ids,
            validEvidenceIdSet,
            10
          ),
          confidence_level:
            item?.confidence_level === null || item?.confidence_level === undefined
              ? null
              : clampInt(item.confidence_level, 1, 5),
          validation_status: valStatus,
          impact_priority: impactPriority,
          action_implication: item?.action_implication
            ? sanitizeUntrustedCiText(item.action_implication, 300)
            : null
        };
      })
      .filter((x): x is CiCompetitiveSwotFindingItem => Boolean(x));
  };

  const strengths = normalizeItems(rawFindings?.strengths, 'SWOT-S');
  const weaknesses = normalizeItems(rawFindings?.weaknesses, 'SWOT-W');
  const opportunities = normalizeItems(rawFindings?.opportunities, 'SWOT-O');
  const threats = normalizeItems(rawFindings?.threats, 'SWOT-T');

  const rawTows =
    r.strategic_response_mapping && typeof r.strategic_response_mapping === 'object'
      ? r.strategic_response_mapping
      : {};

  const evidenceSet = new Set<string>();
  for (const bucket of [strengths, weaknesses, opportunities, threats]) {
    for (const item of bucket) {
      for (const eid of item.supporting_evidence_ids || []) {
        evidenceSet.add(eid);
      }
    }
  }
  for (const eid of filterValidEvidenceIds(r.evidence_ids || r.evidence_references, validEvidenceIdSet, 30)) {
    evidenceSet.add(eid);
  }

  return {
    analysis_completeness: normalizeCompletenessLevel(r.analysis_completeness),
    swot_findings: {
      strengths,
      weaknesses,
      opportunities,
      threats
    },
    strategic_response_mapping: {
      SO: sanitizeStringList(rawTows.SO || rawTows.so, 8, 350),
      WO: sanitizeStringList(rawTows.WO || rawTows.wo, 8, 350),
      ST: sanitizeStringList(rawTows.ST || rawTows.st, 8, 350),
      WT: sanitizeStringList(rawTows.WT || rawTows.wt, 8, 350)
    },
    priority_findings: sanitizeStringList(r.priority_findings, 10, 350),
    critical_information_gaps: sanitizeStringList(r.critical_information_gaps, 10, 350),
    overall_competitive_assessment: sanitizeUntrustedCiText(
      r.overall_competitive_assessment,
      1000
    ),
    analytical_limitations: sanitizeStringList(r.analytical_limitations, 8, 350),
    evidence_ids: Array.from(evidenceSet)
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

  const overview = sanitizeUntrustedCiText(r.competitor_overview || r.executive_summary, 900);
  const threatSummary = sanitizeUntrustedCiText(r.threat_summary, 500);
  const compStrengths = sanitizeStringList(r.competitor_strengths, 10, 320);
  const compVulns = sanitizeStringList(
    r.competitor_vulnerabilities || r.competitor_weaknesses,
    10,
    320
  );

  const rawPositioning =
    r.competitive_positioning && typeof r.competitive_positioning === 'object'
      ? r.competitive_positioning
      : {};
  const companyAdvantages = sanitizeStringList(
    rawPositioning.company_level_advantages || r.company_level_advantages,
    8,
    320
  );
  const solutionAdvantages = sanitizeStringList(
    rawPositioning.solution_level_advantages || r.solution_level_advantages,
    8,
    320
  );
  const combinedAdvantages = sanitizeStringList(
    rawPositioning.combined_advantages ||
      r.combined_advantages ||
      r.our_competitive_advantages ||
      r.where_we_win,
    10,
    320
  );

  const ourAdvantages =
    sanitizeStringList(r.our_competitive_advantages || r.where_we_win, 10, 320);
  const effectiveAdvantages =
    ourAdvantages.length > 0
      ? ourAdvantages
      : Array.from(new Set([...companyAdvantages, ...solutionAdvantages, ...combinedAdvantages])).slice(
          0,
          10
        );

  const whereVulnerable = sanitizeStringList(
    r.where_we_are_vulnerable || r.our_vulnerabilities,
    8,
    320
  );
  const trapQuestions = sanitizeStringList(r.trap_questions || r.landmines_to_set, 8, 320);
  const proofPoints = sanitizeStringList(r.proof_points || r.proof_points_required, 10, 350);

  return {
    competitor_id: competitor.id,
    competitor_name: competitor.competitor_name,
    competitor_type: competitor.competitor_type,
    battlecard_title:
      sanitizeUntrustedCiText(r.battlecard_title, 200) ||
      `Battlecard: ${competitor.competitor_name}`,
    competitor_overview: overview,
    executive_summary: sanitizeUntrustedCiText(r.executive_summary, 900) || overview || threatSummary,
    why_customer_considers_them: sanitizeUntrustedCiText(r.why_customer_considers_them, 600),
    threat_summary: threatSummary,
    competitor_strengths: compStrengths,
    competitor_vulnerabilities: compVulns,
    competitor_weaknesses: compVulns,
    our_competitive_advantages: effectiveAdvantages,
    where_we_win: effectiveAdvantages,
    where_we_are_vulnerable: whereVulnerable,
    competitive_positioning: {
      company_level_advantages: companyAdvantages,
      solution_level_advantages: solutionAdvantages,
      combined_advantages: combinedAdvantages.length > 0 ? combinedAdvantages : effectiveAdvantages
    },
    swot_based_responses: sanitizeStringList(r.swot_based_responses, 8, 350),
    evidence_requirements: sanitizeStringList(r.evidence_requirements, 8, 320),
    validation_requirements: sanitizeStringList(r.validation_requirements, 8, 320),
    likely_competitor_arguments: sanitizeStringList(r.likely_competitor_arguments, 10, 350),
    recommended_counterarguments: sanitizeStringList(r.recommended_counterarguments, 10, 400),
    customer_facing_messages: sanitizeStringList(r.customer_facing_messages, 8, 350),
    discovery_questions: sanitizeStringList(r.discovery_questions, 10, 320),
    trap_questions: trapQuestions,
    landmines_to_set: trapQuestions,
    proof_points: proofPoints,
    proof_points_required: proofPoints,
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

  const posRaw = r.competitive_positioning;
  const competitive_positioning_text =
    typeof posRaw === 'string'
      ? sanitizeUntrustedCiText(posRaw, 900)
      : sanitizeUntrustedCiText(
          posRaw?.summary ||
            [
              ...(Array.isArray(posRaw?.company_level_positioning)
                ? posRaw.company_level_positioning
                : []),
              ...(Array.isArray(posRaw?.solution_level_positioning)
                ? posRaw.solution_level_positioning
                : []),
              ...(Array.isArray(posRaw?.combined_positioning) ? posRaw.combined_positioning : [])
            ].join(' | '),
          900
        );

  const competitive_positioning_breakdown =
    posRaw && typeof posRaw === 'object'
      ? {
          company_level_positioning: sanitizeStringList(posRaw.company_level_positioning, 8, 320),
          solution_level_positioning: sanitizeStringList(posRaw.solution_level_positioning, 8, 320),
          combined_positioning: sanitizeStringList(posRaw.combined_positioning, 8, 320)
        }
      : {
          company_level_positioning: sanitizeStringList(r.company_level_positioning, 8, 320),
          solution_level_positioning: sanitizeStringList(r.solution_level_positioning, 8, 320),
          combined_positioning: sanitizeStringList(r.combined_positioning, 8, 320)
        };

  return {
    competitive_win_strategy_summary: sanitizeUntrustedCiText(
      r.competitive_win_strategy_summary || r.executive_win_thesis,
      1000
    ),
    competitive_situation: sanitizeUntrustedCiText(
      r.competitive_situation || r.competitive_situation_summary,
      900
    ),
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
    competitive_positioning: competitive_positioning_text,
    competitive_positioning_breakdown,
    competitive_response_strategies: sanitizeStringList(
      r.competitive_response_strategies,
      10,
      400
    ),
    weakness_mitigation: sanitizeStringList(r.weakness_mitigation, 8, 350),
    commercial_strategy: sanitizeUntrustedCiText(r.commercial_strategy, 600),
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
