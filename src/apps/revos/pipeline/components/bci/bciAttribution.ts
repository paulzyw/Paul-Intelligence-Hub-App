import {
  BciAuthoritativeFinancialSummary,
  BciBvaDimensionResult,
  BciBvaSummary,
  BciExtractedIntelligence,
  BciProvenanceSummary,
  PipelineAction,
  PipelineAssessment,
  PipelineBusinessCaseSnapshotRecord,
  PipelineEvidence,
  PipelineSWOTResult,
  PipelineStrategy,
  PipelineWinningStrategy
} from '../../../types/pipeline';

export type BciSourceAttributionType =
  | 'PA Evidence'
  | 'VE Business Case'
  | 'PA Evidence + VE Business Case';

export type BciClaimReliabilityType =
  | 'Evidence-Backed'
  | 'Assumption'
  | 'Hypothesis';

export interface BciVeReferenceEntry {
  refId: string;
  category:
    | 'Business Problem'
    | 'Value Driver'
    | 'Business Benefit'
    | 'Financial Metric'
    | 'BVA Dimension';
  label: string;
  detail?: string;
  epistemicStatus?: string;
  keywords: string[];
}

export interface ResolvedAssessmentBciState {
  bciActive: boolean;
  reasoningMode: 'standard' | 'business_case_enhanced';
  provenance: BciProvenanceSummary | null;
  bvaSummary: BciBvaSummary | null;
  bciSnapshot: PipelineBusinessCaseSnapshotRecord | null;
  authoritativeFinancials: BciAuthoritativeFinancialSummary | null;
  veReferencesCatalog: BciVeReferenceEntry[];
  isUnapprovedBusinessCase: boolean;
}

export interface BciItemAttribution {
  sourceType: BciSourceAttributionType;
  claimReliability: BciClaimReliabilityType;
  veReferences: BciVeReferenceEntry[];
  paEvidenceIds: string[];
  bvaDimensionIds: string[];
  rationale: string;
}

function normalizeTokenList(text: string): string[] {
  return Array.from(
    new Set(
      String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9_-\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 4 && !STOP_WORDS.has(t))
    )
  );
}

const STOP_WORDS = new Set([
  'this',
  'that',
  'with',
  'from',
  'have',
  'will',
  'your',
  'their',
  'there',
  'about',
  'which',
  'when',
  'where',
  'into',
  'through',
  'across',
  'based',
  'using',
  'during',
  'within',
  'business',
  'customer',
  'solution',
  'pipeline',
  'opportunity',
  'assessment',
  'evidence',
  'strategy',
  'strategic',
  'value'
]);

const VE_DOMAIN_MARKERS = [
  'business case',
  'value engineering',
  'roi',
  'npv',
  'irr',
  'payback',
  'tco',
  'total cost of ownership',
  'value driver',
  'quantified benefit',
  'financial case',
  'cost savings',
  'benefit realization',
  'value realization',
  'bva-'
];

export function getBvaDimensionRefs(dim: BciBvaDimensionResult): {
  veRefs: string[];
  paEvidenceRefs: string[];
  allRefs: string[];
} {
  const combined = Array.from(
    new Set([
      ...(Array.isArray(dim.evidence_references) ? dim.evidence_references : []),
      ...(Array.isArray(dim.supporting_evidence_ids) ? dim.supporting_evidence_ids : []),
      ...(Array.isArray(dim.ve_reference_ids) ? dim.ve_reference_ids : [])
    ])
  ).filter(Boolean);

  const explicitVe = new Set(Array.isArray(dim.ve_reference_ids) ? dim.ve_reference_ids : []);
  const explicitPa = new Set(
    Array.isArray(dim.supporting_evidence_ids) ? dim.supporting_evidence_ids : []
  );

  const veRefs: string[] = [];
  const paEvidenceRefs: string[] = [];

  for (const ref of combined) {
    const upper = ref.toUpperCase();
    const looksPa =
      explicitPa.has(ref) ||
      /^EV[_-]/i.test(upper) ||
      /^EVI[_-]/i.test(upper) ||
      /^PA[1-8]/.test(upper);
    const looksVe =
      explicitVe.has(ref) ||
      !looksPa ||
      /^(PRB|VD|BEN|VE|BC|BVA|RUN)[_-]/i.test(upper);

    if (looksPa) paEvidenceRefs.push(ref);
    else if (looksVe) veRefs.push(ref);
  }

  return { veRefs, paEvidenceRefs, allRefs: combined };
}

function buildVeReferenceCatalog(
  intel: BciExtractedIntelligence | null | undefined,
  bvaSummary: BciBvaSummary | null | undefined,
  financials: BciAuthoritativeFinancialSummary | null | undefined
): BciVeReferenceEntry[] {
  const catalog: BciVeReferenceEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (entry: BciVeReferenceEntry) => {
    if (!entry.refId || seen.has(entry.refId)) return;
    seen.add(entry.refId);
    catalog.push(entry);
  };

  if (Array.isArray(intel?.business_problems)) {
    for (const p of intel.business_problems) {
      const refId = String(p.problem_id || '').trim() || `VE-PROB-${catalog.length + 1}`;
      pushEntry({
        refId,
        category: 'Business Problem',
        label: p.description,
        detail: Array.isArray(p.root_causes) ? p.root_causes.join(' · ') : undefined,
        epistemicStatus: p.epistemic_classification || p.validation_status,
        keywords: normalizeTokenList(
          `${p.description} ${Array.isArray(p.root_causes) ? p.root_causes.join(' ') : ''}`
        )
      });
    }
  }

  if (Array.isArray(intel?.value_drivers)) {
    for (const vd of intel.value_drivers) {
      const refId = String(vd.value_driver_id || '').trim() || `VE-VD-${catalog.length + 1}`;
      pushEntry({
        refId,
        category: 'Value Driver',
        label: vd.name,
        detail: vd.description || (Array.isArray(vd.expected_improvements) ? vd.expected_improvements.join(' · ') : undefined),
        epistemicStatus: vd.epistemic_classification,
        keywords: normalizeTokenList(
          `${vd.name} ${vd.description || ''} ${Array.isArray(vd.expected_improvements) ? vd.expected_improvements.join(' ') : ''}`
        )
      });
    }
  }

  if (Array.isArray(intel?.business_benefits)) {
    for (const b of intel.business_benefits) {
      const refId = String(b.benefit_id || '').trim() || `VE-BEN-${catalog.length + 1}`;
      pushEntry({
        refId,
        category: 'Business Benefit',
        label: b.description || b.benefit_type,
        detail: b.benefit_type,
        epistemicStatus: b.epistemic_classification || b.validation_status,
        keywords: normalizeTokenList(`${b.description} ${b.benefit_type || ''}`)
      });
    }
  }

  if (financials && financials.calculation_status === 'valid') {
    pushEntry({
      refId: financials.calculation_run_id || 'VE-FIN-RUN',
      category: 'Financial Metric',
      label: `Authoritative VE Financial Run (ROI ${financials.roi ?? 'N/A'}%, Payback ${financials.payback_period ?? 'N/A'} mos)`,
      detail: `Currency: ${financials.currency || 'USD'}`,
      epistemicStatus: 'calculated_model_result',
      keywords: ['roi', 'npv', 'irr', 'payback', 'tco', 'financial', 'benefits', 'investment']
    });
  }

  if (Array.isArray(bvaSummary?.dimensions)) {
    for (const dim of bvaSummary.dimensions) {
      const { veRefs } = getBvaDimensionRefs(dim);
      for (const r of veRefs) {
        if (!seen.has(r)) {
          pushEntry({
            refId: r,
            category: 'BVA Dimension',
            label: `${dim.dimension_id}: ${dim.dimension_name}`,
            detail: dim.finding,
            keywords: normalizeTokenList(`${dim.dimension_name} ${dim.finding}`)
          });
        }
      }
    }
  }

  return catalog;
}

/**
 * Resolves whether the current assessment snapshot ran in Business Case-Enhanced Mode.
 * Strictly returns bciActive: false when the assessment used Standard Mode so ZERO
 * BVA, source attribution, or Business Case provenance leaks into Standard Mode results.
 */
export function resolveAssessmentBciState(params: {
  assessment?: Partial<PipelineAssessment> | null;
  bciSnapshot?: PipelineBusinessCaseSnapshotRecord | null;
  bciSnapshots?: PipelineBusinessCaseSnapshotRecord[];
}): ResolvedAssessmentBciState {
  const { assessment, bciSnapshot, bciSnapshots = [] } = params;
  const raw = ((assessment?.raw_reasoning_output || {}) as Record<string, any>) || {};

  const matchedSnapshot =
    bciSnapshot ||
    (assessment?.assessment_id
      ? bciSnapshots.find((s) => String(s.assessment_id) === String(assessment.assessment_id)) || null
      : null);

  const explicitMode =
    assessment?.reasoning_mode ||
    (raw.reasoning_mode as string | undefined) ||
    (matchedSnapshot?.reasoning_mode as string | undefined);

  const explicitBcUsed =
    typeof assessment?.business_case_used === 'boolean'
      ? assessment.business_case_used
      : typeof raw.business_case_used === 'boolean'
        ? raw.business_case_used
        : undefined;

  const isEnhanced =
    explicitMode === 'business_case_enhanced' ||
    explicitBcUsed === true ||
    (explicitMode !== 'standard' &&
      explicitBcUsed !== false &&
      Boolean(matchedSnapshot && matchedSnapshot.reasoning_mode === 'business_case_enhanced'));

  if (!isEnhanced) {
    return {
      bciActive: false,
      reasoningMode: 'standard',
      provenance: null,
      bvaSummary: null,
      bciSnapshot: null,
      authoritativeFinancials: null,
      veReferencesCatalog: [],
      isUnapprovedBusinessCase: false
    };
  }

  const provenance: BciProvenanceSummary | null =
    (assessment?.business_case_provenance &&
    Object.keys(assessment.business_case_provenance).length > 0
      ? assessment.business_case_provenance
      : null) ||
    (raw.business_case_provenance && Object.keys(raw.business_case_provenance).length > 0
      ? (raw.business_case_provenance as BciProvenanceSummary)
      : null) ||
    matchedSnapshot?.provenance_summary ||
    (matchedSnapshot
      ? {
          snapshot_id: matchedSnapshot.id,
          reasoning_mode: 'business_case_enhanced',
          business_case_used: true,
          ve_project_id: matchedSnapshot.ve_project_id,
          ve_business_case_id: matchedSnapshot.ve_business_case_id,
          business_case_name: matchedSnapshot.business_case_name,
          ve_business_case_version_id: matchedSnapshot.ve_business_case_version_id,
          ve_business_case_version_number: matchedSnapshot.ve_business_case_version_number,
          business_case_status: matchedSnapshot.business_case_status,
          ve_calculation_run_id: matchedSnapshot.ve_calculation_run_id,
          prompt_module_version: matchedSnapshot.prompt_module_version,
          source_fingerprint: matchedSnapshot.source_fingerprint,
          captured_at: matchedSnapshot.captured_at
        }
      : null);

  const rawBva: BciBvaSummary | null =
    assessment?.bva_summary ||
    (raw.bva_summary as BciBvaSummary | undefined) ||
    provenance?.bva_summary ||
    (Array.isArray(matchedSnapshot?.bva_findings) && matchedSnapshot.bva_findings.length > 0
      ? {
          overall_alignment_summary: '',
          alignment_confidence: 'medium',
          key_value_strengths: [],
          key_value_weaknesses: [],
          critical_validation_requirements: [],
          evidence_conflicts: [],
          dimensions: matchedSnapshot.bva_findings
        }
      : null);

  const authoritativeFinancials: BciAuthoritativeFinancialSummary | null =
    rawBva?.authoritative_financial_summary ||
    provenance?.authoritative_financial_summary ||
    matchedSnapshot?.intelligence_payload?.financial_summary ||
    null;

  const bcStatus = String(
    provenance?.business_case_status ||
      matchedSnapshot?.business_case_status ||
      matchedSnapshot?.intelligence_payload?.business_case_status ||
      ''
  )
    .trim()
    .toLowerCase();

  const isUnapprovedBusinessCase =
    bcStatus === 'draft' || bcStatus === 'in_review' || Boolean(provenance?.reliability_warning);

  const veReferencesCatalog = buildVeReferenceCatalog(
    matchedSnapshot?.intelligence_payload || null,
    rawBva,
    authoritativeFinancials
  );

  return {
    bciActive: true,
    reasoningMode: 'business_case_enhanced',
    provenance,
    bvaSummary: rawBva,
    bciSnapshot: matchedSnapshot,
    authoritativeFinancials,
    veReferencesCatalog,
    isUnapprovedBusinessCase
  };
}

function matchVeReferencesForText(
  text: string,
  explicitIds: string[],
  ctx: ResolvedAssessmentBciState
): {
  matchedEntries: BciVeReferenceEntry[];
  matchedBvaDimensions: string[];
  hasVeSignal: boolean;
} {
  const lower = String(text || '').toLowerCase();
  const matchedEntries: BciVeReferenceEntry[] = [];
  const seenIds = new Set<string>();
  const explicitSet = new Set(explicitIds.map((id) => String(id).trim()).filter(Boolean));

  for (const entry of ctx.veReferencesCatalog) {
    const idMatched =
      explicitSet.has(entry.refId) || lower.includes(entry.refId.toLowerCase());
    let kwHits = 0;
    if (!idMatched && entry.keywords.length > 0) {
      for (const kw of entry.keywords) {
        if (lower.includes(kw)) kwHits++;
      }
    }
    if (idMatched || kwHits >= 2) {
      if (!seenIds.has(entry.refId)) {
        seenIds.add(entry.refId);
        matchedEntries.push(entry);
      }
    }
  }

  for (const eid of explicitIds) {
    const cleanId = String(eid || '').trim();
    if (!cleanId || seenIds.has(cleanId)) continue;
    if (/^(PRB|VD|BEN|VE|BC|BVA|RUN)[_-]/i.test(cleanId)) {
      seenIds.add(cleanId);
      matchedEntries.push({
        refId: cleanId,
        category: 'BVA Dimension',
        label: cleanId,
        keywords: []
      });
    }
  }

  const matchedBvaDimensions: string[] = [];
  if (Array.isArray(ctx.bvaSummary?.dimensions)) {
    const tokens = normalizeTokenList(text);
    for (const dim of ctx.bvaSummary.dimensions) {
      const { allRefs } = getBvaDimensionRefs(dim);
      const refOverlap = allRefs.some((r) => explicitSet.has(r) || lower.includes(r.toLowerCase()));
      const dimTokens = normalizeTokenList(
        `${dim.dimension_name} ${dim.finding} ${(dim.strengths || []).join(' ')} ${(dim.weaknesses || []).join(' ')}`
      );
      const overlapCount = tokens.filter((t) => dimTokens.includes(t)).length;
      if (refOverlap || overlapCount >= 3 || lower.includes(dim.dimension_id.toLowerCase())) {
        matchedBvaDimensions.push(dim.dimension_id);
      }
    }
  }

  const hasDomainMarker = VE_DOMAIN_MARKERS.some((marker) => lower.includes(marker));
  const hasVeSignal =
    matchedEntries.length > 0 || matchedBvaDimensions.length > 0 || hasDomainMarker;

  return { matchedEntries, matchedBvaDimensions, hasVeSignal };
}

function resolveAttributionCore(params: {
  text: string;
  explicitSource?: string;
  explicitReliability?: string;
  explicitVeRefs?: string[];
  explicitBvaDims?: string[];
  paEvidenceIds: string[];
  evidenceList: PipelineEvidence[];
  isContradictedOrGap?: boolean;
  hasCustomerConfirmedOverride?: boolean;
  ctx: ResolvedAssessmentBciState;
}): BciItemAttribution {
  const {
    text,
    explicitSource,
    explicitReliability,
    explicitVeRefs = [],
    explicitBvaDims = [],
    paEvidenceIds,
    evidenceList,
    isContradictedOrGap = false,
    hasCustomerConfirmedOverride = false,
    ctx
  } = params;

  const evById = new Map<string, PipelineEvidence>();
  for (const ev of evidenceList) {
    if (ev.evidence_instance_id) evById.set(ev.evidence_instance_id, ev);
    if (ev.evidence_object_id) evById.set(ev.evidence_object_id, ev);
  }

  const cleanPaIds = paEvidenceIds.filter((id) => {
    const clean = String(id || '').trim();
    return clean && !/^(PRB|VD|BEN|VE|BC|BVA)[_-]/i.test(clean);
  });

  const matchedPaRows = cleanPaIds.map((id) => evById.get(id)).filter(Boolean) as PipelineEvidence[];
  const hasPaEvidence = cleanPaIds.length > 0;
  const hasCustomerConfirmedPa =
    hasCustomerConfirmedOverride ||
    matchedPaRows.some(
      (ev) =>
        Boolean(ev.customer_confirmed) ||
        String(ev.verification_status || '').toUpperCase() === 'VERIFIED' ||
        Number(ev.evidence_confidence ?? 0) >= 85
    );

  const veMatch = matchVeReferencesForText(
    text,
    [...explicitVeRefs, ...paEvidenceIds],
    ctx
  );
  const bvaDims = Array.from(new Set([...explicitBvaDims, ...veMatch.matchedBvaDimensions]));

  let sourceType: BciSourceAttributionType = 'PA Evidence';
  if (
    explicitSource === 'PA Evidence' ||
    explicitSource === 'VE Business Case' ||
    explicitSource === 'PA Evidence + VE Business Case'
  ) {
    sourceType = explicitSource;
  } else if (hasPaEvidence && veMatch.hasVeSignal) {
    sourceType = 'PA Evidence + VE Business Case';
  } else if (veMatch.hasVeSignal) {
    sourceType = 'VE Business Case';
  } else {
    sourceType = 'PA Evidence';
  }

  let claimReliability: BciClaimReliabilityType = 'Assumption';
  if (
    explicitReliability === 'Evidence-Backed' ||
    explicitReliability === 'Assumption' ||
    explicitReliability === 'Hypothesis'
  ) {
    claimReliability = explicitReliability;
  } else {
    const hitsConflict =
      isContradictedOrGap ||
      (ctx.bvaSummary?.evidence_conflicts || []).some((c) => {
        const cTokens = normalizeTokenList(c);
        const itemTokens = normalizeTokenList(text);
        return itemTokens.filter((t) => cTokens.includes(t)).length >= 2;
      });
    const hasValidatedVe = veMatch.matchedEntries.some((entry) => {
      const ep = String(entry.epistemicStatus || '').toLowerCase();
      return ep === 'customer_validated' || ep === 'calculated_model_result';
    });

    if (hitsConflict || (!hasPaEvidence && !veMatch.hasVeSignal)) {
      claimReliability = 'Hypothesis';
    } else if (
      (hasCustomerConfirmedPa || (hasValidatedVe && !ctx.isUnapprovedBusinessCase)) &&
      !ctx.isUnapprovedBusinessCase
    ) {
      claimReliability = 'Evidence-Backed';
    } else if (hasCustomerConfirmedPa && sourceType === 'PA Evidence') {
      claimReliability = 'Evidence-Backed';
    } else if (hasPaEvidence || veMatch.hasVeSignal) {
      claimReliability = 'Assumption';
    } else {
      claimReliability = 'Hypothesis';
    }
  }

  const bcLabel = ctx.provenance?.business_case_name || 'Linked Business Case';
  const rationaleParts: string[] = [];
  if (sourceType === 'PA Evidence + VE Business Case') {
    rationaleParts.push(
      `Cross-sourced from ${cleanPaIds.length || 1} PA evidence record(s) and "${bcLabel}".`
    );
  } else if (sourceType === 'VE Business Case') {
    rationaleParts.push(`Derived from VE Business Case "${bcLabel}" intelligence.`);
  } else {
    rationaleParts.push(
      hasPaEvidence
        ? `Grounded in ${cleanPaIds.length} Pipeline Assessment evidence record(s).`
        : 'Evaluated from Pipeline Assessment factor baseline (no direct VE reference matched).'
    );
  }

  if (claimReliability === 'Evidence-Backed') {
    rationaleParts.push('Backed by customer-confirmed or authoritative approved validation.');
  } else if (claimReliability === 'Assumption') {
    rationaleParts.push(
      ctx.isUnapprovedBusinessCase
        ? 'Contains unapproved/review Business Case inputs or seller assumptions requiring validation.'
        : 'Supported by modeled assumptions or unconfirmed inputs pending customer sign-off.'
    );
  } else {
    rationaleParts.push('Requires customer discovery or resolution of conflicting evidence.');
  }

  return {
    sourceType,
    claimReliability,
    veReferences: veMatch.matchedEntries,
    paEvidenceIds: cleanPaIds,
    bvaDimensionIds: bvaDims,
    rationale: rationaleParts.join(' ')
  };
}

export function classifySwotBciAttribution(
  factor: PipelineSWOTResult,
  ctx: ResolvedAssessmentBciState | null | undefined,
  evidenceList: PipelineEvidence[] = []
): BciItemAttribution | null {
  if (!ctx || !ctx.bciActive) return null;

  const paIds = factor.supporting_evidence_ids || [];
  const isWeakOrHypothesis =
    factor.assessment_state === 'INSUFFICIENT_EVIDENCE' ||
    factor.assessment_state === 'CONTRADICTED';

  return resolveAttributionCore({
    text: `${factor.factor_id} ${factor.factor_name} ${factor.evaluation_rationale || ''}`,
    explicitSource: factor.source_attribution,
    explicitReliability: factor.claim_reliability,
    explicitVeRefs: factor.ve_reference_ids,
    paEvidenceIds: paIds,
    evidenceList,
    isContradictedOrGap: isWeakOrHypothesis,
    hasCustomerConfirmedOverride:
      factor.assessment_state === 'EVALUATED' && factor.evidence_confidence >= 4,
    ctx
  });
}

export function classifyTowsBciAttribution(
  strategy: PipelineStrategy,
  ctx: ResolvedAssessmentBciState | null | undefined,
  evidenceList: PipelineEvidence[] = []
): BciItemAttribution | null {
  if (!ctx || !ctx.bciActive) return null;

  return resolveAttributionCore({
    text: `${strategy.strategy_id} ${strategy.strategic_objective} ${strategy.strategic_rationale} ${strategy.expected_impact}`,
    explicitSource: strategy.source_attribution,
    explicitReliability: strategy.claim_reliability,
    explicitVeRefs: strategy.ve_reference_ids,
    paEvidenceIds: strategy.supporting_evidence_ids || [],
    evidenceList,
    ctx
  });
}

export function classifyActionBciAttribution(
  action: PipelineAction,
  ctx: ResolvedAssessmentBciState | null | undefined,
  evidenceList: PipelineEvidence[] = []
): BciItemAttribution | null {
  if (!ctx || !ctx.bciActive) return null;

  return resolveAttributionCore({
    text: `${action.action_id} ${action.action_description} ${action.strategic_objective || ''}`,
    explicitSource: action.source_attribution,
    explicitReliability: action.claim_reliability,
    explicitVeRefs: action.ve_reference_ids,
    paEvidenceIds: [],
    evidenceList,
    ctx
  });
}

export function classifyWinningStrategyBciAttribution(
  ws: PipelineWinningStrategy,
  ctx: ResolvedAssessmentBciState | null | undefined,
  evidenceList: PipelineEvidence[] = []
): BciItemAttribution | null {
  if (!ctx || !ctx.bciActive) return null;

  const paIds = (ws.supporting_evidence || []).map((e) => e.evidence_object_id).filter(Boolean);
  const fullText = [
    ws.title,
    ws.strategic_objective,
    ws.strategic_rationale,
    ws.condition_to_change,
    ws.why_condition_important,
    ws.expected_impact,
    ws.probability_and_quality_influence,
    ws.causal_chain?.evidence_and_business_implication || '',
    ws.causal_chain?.expected_evidence_of_improvement || ''
  ].join(' ');

  return resolveAttributionCore({
    text: fullText,
    explicitSource: ws.source_attribution,
    explicitReliability: ws.claim_reliability,
    explicitVeRefs: ws.ve_reference_ids,
    explicitBvaDims: ws.bva_dimension_ids,
    paEvidenceIds: paIds,
    evidenceList,
    ctx
  });
}
