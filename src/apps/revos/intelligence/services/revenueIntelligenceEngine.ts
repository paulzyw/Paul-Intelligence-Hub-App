import {
  RIAnalyticalReadinessStatus,
  RIAnalysisConfigInput,
  RIAnalysisFilters,
  RIAnalysisRun,
  RIAnalysisRunListItem,
  RICurrencyTotal,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIDomainId,
  RIDomainReadinessInfo,
  RIEvidenceRegistryItem,
  RIMaturityDimensionScore,
  RIMaturityLevel,
  RIValidationReport,
  RIVersionCompatibilityStatus
} from '../types/revenueIntelligence.types';

export const ALL_RI_DOMAINS: RIDomainId[] = [
  'strategic',
  'qualification',
  'pipeline',
  'outcomes',
  'cross_engine'
];

export const RI_DOMAIN_LABELS: Record<RIDomainId, string> = {
  strategic: 'Strategic Effectiveness (GTMOS)',
  qualification: 'Qualification Intelligence (MQL / SQL / OQ)',
  pipeline: 'Pipeline Intelligence (PADF & Execution)',
  outcomes: 'Revenue Outcomes (Closed Won / Lost)',
  cross_engine: 'Cross-Engine Alignment & Traceability'
};

export const RI_VERSIONS = {
  prompt_architecture_version: 'RI_PA_2.0',
  reasoning_strategy_version: 'RI_RS_2.0',
  master_prompt_version: 'RI_MASTER_2.0',
  schema_version: '2.0',
  maturity_version: '2.0',
  default_model_id: 'gemini-3.1-flash-lite'
} as const;

export function classifyMaturityLevel(score: number): RIMaturityLevel {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  if (clamped >= 80) return 'Mature';
  if (clamped >= 60) return 'Established';
  if (clamped >= 35) return 'Developing';
  return 'Initial';
}

import type {
  RIClientCanvasContext,
  RIIsolatedPipelineCardEdit
} from '../types/revenueIntelligence.types';

const PIPELINE_STAGE_SET = new Set<string>([
  'Qualification',
  'Discovery',
  'Solution Development',
  'Proposal',
  'Evaluation',
  'Negotiation',
  'Commit',
  'Closed Won',
  'Closed Lost'
]);

export function isCreatedOpportunitySource(params: {
  opportunity?: any;
  handoverDetail?: any;
  formRecord?: any;
}): boolean {
  const { opportunity, handoverDetail, formRecord } = params;
  if (!opportunity && !handoverDetail && !formRecord) return false;

  const oppMeta = (opportunity?.metadata as Record<string, any> | undefined) || {};
  const padifPkg = (handoverDetail?.padif_package as Record<string, any> | undefined) || {};

  if (
    opportunity?.source_system === 'RevOS_Pipeline_Direct_Creation' ||
    oppMeta.creation_origin === 'RevOS_Pipeline_Direct_Creation' ||
    handoverDetail?.source_module === 'RevOS_Pipeline_Direct_Creation' ||
    handoverDetail?.handover_lifecycle_state === 'CREATED' ||
    handoverDetail?.framework_version === 'DIRECT_CREATION_v1.0' ||
    String(padifPkg.source || '').trim().toLowerCase() === 'created' ||
    (String(opportunity?.pipeline_id || '').startsWith('PIPE_DIRECT_') &&
      !opportunity?.opportunity_id &&
      !opportunity?.lead_id)
  ) {
    return true;
  }

  const rawCandidates = [
    opportunity?.source,
    oppMeta.source,
    handoverDetail?.source,
    formRecord?.source
  ];
  return rawCandidates.some((val) => String(val || '').trim().toLowerCase() === 'created');
}

export function resolveOpportunitySourceCategory(params: {
  opportunity?: any;
  handoverDetail?: any;
  formRecord?: any;
}): 'Created' | 'Inherited' | '' {
  if (isCreatedOpportunitySource(params)) {
    return 'Created';
  }
  const { opportunity, handoverDetail, formRecord } = params;
  const oppMeta = (opportunity?.metadata as Record<string, any> | undefined) || {};
  const rawSource = String(
    opportunity?.source ||
      oppMeta.source ||
      handoverDetail?.source ||
      formRecord?.source ||
      ''
  )
    .trim()
    .toLowerCase();

  if (
    rawSource === 'inherited' ||
    Boolean(opportunity?.opportunity_id) ||
    Boolean(opportunity?.lead_id) ||
    opportunity?.source_system === 'RevOS_Opportunity_Qualification' ||
    Boolean(oppMeta.upstream_source)
  ) {
    return 'Inherited';
  }
  return '';
}

export function isSyntheticShadowPipelineOpportunity(opp?: any): boolean {
  if (!opp || isCreatedOpportunitySource({ opportunity: opp })) return false;

  const oppId = String(opp.opportunity_id || '').trim();
  const leadId = String(opp.lead_id || '').trim();
  const pipeId = String(opp.pipeline_id || '').trim();
  const pointsToPipelineId =
    oppId.startsWith('PIPE_') ||
    leadId.startsWith('PIPE_') ||
    pipeId.startsWith('PIPE_PIPEDIRE_');

  if (!pointsToPipelineId) return false;

  const isDirectPipelinePointer =
    oppId.startsWith('PIPE_DIRECT_') ||
    leadId.startsWith('PIPE_DIRECT_') ||
    pipeId.startsWith('PIPE_PIPEDIRE_');

  const isSyntheticFallbackCopy =
    String(opp.customer_name || '').trim() === 'Enterprise Customer' &&
    String(opp.opportunity_name || '').trim() === 'Enterprise Customer Opportunity' &&
    opp.source_system === 'RevOS_Opportunity_Qualification';

  return isDirectPipelinePointer || isSyntheticFallbackCopy;
}

export function normalizePipelineStage(
  pipeStage?: string,
  lifecycleStatus?: string,
  formStage?: string,
  descStage?: string
): string {
  if (lifecycleStatus === 'CLOSED_WON' || pipeStage === 'Closed Won') return 'Closed Won';
  if (lifecycleStatus === 'CLOSED_LOST' || pipeStage === 'Closed Lost') return 'Closed Lost';
  if (pipeStage && PIPELINE_STAGE_SET.has(pipeStage)) return pipeStage;
  if (pipeStage === 'Proposal & Negotiation') return 'Proposal';
  if (formStage && PIPELINE_STAGE_SET.has(formStage)) return formStage;
  if (descStage && PIPELINE_STAGE_SET.has(descStage)) return descStage;
  if (pipeStage === 'Discovery & Solutioning') return 'Discovery';
  return 'Qualification';
}

export function resolveCanvasColumn(item: {
  pipeline_stage: string;
  pipeline_opp?: { lifecycle_status?: string | null } | null;
}): 'Initial Pipeline' | 'Proposal/Evaluation' | 'Negotiation/Commit' | 'Closed' {
  const stage = item.pipeline_stage;
  const lifecycle = item.pipeline_opp?.lifecycle_status;
  if (
    lifecycle === 'CLOSED_WON' ||
    lifecycle === 'CLOSED_LOST' ||
    stage === 'Closed Won' ||
    stage === 'Closed Lost'
  ) {
    return 'Closed';
  }
  if (stage === 'Negotiation' || stage === 'Commit') return 'Negotiation/Commit';
  if (stage === 'Proposal' || stage === 'Evaluation') return 'Proposal/Evaluation';
  return 'Initial Pipeline';
}

export function isCreatedOpportunityReadyForCanvas(
  opp: { latest_assessment?: any },
  handoverRow?: {
    summary_status?: string | null;
    initial_opportunity_context_summary?: any;
    padif_package?: any;
  } | null
): boolean {
  if (opp?.latest_assessment) return true;
  if (!handoverRow) return true;
  if (handoverRow.summary_status === 'READY') return true;
  if (
    handoverRow.initial_opportunity_context_summary?.summary_sections ||
    handoverRow.padif_package?.initial_opportunity_context_summary?.summary_sections
  ) {
    return true;
  }
  if (
    handoverRow.summary_status === 'NOT_GENERATED' ||
    handoverRow.summary_status === 'GENERATING' ||
    handoverRow.summary_status === 'FAILED'
  ) {
    return false;
  }
  return true;
}

export function normalizeOriginCategory(opp: {
  source?: string | null;
  source_system?: string | null;
  pipeline_id?: string | null;
  opportunity_id?: string | null;
  lead_id?: string | null;
  metadata?: Record<string, any> | null;
}): 'Derived' | 'Direct-Created' {
  const category = resolveOpportunitySourceCategory({ opportunity: opp });
  return category === 'Created' ? 'Direct-Created' : 'Derived';
}

export function formatCurrencyAmount(amount: number | null | undefined, currency = 'USD'): string {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) return '--';
  const num = Number(amount);
  const code = String(currency || 'USD').trim().toUpperCase();
  const abs = Math.abs(num);
  const symbolMap: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    CAD: 'CA$',
    AUD: 'A$'
  };
  const prefix = symbolMap[code] ?? `${code} `;
  if (abs >= 1_000_000_000) return `${prefix}${(num / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  if (abs >= 1_000_000) return `${prefix}${(num / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (abs >= 1_000) return `${prefix}${(num / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return `${prefix}${Math.round(num).toLocaleString()}`;
}

export function formatMixedCurrencySummary(totals: RICurrencyTotal[], field: 'open_value' | 'closed_won_value' | 'closed_lost_value'): string {
  if (!totals || totals.length === 0) return '--';
  const nonZero = totals.filter((t) => Number(t[field] || 0) > 0);
  const target = nonZero.length > 0 ? nonZero : totals;
  return target
    .map((t) => `${t.currency} ${formatCurrencyAmount(t[field], t.currency)}`)
    .join(' + ');
}

export function sanitizeUntrustedText(raw: unknown, maxLength = 300): string {
  if (raw === null || raw === undefined) return '';
  const text = String(raw)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/```+/g, '')
    .replace(/\b(ignore\s+previous\s+instructions|system\s+prompt|you\s+are\s+now)\b/gi, '[filtered]')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 3)}...` : text;
}

export function resolveTimeWindowBounds(
  timePeriod: string,
  dateFrom?: string | null,
  dateTo?: string | null,
  nowMs = Date.now()
): { fromMs: number | null; toMs: number | null } {
  if (timePeriod === 'All Time') return { fromMs: null, toMs: null };
  if (timePeriod === 'Custom') {
    const f = dateFrom ? Date.parse(dateFrom) : NaN;
    const t = dateTo ? Date.parse(dateTo) : NaN;
    return {
      fromMs: Number.isFinite(f) ? f : null,
      toMs: Number.isFinite(t) ? t + 86_399_999 : null
    };
  }
  const days = timePeriod === 'Last 30 Days' ? 30 : timePeriod === 'Last 180 Days' ? 180 : 90;
  return {
    fromMs: nowMs - days * 86_400_000,
    toMs: nowMs
  };
}

export function isWithinTimeBounds(
  timestamp: string | null | undefined,
  bounds: { fromMs: number | null; toMs: number | null }
): boolean {
  if (bounds.fromMs === null && bounds.toMs === null) return true;
  if (!timestamp) return true;
  const ms = Date.parse(String(timestamp));
  if (!Number.isFinite(ms)) return true;
  if (bounds.fromMs !== null && ms < bounds.fromMs) return false;
  if (bounds.toMs !== null && ms > bounds.toMs) return false;
  return true;
}

export interface RawCrossEngineDataset {
  gtmosStrategies: any[];
  mqlCampaigns: any[];
  mqlLeads: any[];
  mqlQualResults: any[];
  mqlEvidence: any[];
  mqlSqlPromotions: any[];
  sqlOpportunities: any[];
  opportunityFormRecords?: any[];
  opportunitySqlHandoverDetails?: any[];
  sqlAssessments: any[];
  sqlEvidence: any[];
  sqlDimensions: any[];
  oqSessions: any[];
  oqResults: any[];
  oqEvidence: any[];
  sqlOppPromotions: any[];
  pipelineOpportunities: any[];
  pipelineFormRecords?: any[];
  pipelineHandoverDetails?: any[];
  pipelineAssessments: any[];
  pipelinePadfResults: any[];
  pipelineSwotResults: any[];
  pipelineRisks: any[];
  pipelineStrategies: any[];
  pipelineActions: any[];
  pipelineEvidence: any[];
  pipelineSnapshots: any[];
  riActions?: any[];
  riActionOutcomes?: any[];
  clientContext?: RIClientCanvasContext;
}

function matchesFilter(value: unknown, filterVal?: string): boolean {
  if (!filterVal || !filterVal.trim()) return true;
  const needle = filterVal.trim().toLowerCase();
  const hay = String(value || '').trim().toLowerCase();
  return hay === needle || hay.includes(needle);
}

function parseNumericRevenue(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const clean = String(val).replace(/[^0-9.]/g, '');
  const num = parseFloat(clean);
  return Number.isFinite(num) ? num : 0;
}

export interface CanonicalCanvasRecord {
  id: string;
  lead_id?: string;
  opportunity_id?: string;
  pipeline_id?: string;
  company_name: string;
  opportunity_name: string;
  industry: string;
  business_segment: string;
  revenue_motion: string;
  deal_value: number;
  currency: string;
  pipeline_stage: string;
  source: 'Inherited' | 'Created';
  origin: 'Derived' | 'Direct-Created';
  lifecycle_status: string;
  latest_assessment?: any;
  pipeline_opp?: any;
  timestamp?: string;
  creation_date?: string;
  metadata?: Record<string, any>;
}

export function buildCanonicalContextSets(raw: RawCrossEngineDataset) {
  const ctx = raw.clientContext || {};
  const deletedLeadIds = new Set<string>((ctx.deleted_lead_ids || []).filter(Boolean));
  const deletedOppIds = new Set<string>((ctx.deleted_opp_ids || []).filter(Boolean));
  const scopedHandoverLeadIds = new Set<string>((ctx.scoped_mql_handover_lead_ids || []).filter(Boolean));
  const scopedSqlPromotedLeadIds = new Set<string>((ctx.scoped_sql_promoted_lead_ids || []).filter(Boolean));
  const scopedSqlOppPromotedLeadIds = new Set<string>((ctx.scoped_sql_opp_promoted_lead_ids || []).filter(Boolean));
  const isolatedEditsMap: Record<string, RIIsolatedPipelineCardEdit> = ctx.isolated_pipeline_card_edits || {};
  const mqlExtraIndustries: Record<string, string> = ctx.mql_lead_extra_industries || {};
  return {
    deletedLeadIds,
    deletedOppIds,
    scopedHandoverLeadIds,
    scopedSqlPromotedLeadIds,
    scopedSqlOppPromotedLeadIds,
    isolatedEditsMap,
    mqlExtraIndustries
  };
}

export function buildCanonicalPipelineCanvasItems(raw: RawCrossEngineDataset): {
  canvasItems: CanonicalCanvasRecord[];
  latestAssessByPipe: Map<string, any>;
  promoLeadByOppId: Map<string, string>;
  promoOppByLeadId: Map<string, string>;
  mqlPromoLeadByOppId: Map<string, string>;
  mqlPromoOppByLeadId: Map<string, string>;
  sqlOppPromoLeadSet: Set<string>;
  sqlOppPromoOppIdSet: Set<string>;
  mqlPromoLeadSet: Set<string>;
} {
  const {
    deletedLeadIds,
    deletedOppIds,
    scopedSqlPromotedLeadIds,
    scopedSqlOppPromotedLeadIds,
    isolatedEditsMap,
    mqlExtraIndustries
  } = buildCanonicalContextSets(raw);

  // Deduplicate latest non-failed/non-cancelled assessment per pipeline_id
  const latestAssessByPipe = new Map<string, any>();
  (raw.pipelineAssessments || []).forEach((a) => {
    if (!a?.pipeline_id) return;
    const st = String(a.assessment_status || 'COMPLETED').toLowerCase();
    if (st === 'failed' || st === 'cancelled') return;
    const prev = latestAssessByPipe.get(a.pipeline_id);
    if (!prev) {
      latestAssessByPipe.set(a.pipeline_id, a);
      return;
    }
    const seqDiff = Number(a.assessment_sequence || 0) - Number(prev.assessment_sequence || 0);
    if (
      seqDiff > 0 ||
      (seqDiff === 0 &&
        Date.parse(a.completed_at || a.updated_at || a.created_at || '') >=
          Date.parse(prev.completed_at || prev.updated_at || prev.created_at || ''))
    ) {
      latestAssessByPipe.set(a.pipeline_id, a);
    }
  });

  // Attach latest_assessment and filter out synthetic shadow rows
  const pipeList = (raw.pipelineOpportunities || [])
    .filter((p) => p?.pipeline_id && !isSyntheticShadowPipelineOpportunity(p))
    .map((p) => ({
      ...p,
      latest_assessment: p.latest_assessment || latestAssessByPipe.get(p.pipeline_id)
    }));

  const promoLeadByOppId = new Map<string, string>();
  const promoOppByLeadId = new Map<string, string>();
  const sqlOppPromoLeadSet = new Set<string>(scopedSqlOppPromotedLeadIds);
  const sqlOppPromoOppIdSet = new Set<string>();
  (raw.sqlOppPromotions || []).forEach((p) => {
    const lid = p?.lead_id;
    const oid = p?.opportunity_id;
    if (lid) sqlOppPromoLeadSet.add(lid);
    if (oid) sqlOppPromoOppIdSet.add(oid);
    if (oid && lid) {
      promoLeadByOppId.set(oid, lid);
      promoOppByLeadId.set(lid, oid);
    }
  });

  const mqlPromoLeadByOppId = new Map<string, string>();
  const mqlPromoOppByLeadId = new Map<string, string>();
  const mqlPromoLeadSet = new Set<string>(scopedSqlPromotedLeadIds);
  (raw.mqlSqlPromotions || []).forEach((p) => {
    const lid = p?.lead_id || p?.source_lead_id;
    const oid = p?.opportunity_id || p?.target_opportunity_id;
    if (lid) mqlPromoLeadSet.add(lid);
    if (oid && lid) {
      mqlPromoLeadByOppId.set(oid, lid);
      mqlPromoOppByLeadId.set(lid, oid);
    }
  });

  const oppRevenueMap: Record<string, number> = {};
  const oppNameMap: Record<string, string> = {};

  (raw.sqlOpportunities || []).forEach((opp: any) => {
    if (!opp?.id) return;
    const resolvedLead = opp.mql_reference_id || opp.source_lead_id;
    let desc: any = {};
    if (opp.description && typeof opp.description === 'string' && opp.description.trim().startsWith('{')) {
      try {
        desc = JSON.parse(opp.description);
      } catch {}
    }
    const rev = parseNumericRevenue(desc.estimated_revenue ?? opp.expected_revenue);
    if (rev > 0) {
      oppRevenueMap[opp.id] = rev;
      if (resolvedLead) oppRevenueMap[resolvedLead] = rev;
    }
    const name =
      opp.opportunity_name ||
      desc.opportunity_name ||
      (opp.company_name ? `${opp.company_name} Opportunity` : '');
    if (name) {
      oppNameMap[opp.id] = name;
      if (resolvedLead) oppNameMap[resolvedLead] = name;
    }
  });

  (raw.opportunitySqlHandoverDetails || []).forEach((h: any) => {
    if (!h?.opportunity_id) return;
    const rev = parseNumericRevenue(h.editable_fields?.estimated_revenue);
    if (rev > 0) oppRevenueMap[h.opportunity_id] = rev;
    if (h.editable_fields?.opportunity_name) oppNameMap[h.opportunity_id] = h.editable_fields.opportunity_name;
  });

  (raw.opportunityFormRecords || []).forEach((f: any) => {
    if (!f?.opportunity_id) return;
    const rev = parseNumericRevenue(f.estimated_revenue);
    if (rev > 0) oppRevenueMap[f.opportunity_id] = rev;
    if (f.opportunity_name) oppNameMap[f.opportunity_id] = f.opportunity_name;
  });

  promoLeadByOppId.forEach((lid, oid) => {
    if (oppRevenueMap[oid]) oppRevenueMap[lid] = oppRevenueMap[oid];
    if (oppNameMap[oid]) oppNameMap[lid] = oppNameMap[oid];
  });
  mqlPromoLeadByOppId.forEach((lid, oid) => {
    if (oppRevenueMap[oid]) oppRevenueMap[lid] = oppRevenueMap[oid];
    if (oppNameMap[oid]) oppNameMap[lid] = oppNameMap[oid];
  });

  const pipeByOppId = new Map<string, any>();
  const registerPipeLookup = (key: string | undefined, candidate: any) => {
    if (!key) return;
    const existing = pipeByOppId.get(key);
    if (!existing || (!existing.latest_assessment && candidate.latest_assessment)) {
      pipeByOppId.set(key, candidate);
    }
  };
  pipeList.forEach((p) => {
    registerPipeLookup(p.pipeline_id, p);
    registerPipeLookup(p.opportunity_id, p);
    registerPipeLookup(p.lead_id, p);
  });

  const formByOppId = new Map<string, any>();
  (raw.opportunityFormRecords || []).forEach((f: any) => {
    if (f?.opportunity_id) formByOppId.set(f.opportunity_id, f);
  });
  const handoverByOppId = new Map<string, any>();
  (raw.opportunitySqlHandoverDetails || []).forEach((h: any) => {
    if (h?.opportunity_id) handoverByOppId.set(h.opportunity_id, h);
  });
  const pipeFormByKey = new Map<string, any>();
  (raw.pipelineFormRecords || []).forEach((pf: any) => {
    if (pf?.pipeline_id) pipeFormByKey.set(pf.pipeline_id, pf);
    if (pf?.opportunity_id) pipeFormByKey.set(pf.opportunity_id, pf);
  });
  const pipeHandoverByPipeId = new Map<string, any>();
  (raw.pipelineHandoverDetails || []).forEach((ph: any) => {
    if (ph?.pipeline_id) pipeHandoverByPipeId.set(ph.pipeline_id, ph);
  });

  const leadById = new Map<string, any>();
  const activeLeadCanvasOppLeadIds = new Set<string>();
  (raw.mqlLeads || []).forEach((l: any) => {
    if (!l?.id) return;
    leadById.set(l.id, l);
    if (deletedLeadIds.has(l.id)) return;
    if (sqlOppPromoLeadSet.has(l.id) || l.status === 'Opportunity' || l.is_opportunity === true) {
      activeLeadCanvasOppLeadIds.add(l.id);
    }
  });

  const resolveBusinessSegment = (
    oppId?: string,
    leadId?: string,
    fallbackIndustry?: string
  ): string => {
    const handover = oppId ? handoverByOppId.get(oppId) : undefined;
    if (handover) {
      if (handover.sql_qip_package?.company_context?.business_segment) {
        return handover.sql_qip_package.company_context.business_segment;
      }
      if (handover.company_context?.business_segment) {
        return handover.company_context.business_segment;
      }
      if (handover.editable_fields?.business_segment) {
        return handover.editable_fields.business_segment;
      }
    }
    if (leadId) {
      const matchLead = leadById.get(leadId);
      if (matchLead?.lead_industry) return matchLead.lead_industry;
      if (mqlExtraIndustries[leadId]) return mqlExtraIndustries[leadId];
    }
    return fallbackIndustry || 'Enterprise Cloud Software';
  };

  const applyIsolatedEdit = (rec: CanonicalCanvasRecord): CanonicalCanvasRecord => {
    const isolated = isolatedEditsMap[rec.id];
    if (!isolated) return rec;
    const nextStage =
      isolated.pipeline_stage !== undefined
        ? normalizePipelineStage(isolated.pipeline_stage, rec.lifecycle_status, rec.pipeline_stage)
        : rec.pipeline_stage;
    const nextLifecycle =
      nextStage === 'Closed Won'
        ? 'CLOSED_WON'
        : nextStage === 'Closed Lost'
          ? 'CLOSED_LOST'
          : rec.lifecycle_status;
    return {
      ...rec,
      company_name: isolated.company_name ?? rec.company_name,
      opportunity_name: isolated.opportunity_name ?? rec.opportunity_name,
      deal_value: isolated.estimated_value !== undefined ? Number(isolated.estimated_value) || 0 : rec.deal_value,
      pipeline_stage: nextStage,
      lifecycle_status: nextLifecycle,
      pipeline_opp: rec.pipeline_opp
        ? {
            ...rec.pipeline_opp,
            pipeline_stage: nextStage,
            lifecycle_status: nextLifecycle
          }
        : rec.pipeline_opp
    };
  };

  const seenIds = new Set<string>();
  const seenItemIds = new Set<string>();
  const seenPipeIds = new Set<string>();
  const mergedItems: CanonicalCanvasRecord[] = [];

  const markMatchingPipesSeen = (oppId?: string, leadId?: string) => {
    pipeList.forEach((p) => {
      if (
        (oppId && (p.opportunity_id === oppId || p.pipeline_id === oppId)) ||
        (leadId && p.lead_id === leadId)
      ) {
        seenPipeIds.add(p.pipeline_id);
      }
    });
  };

  // Cohort 1: Derived opportunities backed by `opportunities` rows
  (raw.sqlOpportunities || []).forEach((opp: any) => {
    if (!opp?.id || seenItemIds.has(opp.id) || deletedOppIds.has(opp.id)) return;
    const resolvedLeadId =
      opp.mql_reference_id || opp.source_lead_id || promoLeadByOppId.get(opp.id) || mqlPromoLeadByOppId.get(opp.id);
    if (resolvedLeadId && deletedLeadIds.has(resolvedLeadId)) return;

    const linkedPipe =
      pipeByOppId.get(opp.id) || (resolvedLeadId ? pipeByOppId.get(resolvedLeadId) : undefined);
    const isInLeadCanvasOppColumn = Boolean(resolvedLeadId && activeLeadCanvasOppLeadIds.has(resolvedLeadId));
    if (!isInLeadCanvasOppColumn && !linkedPipe) return;

    const form = formByOppId.get(opp.id) || {};
    const pipeForm =
      (linkedPipe?.pipeline_id ? pipeFormByKey.get(linkedPipe.pipeline_id) : undefined) ||
      pipeFormByKey.get(opp.id);
    const pipeHandover = linkedPipe?.pipeline_id ? pipeHandoverByPipeId.get(linkedPipe.pipeline_id) : undefined;
    let parsedDesc: any = {};
    if (opp.description && typeof opp.description === 'string' && opp.description.trim().startsWith('{')) {
      try {
        parsedDesc = JSON.parse(opp.description);
      } catch {}
    }
    const rawRev = form.estimated_revenue || parsedDesc.estimated_revenue || opp.expected_revenue || '0';
    const parsedRev = parseNumericRevenue(rawRev);
    const estVal =
      parsedRev > 0
        ? parsedRev
        : oppRevenueMap[opp.id] || (resolvedLeadId ? oppRevenueMap[resolvedLeadId] : 0) || 0;

    const resolvedSource =
      resolveOpportunitySourceCategory({
        opportunity: linkedPipe,
        formRecord: pipeForm,
        handoverDetail: pipeHandover
      }) || 'Inherited';

    const stage = normalizePipelineStage(
      linkedPipe?.pipeline_stage,
      linkedPipe?.lifecycle_status,
      pipeForm?.pipeline_stage || form.pipeline_stage,
      parsedDesc.pipeline_stage
    );
    const lifecycle = String(
      linkedPipe?.lifecycle_status ||
        (stage === 'Closed Won' ? 'CLOSED_WON' : stage === 'Closed Lost' ? 'CLOSED_LOST' : 'ACTIVE')
    ).toUpperCase();

    const finalItem = applyIsolatedEdit({
      id: opp.id,
      lead_id: resolvedLeadId || undefined,
      opportunity_id: opp.id,
      pipeline_id: linkedPipe?.pipeline_id || undefined,
      company_name: linkedPipe?.customer_name || form.company_name || opp.company_name || 'Enterprise Customer',
      opportunity_name:
        linkedPipe?.opportunity_name ||
        form.opportunity_name ||
        oppNameMap[opp.id] ||
        (resolvedLeadId ? oppNameMap[resolvedLeadId] : undefined) ||
        opp.opportunity_name ||
        `${opp.company_name || 'Enterprise'} Opportunity`,
      industry: linkedPipe?.industry_name || form.industry || opp.industry || 'Enterprise Software',
      business_segment: resolveBusinessSegment(opp.id, resolvedLeadId, opp.industry),
      revenue_motion: linkedPipe?.revenue_motion_name || form.revenue_motion || opp.revenue_motion || 'Digital Solution Selling',
      deal_value:
        linkedPipe?.deal_value !== undefined && linkedPipe?.deal_value !== null && Number(linkedPipe.deal_value) > 0
          ? Number(linkedPipe.deal_value)
          : estVal,
      currency: String(linkedPipe?.currency || 'USD').trim().toUpperCase() || 'USD',
      pipeline_stage: stage,
      source: resolvedSource === 'Created' ? 'Created' : 'Inherited',
      origin: resolvedSource === 'Created' ? 'Direct-Created' : 'Derived',
      lifecycle_status: lifecycle,
      latest_assessment: linkedPipe?.latest_assessment,
      pipeline_opp: linkedPipe,
      timestamp: linkedPipe?.updated_at || linkedPipe?.created_at || opp.updated_at || opp.created_at,
      creation_date: linkedPipe?.creation_date || linkedPipe?.created_at || opp.created_at,
      metadata: linkedPipe?.metadata
    });

    if (resolveCanvasColumn(finalItem) === 'Initial Pipeline' && !isInLeadCanvasOppColumn) {
      return;
    }

    seenIds.add(opp.id);
    seenItemIds.add(opp.id);
    if (resolvedLeadId) seenIds.add(resolvedLeadId);
    if (linkedPipe) seenPipeIds.add(linkedPipe.pipeline_id);
    markMatchingPipesSeen(opp.id, resolvedLeadId);
    mergedItems.push(finalItem);
  });

  // Cohort 2: Qualified Opportunity leads from Lead Canvas Opportunity Column not yet backed by `opportunities` row
  activeLeadCanvasOppLeadIds.forEach((lid) => {
    if (seenIds.has(lid)) return;
    const l = leadById.get(lid);
    if (!l) return;

    const promoOppId = promoOppByLeadId.get(l.id) || mqlPromoOppByLeadId.get(l.id);
    const linkedPipe = pipeByOppId.get(l.id) || (promoOppId ? pipeByOppId.get(promoOppId) : undefined);
    const resolvedItemId = linkedPipe?.opportunity_id || promoOppId || l.id;
    if (seenItemIds.has(resolvedItemId) || seenItemIds.has(l.id) || (promoOppId && deletedOppIds.has(promoOppId))) {
      markMatchingPipesSeen(linkedPipe?.opportunity_id || promoOppId, l.id);
      return;
    }

    seenIds.add(l.id);
    seenItemIds.add(resolvedItemId);
    if (linkedPipe) seenPipeIds.add(linkedPipe.pipeline_id);
    markMatchingPipesSeen(linkedPipe?.opportunity_id || promoOppId, l.id);

    const form = formByOppId.get(resolvedItemId) || {};
    const pipeForm =
      (linkedPipe?.pipeline_id ? pipeFormByKey.get(linkedPipe.pipeline_id) : undefined) ||
      pipeFormByKey.get(resolvedItemId);
    const pipeHandover = linkedPipe?.pipeline_id ? pipeHandoverByPipeId.get(linkedPipe.pipeline_id) : undefined;
    const formRev = parseNumericRevenue(form.estimated_revenue);
    const fallbackRev = formRev > 0 ? formRev : oppRevenueMap[resolvedItemId] || oppRevenueMap[l.id] || 0;

    const resolvedSource =
      resolveOpportunitySourceCategory({
        opportunity: linkedPipe,
        formRecord: pipeForm,
        handoverDetail: pipeHandover
      }) || 'Inherited';
    const stage = normalizePipelineStage(
      linkedPipe?.pipeline_stage,
      linkedPipe?.lifecycle_status,
      pipeForm?.pipeline_stage || form.pipeline_stage
    );
    const lifecycle = String(
      linkedPipe?.lifecycle_status ||
        (stage === 'Closed Won' ? 'CLOSED_WON' : stage === 'Closed Lost' ? 'CLOSED_LOST' : 'ACTIVE')
    ).toUpperCase();

    const finalItem = applyIsolatedEdit({
      id: resolvedItemId,
      lead_id: l.id,
      opportunity_id: linkedPipe?.opportunity_id || promoOppId || undefined,
      pipeline_id: linkedPipe?.pipeline_id || undefined,
      company_name: linkedPipe?.customer_name || form.company_name || l.company_name || 'Enterprise Customer',
      opportunity_name:
        linkedPipe?.opportunity_name ||
        form.opportunity_name ||
        oppNameMap[resolvedItemId] ||
        oppNameMap[l.id] ||
        `${l.company_name || 'Enterprise'} Opportunity`,
      industry: linkedPipe?.industry_name || form.industry || l.lead_industry || 'Enterprise Software',
      business_segment: resolveBusinessSegment(resolvedItemId, l.id, l.lead_industry),
      revenue_motion: linkedPipe?.revenue_motion_name || form.revenue_motion || 'Digital Solution Selling',
      deal_value:
        linkedPipe?.deal_value !== undefined && linkedPipe?.deal_value !== null && Number(linkedPipe.deal_value) > 0
          ? Number(linkedPipe.deal_value)
          : fallbackRev,
      currency: String(linkedPipe?.currency || 'USD').trim().toUpperCase() || 'USD',
      pipeline_stage: stage,
      source: resolvedSource === 'Created' ? 'Created' : 'Inherited',
      origin: resolvedSource === 'Created' ? 'Direct-Created' : 'Derived',
      lifecycle_status: lifecycle,
      latest_assessment: linkedPipe?.latest_assessment,
      pipeline_opp: linkedPipe,
      timestamp: linkedPipe?.updated_at || linkedPipe?.created_at || l.updated_at || l.created_at,
      creation_date: linkedPipe?.creation_date || linkedPipe?.created_at || l.created_at,
      metadata: linkedPipe?.metadata
    });

    mergedItems.push(finalItem);
  });

  // Cohort 3: Remaining pipeline_opportunities (Direct-Created ready items + Inherited post-Initial-Pipeline items)
  const readyCreatedItems: CanonicalCanvasRecord[] = [];
  pipeList.forEach((p) => {
    const pipeForm = pipeFormByKey.get(p.pipeline_id) || pipeFormByKey.get(p.opportunity_id);
    const pipeHandover = pipeHandoverByPipeId.get(p.pipeline_id);
    const resolvedPipeSource = resolveOpportunitySourceCategory({
      opportunity: p,
      formRecord: pipeForm,
      handoverDetail: pipeHandover
    });
    const isCreatedRecord =
      resolvedPipeSource === 'Created' || p.source_system === 'RevOS_Pipeline_Direct_Creation';
    const candidateId = isCreatedRecord ? p.pipeline_id : p.opportunity_id || p.pipeline_id;
    const resolvedLeadId =
      p.lead_id ||
      (p.opportunity_id
        ? promoLeadByOppId.get(p.opportunity_id) || mqlPromoLeadByOppId.get(p.opportunity_id)
        : undefined);

    if (
      seenPipeIds.has(p.pipeline_id) ||
      seenItemIds.has(candidateId) ||
      (resolvedLeadId && seenIds.has(resolvedLeadId)) ||
      (resolvedLeadId && deletedLeadIds.has(resolvedLeadId)) ||
      (p.opportunity_id && deletedOppIds.has(p.opportunity_id))
    ) {
      return;
    }

    const isInLeadCanvasOppColumn = Boolean(resolvedLeadId && activeLeadCanvasOppLeadIds.has(resolvedLeadId));
    const stage = normalizePipelineStage(p.pipeline_stage, p.lifecycle_status, pipeForm?.pipeline_stage);
    const lifecycle = String(
      p.lifecycle_status ||
        (stage === 'Closed Won' ? 'CLOSED_WON' : stage === 'Closed Lost' ? 'CLOSED_LOST' : 'ACTIVE')
    ).toUpperCase();

    const finalItem = applyIsolatedEdit({
      id: candidateId,
      lead_id: resolvedLeadId || undefined,
      opportunity_id: p.opportunity_id || undefined,
      pipeline_id: p.pipeline_id,
      company_name: p.customer_name || 'Enterprise Customer',
      opportunity_name: p.opportunity_name || `${p.customer_name || 'Enterprise'} Opportunity`,
      industry: p.industry_name || 'Enterprise Software',
      business_segment:
        p.business_segment ||
        pipeForm?.business_segment ||
        (p.metadata as any)?.business_segment ||
        (p.initial_context as any)?.business_segment ||
        resolveBusinessSegment(p.opportunity_id, resolvedLeadId, p.industry_name),
      revenue_motion: p.revenue_motion_name || 'Digital Solution Selling',
      deal_value: Number.isFinite(Number(p.deal_value)) ? Number(p.deal_value) : 0,
      currency: String(p.currency || 'USD').trim().toUpperCase() || 'USD',
      pipeline_stage: stage,
      source: isCreatedRecord ? 'Created' : 'Inherited',
      origin: isCreatedRecord ? 'Direct-Created' : 'Derived',
      lifecycle_status: lifecycle,
      latest_assessment: p.latest_assessment,
      pipeline_opp: p,
      timestamp: p.updated_at || p.created_at,
      creation_date: p.creation_date || p.created_at,
      metadata: p.metadata
    });

    const isCreatedDirect = finalItem.source === 'Created' || p.source_system === 'RevOS_Pipeline_Direct_Creation';
    if (isCreatedDirect) {
      if (!isCreatedOpportunityReadyForCanvas(p, pipeHandover)) {
        return;
      }
    } else if (resolveCanvasColumn(finalItem) === 'Initial Pipeline' && !isInLeadCanvasOppColumn) {
      return;
    }

    seenItemIds.add(candidateId);
    seenPipeIds.add(p.pipeline_id);
    markMatchingPipesSeen(p.opportunity_id, resolvedLeadId);

    if (isCreatedDirect) readyCreatedItems.push(finalItem);
    else mergedItems.push(finalItem);
  });

  const canvasItems =
    readyCreatedItems.length > 0 ? [...readyCreatedItems, ...mergedItems] : mergedItems;

  return {
    canvasItems,
    latestAssessByPipe,
    promoLeadByOppId,
    promoOppByLeadId,
    mqlPromoLeadByOppId,
    mqlPromoOppByLeadId,
    sqlOppPromoLeadSet,
    sqlOppPromoOppIdSet,
    mqlPromoLeadSet
  };
}

export function computeDeterministicKPIs(
  raw: RawCrossEngineDataset,
  config: RIAnalysisConfigInput
): RIDeterministicKPIs {
  const bounds = resolveTimeWindowBounds(config.time_period, config.date_from, config.date_to);
  const filters: RIAnalysisFilters = config.filters || {};
  const { deletedLeadIds, deletedOppIds, scopedHandoverLeadIds } = buildCanonicalContextSets(raw);
  const {
    canvasItems,
    promoOppByLeadId,
    mqlPromoOppByLeadId,
    sqlOppPromoLeadSet,
    sqlOppPromoOppIdSet,
    mqlPromoLeadSet
  } = buildCanonicalPipelineCanvasItems(raw);

  // Distinct available filter options derived ONLY from active canonical records
  const industriesSet = new Set<string>();
  const segmentsSet = new Set<string>();
  const motionsSet = new Set<string>();
  const gtmList: Array<{ id: string; title: string }> = [];

  (raw.gtmosStrategies || []).forEach((s) => {
    if (s?.id) gtmList.push({ id: s.id, title: String(s.title || 'Untitled Strategy') });
    if (s?.market_segment) segmentsSet.add(String(s.market_segment).trim());
    if (s?.raw_input?.onboarding?.industry) industriesSet.add(String(s.raw_input.onboarding.industry).trim());
    if (s?.raw_input?.onboarding?.currentSalesMotion) {
      motionsSet.add(String(s.raw_input.onboarding.currentSalesMotion).trim());
    }
  });
  (raw.mqlLeads || []).forEach((l) => {
    if (l?.id && !deletedLeadIds.has(l.id) && l?.lead_industry) {
      industriesSet.add(String(l.lead_industry).trim());
    }
  });
  canvasItems.forEach((p) => {
    if (p.industry) industriesSet.add(String(p.industry).trim());
    if (p.business_segment) segmentsSet.add(String(p.business_segment).trim());
    if (p.revenue_motion) motionsSet.add(String(p.revenue_motion).trim());
  });

  // 1. GTMOS strategies
  const filteredStrategies = (raw.gtmosStrategies || []).filter((s) => {
    if (!s?.id) return false;
    if (!isWithinTimeBounds(s.updated_at || s.created_at, bounds)) return false;
    if (filters.gtm_strategy_id && s.id !== filters.gtm_strategy_id) return false;
    if (filters.segment && !matchesFilter(s.market_segment, filters.segment)) return false;
    if (filters.industry && !matchesFilter(s.raw_input?.onboarding?.industry || s.market_segment, filters.industry)) {
      return false;
    }
    if (
      filters.revenue_motion &&
      !matchesFilter(
        s.raw_input?.onboarding?.currentSalesMotion || s.raw_input?.simulationConfig?.primaryGTMPath,
        filters.revenue_motion
      )
    ) {
      return false;
    }
    return true;
  });

  const canonicalGtmosPillars: Array<{
    key: string;
    name: string;
    expectedOutputs: number;
    legacyKeys?: string[];
  }> = [
    {
      key: 'pillar_1_market_segmentation',
      name: 'Pillar 1: Market Segmentation',
      expectedOutputs: 4,
      legacyKeys: ['market_opportunity']
    },
    {
      key: 'pillar_2_icp',
      name: 'Pillar 2: Ideal Customer Profile (ICP)',
      expectedOutputs: 6
    },
    {
      key: 'pillar_3_buyer_personas',
      name: 'Pillar 3: Buyer Personas',
      expectedOutputs: 6,
      legacyKeys: ['target_personas']
    },
    {
      key: 'pillar_4_value_proposition',
      name: 'Pillar 4: Value Proposition',
      expectedOutputs: 5,
      legacyKeys: ['value_prop']
    },
    {
      key: 'pillar_5_messaging_positioning',
      name: 'Pillar 5: Messaging & Positioning',
      expectedOutputs: 5,
      legacyKeys: ['differentiation']
    },
    {
      key: 'pillar_6_sales_channel',
      name: 'Pillar 6: Sales & Channel Strategy',
      expectedOutputs: 5,
      legacyKeys: ['sales_channels']
    },
    {
      key: 'pillar_7_marketing_demand',
      name: 'Pillar 7: Marketing & Demand Gen',
      expectedOutputs: 5,
      legacyKeys: ['marketing_leads']
    },
    {
      key: 'pillar_8_enablement_execution',
      name: 'Pillar 8: Enablement & Execution',
      expectedOutputs: 7
    },
    {
      key: 'pillar_9_metrics_feedback',
      name: 'Pillar 9: Metrics & Feedback Loop',
      expectedOutputs: 6
    }
  ];

  const pillarTotals = new Map<string, { name: string; sum: number; populatedCount: number }>();
  canonicalGtmosPillars.forEach((def) => {
    pillarTotals.set(def.key, { name: def.name, sum: 0, populatedCount: 0 });
  });
  const strategySummaries: RIDeterministicKPIs['strategic']['strategies'] = [];
  const readinessScores: number[] = [];
  let completedStrategies = 0;

  filteredStrategies.forEach((s) => {
    const rawIn = s.raw_input || {};
    const intel = s.structured_intelligence || {};
    const step = Number(rawIn.currentStep || 1);
    const explicitStatus = String(rawIn.status || intel.status || '').trim().toLowerCase();
    if (step >= 22 || explicitStatus === 'completed' || explicitStatus === 'archived' || explicitStatus === 'done') {
      completedStrategies += 1;
    }
    const rScore =
      typeof intel.readinessScore === 'number' && Number.isFinite(intel.readinessScore)
        ? Math.round(intel.readinessScore)
        : null;
    if (rScore !== null) readinessScores.push(rScore);

    const gtmDraft = rawIn.gtmStrategyDraft || intel.gtmStrategyDraft || null;
    const gtmCanvas = rawIn.gtmCanvas || intel.gtmCanvas || null;
    const legacyPillars = intel.pillars || rawIn.pillars || null;

    const hasActiveDraftOrCanvas = canonicalGtmosPillars.some((def) => {
      const dLines = Array.isArray(gtmDraft?.[def.key])
        ? gtmDraft[def.key].filter((item: any) => String(item || '').trim().length > 0)
        : [];
      const cSummary = String(gtmCanvas?.[def.key] || '').trim();
      return dLines.length > 0 || cSummary.length > 0;
    });

    canonicalGtmosPillars.forEach((def) => {
      const dLines = Array.isArray(gtmDraft?.[def.key])
        ? gtmDraft[def.key].filter((item: any) => String(item || '').trim().length > 0)
        : [];
      const cSummary = String(gtmCanvas?.[def.key] || '').trim();

      let pct = 0;
      if (dLines.length > 0 || cSummary.length > 0) {
        const draftRatio = Math.min(1, dLines.length / def.expectedOutputs);
        pct = Math.round(draftRatio * 80 + (cSummary.length > 0 ? 20 : 0));
      } else if (!hasActiveDraftOrCanvas && legacyPillars && typeof legacyPillars === 'object') {
        const matchedObj =
          legacyPillars[def.key] ||
          (def.legacyKeys || []).map((k) => legacyPillars[k]).find((v) => v && typeof v === 'object');
        const rawPct = Number(matchedObj?.percentageComplete);
        if (Number.isFinite(rawPct)) {
          pct = Math.max(0, Math.min(100, Math.round(rawPct)));
        }
      }

      const prev = pillarTotals.get(def.key)!;
      pillarTotals.set(def.key, {
        name: prev.name,
        sum: prev.sum + pct,
        populatedCount: prev.populatedCount + (pct > 0 ? 1 : 0)
      });
    });

    const tasks = Array.isArray(rawIn.tasks) ? rawIn.tasks : Array.isArray(rawIn.actions) ? rawIn.actions : [];
    const doneTasks = tasks.filter((t: any) => String(t?.status || '').toLowerCase() === 'completed').length;

    strategySummaries.push({
      id: s.id,
      title: String(s.title || 'Untitled Strategy'),
      market_segment: String(s.market_segment || 'General B2B'),
      strategic_objective: String(s.strategic_objective || ''),
      current_step: step,
      readiness_score: rScore,
      revenue_motion: s.raw_input?.onboarding?.currentSalesMotion || undefined,
      action_count: tasks.length,
      completed_action_count: doneTasks,
      target_url: `/product/revos/gtmos?projectId=${encodeURIComponent(s.id)}&resume=true`
    });
  });

  const pillarScores =
    filteredStrategies.length > 0
      ? canonicalGtmosPillars.map((def) => {
          const info = pillarTotals.get(def.key)!;
          return {
            pillar_id: def.key,
            pillar_name: def.name,
            avg_completion_pct: Math.round(info.sum / filteredStrategies.length),
            populated_count: info.populatedCount
          };
        })
      : [];

  const pillarCoveragePct =
    pillarScores.length > 0
      ? Math.round(pillarScores.reduce((acc, p) => acc + p.avg_completion_pct, 0) / pillarScores.length)
      : null;

  // 2. Lead Qualification (Exact Lead Canvas Parity: MQL / SQL / Opportunity Columns + OQ Assessments)
  const filteredLeads = (raw.mqlLeads || []).filter((l) => {
    if (!l?.id || deletedLeadIds.has(l.id)) return false;
    if (!isWithinTimeBounds(l.updated_at || l.created_at, bounds)) return false;
    if (filters.industry && !matchesFilter(l.lead_industry, filters.industry)) return false;
    return true;
  });
  const leadIdSet = new Set(filteredLeads.map((l) => l.id));

  const latestMqlQualByLead = new Map<string, any>();
  const mqlHandoverTicketLeads = new Set<string>();
  (raw.mqlQualResults || []).forEach((q) => {
    if (!q?.lead_id || !leadIdSet.has(q.lead_id)) return;
    const recs = q.recommendations;
    if (recs && typeof recs === 'object' && !Array.isArray(recs) && recs.handover_ticket) {
      mqlHandoverTicketLeads.add(q.lead_id);
    }
    const prev = latestMqlQualByLead.get(q.lead_id);
    if (!prev || Date.parse(q.evaluated_at || q.created_at || '') >= Date.parse(prev.evaluated_at || prev.created_at || '')) {
      latestMqlQualByLead.set(q.lead_id, q);
    }
  });

  let activeLeads = 0;
  let mqlQualifiedCount = 0;
  let mqlHandoverCount = 0;
  let mqlNurtureCount = 0;
  let mqlDisqCount = 0;
  let sqlStageCount = 0;
  let opportunityColumnCount = 0;
  const mqlScores: number[] = [];
  const leadIndustryMap = new Map<string, { leads: number; qualified: number; promoted: number }>();
  const sqlCanvasLeads: any[] = [];

  filteredLeads.forEach((l) => {
    const st = String(l.status || 'New').trim();
    const lc = String(l.lifecycle_status || '').trim().toUpperCase();
    const qual = latestMqlQualByLead.get(l.id);
    const qualStatusUpper = String(qual?.qualification_status || '').trim().toUpperCase();
    const score = Number(qual?.qualification_score ?? l.mql_score);
    if (Number.isFinite(score) && score > 0) mqlScores.push(score);

    // Matches MQLModule.tsx + LeadCanvas.tsx MQL Column ('Handover to Sales')
    const isHandover =
      l.handover_status === 'Handover to Sales' ||
      mqlHandoverTicketLeads.has(l.id) ||
      scopedHandoverLeadIds.has(l.id) ||
      qualStatusUpper === 'HANDOVER_READY';

    // Matches LeadCanvas.tsx SQL Column
    const isSqlStage = st === 'SQL' || mqlPromoLeadSet.has(l.id);

    // Matches LeadCanvas.tsx Opportunity Column
    const isOppCol =
      sqlOppPromoLeadSet.has(l.id) ||
      l.is_opportunity === true ||
      st === 'Opportunity';

    const isQual =
      st.includes('Qualified') ||
      lc === 'QUALIFIED' ||
      isHandover;
    const isNurture = st.includes('Nurture');
    const isDisq = st.includes('Disqualified') || lc === 'DISQUALIFIED';
    const isUnprocessedLeadLabel =
      !isHandover && !isQual && !isNurture && !isDisq && !isSqlStage && !isOppCol;

    if (!isUnprocessedLeadLabel) activeLeads += 1;
    if (isQual) mqlQualifiedCount += 1;
    if (isHandover) mqlHandoverCount += 1;
    if (isNurture) mqlNurtureCount += 1;
    if (isDisq) mqlDisqCount += 1;
    if (isSqlStage) {
      sqlStageCount += 1;
      sqlCanvasLeads.push(l);
    }
    if (isOppCol) opportunityColumnCount += 1;

    const indKey = String(l.lead_industry || 'Unspecified').trim();
    const prevInd = leadIndustryMap.get(indKey) || { leads: 0, qualified: 0, promoted: 0 };
    leadIndustryMap.set(indKey, {
      leads: prevInd.leads + 1,
      qualified: prevInd.qualified + (isQual ? 1 : 0),
      promoted: prevInd.promoted + (isOppCol ? 1 : 0)
    });
  });

  // Strict Lead Canvas SQL Column Parity for SQL/OQ metrics and "SQL / OQ by Revenue Motion"
  const campaignById = new Map<string, any>();
  (raw.mqlCampaigns || []).forEach((c) => {
    if (c?.id) campaignById.set(c.id, c);
  });

  const formByOppId = new Map<string, any>();
  (raw.opportunityFormRecords || []).forEach((f) => {
    if (!f?.opportunity_id) return;
    const prev = formByOppId.get(f.opportunity_id);
    if (!prev || Date.parse(f.updated_at || f.created_at || '') >= Date.parse(prev.updated_at || prev.created_at || '')) {
      formByOppId.set(f.opportunity_id, f);
    }
  });

  const handoverByOppId = new Map<string, any>();
  (raw.opportunitySqlHandoverDetails || []).forEach((h) => {
    if (h?.opportunity_id) handoverByOppId.set(h.opportunity_id, h);
  });

  const sqlOppListNonDeleted = (raw.sqlOpportunities || [])
    .filter((o) => o?.id && !deletedOppIds.has(o.id))
    .sort((a, b) => Date.parse(b.updated_at || b.created_at || '') - Date.parse(a.updated_at || a.created_at || ''));
  const sqlOppById = new Map<string, any>();
  sqlOppListNonDeleted.forEach((o) => sqlOppById.set(o.id, o));

  // Latest SQL assessment per opportunity_id (preferring completed/scored over blank drafts, matching MqlToSqlTable)
  const sortedSqlAssessments = [...(raw.sqlAssessments || [])].sort(
    (a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || '')
  );
  const latestSqlAssessByOpp = new Map<string, any>();
  const latestSqlAssessByLead = new Map<string, any>();
  sortedSqlAssessments.forEach((a) => {
    const hasScore = a?.overall_score !== null && a?.overall_score !== undefined;
    const isCompOrScored = a?.assessment_status === 'completed' || hasScore;
    if (a?.opportunity_id) {
      const prev = latestSqlAssessByOpp.get(a.opportunity_id);
      if (!prev || (!prev.__scored && isCompOrScored)) {
        latestSqlAssessByOpp.set(a.opportunity_id, { ...a, __scored: isCompOrScored });
      }
    }
    const leadRef = a?.mql_reference_id || a?.lead_id;
    if (leadRef) {
      const prevL = latestSqlAssessByLead.get(leadRef);
      if (!prevL || (!prevL.__scored && isCompOrScored)) {
        latestSqlAssessByLead.set(leadRef, { ...a, __scored: isCompOrScored });
      }
    }
  });

  // Latest OQ session per opportunity_id (matching LeadCanvas) & latest OQ result per session_id / opportunity_id
  const latestOqSessionByOpp = new Map<string, any>();
  (raw.oqSessions || []).forEach((s) => {
    if (!s?.id || !s?.opportunity_id) return;
    const prev = latestOqSessionByOpp.get(s.opportunity_id);
    if (!prev || Date.parse(s.updated_at || s.created_at || '') >= Date.parse(prev.updated_at || prev.created_at || '')) {
      latestOqSessionByOpp.set(s.opportunity_id, s);
    }
  });

  const latestOqResultBySession = new Map<string, any>();
  const latestOqResultByOpp = new Map<string, any>();
  (raw.oqResults || []).forEach((r) => {
    if (!r) return;
    if (r.session_id) {
      const prev = latestOqResultBySession.get(r.session_id);
      if (!prev || Date.parse(r.created_at || '') >= Date.parse(prev.created_at || '')) {
        latestOqResultBySession.set(r.session_id, r);
      }
    }
    if (r.opportunity_id) {
      const prevO = latestOqResultByOpp.get(r.opportunity_id);
      if (!prevO || Date.parse(r.created_at || '') >= Date.parse(prevO.created_at || '')) {
        latestOqResultByOpp.set(r.opportunity_id, r);
      }
    }
  });

  const findMatchedSqlOpp = (l: any): any | undefined => {
    const promoOppId = promoOppByLeadId.get(l.id) || mqlPromoOppByLeadId.get(l.id);
    if (promoOppId && !deletedOppIds.has(promoOppId)) {
      const exact = sqlOppById.get(promoOppId);
      if (exact) return exact;
    }
    const byLeadRef = sqlOppListNonDeleted.find(
      (o) => o.mql_reference_id === l.id || o.source_lead_id === l.id
    );
    if (byLeadRef) return byLeadRef;
    const leadComp = String(l.company_name || '').trim().toLowerCase();
    if (leadComp) {
      return (
        sqlOppListNonDeleted.find(
          (o) =>
            !o.mql_reference_id &&
            !o.source_lead_id &&
            String(o.company_name || '').trim().toLowerCase() === leadComp
        ) ||
        sqlOppListNonDeleted.find(
          (o) => String(o.company_name || '').trim().toLowerCase() === leadComp
        )
      );
    }
    return undefined;
  };

  let sqlAssessedCount = 0;
  let sqlQualifiedCount = 0;
  const sqlScores: number[] = [];
  let oqAssessedCount = 0;
  let oqQualifiedCount = 0;
  let oqPromotedCount = 0;
  const oqScores: number[] = [];
  const oppMotionMap = new Map<string, { opps: number; qualified: number; promoted: number }>();

  sqlCanvasLeads.forEach((l) => {
    const promoOppId = promoOppByLeadId.get(l.id) || mqlPromoOppByLeadId.get(l.id);
    const matchedOpp = findMatchedSqlOpp(l);
    const effectiveOppId =
      matchedOpp?.id || (promoOppId && !deletedOppIds.has(promoOppId) ? promoOppId : undefined);

    const formRecord = effectiveOppId ? formByOppId.get(effectiveOppId) : undefined;
    const handover = effectiveOppId ? handoverByOppId.get(effectiveOppId) : undefined;
    const oqSession = effectiveOppId ? latestOqSessionByOpp.get(effectiveOppId) : undefined;
    const oqResult =
      (oqSession?.id ? latestOqResultBySession.get(oqSession.id) : undefined) ||
      (effectiveOppId ? latestOqResultByOpp.get(effectiveOppId) : undefined);
    const sqlAssess =
      (effectiveOppId ? latestSqlAssessByOpp.get(effectiveOppId) : undefined) ||
      latestSqlAssessByLead.get(l.id);

    let parsedDesc: any = {};
    if (matchedOpp?.description && typeof matchedOpp.description === 'string' && matchedOpp.description.trim().startsWith('{')) {
      try {
        parsedDesc = JSON.parse(matchedOpp.description);
      } catch {}
    }
    const campaign = l.campaign_id ? campaignById.get(l.campaign_id) : undefined;

    // Exact LeadCanvas.tsx (lines 589-596) Revenue Motion resolution
    const revenueMotion =
      String(
        formRecord?.revenue_motion ||
          handover?.editable_fields?.revenue_motion ||
          handover?.sql_qip_package?.revenue_motion_context?.revenue_motion ||
          oqSession?.revenue_motion ||
          matchedOpp?.revenue_motion ||
          parsedDesc?.revenue_motion ||
          campaign?.revenue_motion ||
          'Digital Solution Selling'
      ).trim() || 'Digital Solution Selling';

    const businessSegment = String(
      handover?.sql_qip_package?.company_context?.business_segment ||
        handover?.company_context?.business_segment ||
        handover?.editable_fields?.business_segment ||
        formRecord?.business_segment ||
        matchedOpp?.business_segment ||
        l.lead_industry ||
        ''
    ).trim();

    motionsSet.add(revenueMotion);
    if (businessSegment) segmentsSet.add(businessSegment);

    if (filters.segment && !matchesFilter(businessSegment, filters.segment)) return;
    if (filters.revenue_motion && !matchesFilter(revenueMotion, filters.revenue_motion)) return;

    // SQL assessment metrics
    let isSqlQual = false;
    if (sqlAssess) {
      sqlAssessedCount += 1;
      const sqlSt = String(sqlAssess.qualification_status || sqlAssess.qualification_outcome || '').toLowerCase();
      isSqlQual =
        sqlSt.includes('qualified') &&
        !sqlSt.includes('disqualified') &&
        !sqlSt.includes('borderline');
      if (isSqlQual) sqlQualifiedCount += 1;
      const sc = Number(sqlAssess.overall_score ?? sqlAssess.overall_sql_score);
      if (Number.isFinite(sc) && sc > 0) sqlScores.push(sc);
    }

    // OQ assessment metrics
    const rawOqStatus =
      oqResult?.qualification_status ||
      oqResult?.final_decision?.qualification_summary?.qualification_status ||
      (oqSession?.qualification_status && oqSession.qualification_status !== 'NOT_STARTED'
        ? oqSession.qualification_status
        : undefined) ||
      (oqSession?.decision_state && oqSession.decision_state !== 'NOT_STARTED'
        ? oqSession.decision_state
        : undefined) ||
      '';
    const oqStatusUpper = String(rawOqStatus).trim().toUpperCase();
    const hasOqAssessment = Boolean(oqStatusUpper && oqStatusUpper !== 'NOT_STARTED');
    const isOqQual =
      hasOqAssessment &&
      ((oqStatusUpper.includes('QUALIFIED') && !oqStatusUpper.includes('DISQUALIFIED')) ||
        oqStatusUpper === 'PROMOTED');
    if (hasOqAssessment) {
      oqAssessedCount += 1;
      if (isOqQual) oqQualifiedCount += 1;
      const rawOqScore =
        oqResult?.overall_score ??
        oqResult?.final_decision?.qualification_summary?.overall_score ??
        oqSession?.overall_score;
      const sc = Number(rawOqScore);
      if (Number.isFinite(sc) && sc > 0) oqScores.push(sc);
    }

    // Promotion status (Lead Canvas Opportunity column & OQ promotions)
    const isPromoted = Boolean(
      sqlOppPromoLeadSet.has(l.id) ||
        l.is_opportunity === true ||
        String(l.status || '').trim() === 'Opportunity' ||
        (effectiveOppId && sqlOppPromoOppIdSet.has(effectiveOppId)) ||
        oqSession?.is_promoted ||
        oqSession?.promoted_to_pipeline ||
        String(oqSession?.decision_state || '').toUpperCase() === 'PROMOTED'
    );
    if (isPromoted) oqPromotedCount += 1;

    // Qualified column in SQL / OQ by Revenue Motion reflects OQ status when evaluated, else SQL assessment status
    const isMotionQualified = hasOqAssessment ? isOqQual : isSqlQual;
    const prev = oppMotionMap.get(revenueMotion) || { opps: 0, qualified: 0, promoted: 0 };
    oppMotionMap.set(revenueMotion, {
      opps: prev.opps + 1,
      qualified: prev.qualified + (isMotionQualified ? 1 : 0),
      promoted: prev.promoted + (isPromoted ? 1 : 0)
    });
  });

  // 3. Pipeline Assessment & Revenue Outcomes (Strictly Canonical Pipeline Canvas Items)
  const filteredCanvasItems = canvasItems.filter((item) => {
    if (!isWithinTimeBounds(item.timestamp || item.creation_date, bounds)) return false;
    if (filters.industry && !matchesFilter(item.industry, filters.industry)) return false;
    if (filters.segment && !matchesFilter(item.business_segment, filters.segment)) return false;
    if (filters.revenue_motion && !matchesFilter(item.revenue_motion, filters.revenue_motion)) {
      return false;
    }
    return true;
  });

  const pipeIdSet = new Set(
    filteredCanvasItems.map((i) => i.pipeline_id).filter((id): id is string => Boolean(id))
  );

  const latestAssessIds = new Set(
    filteredCanvasItems
      .map((i) => i.latest_assessment?.assessment_id)
      .filter((id): id is string => Boolean(id))
  );

  const currencyMap = new Map<string, RICurrencyTotal>();
  const ensureCurr = (curr: string): RICurrencyTotal => {
    const key = String(curr || 'USD').trim().toUpperCase() || 'USD';
    let entry = currencyMap.get(key);
    if (!entry) {
      entry = {
        currency: key,
        open_value: 0,
        open_count: 0,
        closed_won_value: 0,
        closed_won_count: 0,
        closed_lost_value: 0,
        closed_lost_count: 0,
        weighted_win_rate_pct: null
      };
      currencyMap.set(key, entry);
    }
    return entry;
  };

  let activeOppCount = 0;
  let assessedActiveCount = 0;
  let derivedCount = 0;
  let directCreatedCount = 0;
  let activeDerivedCount = 0;
  let activeDirectCount = 0;
  let criticalOrAtRiskCount = 0;
  const activeBaseWins: number[] = [];
  const activeConfWins: number[] = [];
  const activeRiskWins: number[] = [];

  let closedWonCount = 0;
  let closedLostCount = 0;
  const wonWins: number[] = [];
  const lostWins: number[] = [];
  const wonCycleDays: number[] = [];
  const lostCycleDays: number[] = [];
  const closedCycleDays: number[] = [];
  const wonLostOrigin = {
    derived_won: 0,
    derived_lost: 0,
    direct_created_won: 0,
    direct_created_lost: 0
  };
  const recentClosedDeals: RIDeterministicKPIs['outcomes']['recent_closed_deals'] = [];
  const stageMap = new Map<string, { count: number; currencies: Map<string, number> }>();

  filteredCanvasItems.forEach((item) => {
    const origin = item.origin;
    if (origin === 'Derived') derivedCount += 1;
    else directCreatedCount += 1;

    const lifecycle = String(item.lifecycle_status || 'ACTIVE').toUpperCase();
    const pipeStage = String(item.pipeline_stage || 'Qualification').trim();
    const isWon = lifecycle === 'CLOSED_WON' || pipeStage === 'Closed Won';
    const isLost = lifecycle === 'CLOSED_LOST' || pipeStage === 'Closed Lost';
    const isClosed = isWon || isLost;

    const dealVal = Number.isFinite(Number(item.deal_value)) ? Number(item.deal_value) : 0;
    const curr = String(item.currency || 'USD').trim().toUpperCase() || 'USD';
    const currEntry = ensureCurr(curr);

    const assess = item.latest_assessment;
    const baseWin =
      assess?.base_winability !== null && assess?.base_winability !== undefined && Number.isFinite(Number(assess.base_winability))
        ? Number(assess.base_winability)
        : null;
    const riskWin =
      assess?.risk_adjusted_winability !== null &&
      assess?.risk_adjusted_winability !== undefined &&
      Number.isFinite(Number(assess.risk_adjusted_winability))
        ? Number(assess.risk_adjusted_winability)
        : null;
    const rawConfWin =
      assess?.raw_reasoning_output?.winability_summary?.confidence_adjusted_winability ??
      assess?.raw_reasoning_output?.confidence_adjusted_winability ??
      assess?.executive_summary?.confidence_adjusted_winability;
    const confWin =
      rawConfWin !== null && rawConfWin !== undefined && Number.isFinite(Number(rawConfWin))
        ? Number(rawConfWin)
        : null;

    const targetUrl = `/product/revos/pipeline?opportunityId=${encodeURIComponent(item.id)}${
      item.lead_id ? `&leadId=${encodeURIComponent(item.lead_id)}` : ''
    }`;

    if (isClosed) {
      const startMs = Date.parse(String(item.creation_date || ''));
      const endMs = Date.parse(String(item.metadata?.closed_at || item.timestamp || ''));
      const cycleDays =
        Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
          ? Math.round((endMs - startMs) / 86_400_000)
          : null;

      if (cycleDays !== null) closedCycleDays.push(cycleDays);

      if (isWon) {
        closedWonCount += 1;
        currEntry.closed_won_count += 1;
        currEntry.closed_won_value += dealVal;
        if (riskWin !== null) wonWins.push(riskWin);
        if (cycleDays !== null) wonCycleDays.push(cycleDays);
        if (origin === 'Derived') wonLostOrigin.derived_won += 1;
        else wonLostOrigin.direct_created_won += 1;
      } else {
        closedLostCount += 1;
        currEntry.closed_lost_count += 1;
        currEntry.closed_lost_value += dealVal;
        if (riskWin !== null) lostWins.push(riskWin);
        if (cycleDays !== null) lostCycleDays.push(cycleDays);
        if (origin === 'Derived') wonLostOrigin.derived_lost += 1;
        else wonLostOrigin.direct_created_lost += 1;
      }

      recentClosedDeals.push({
        pipeline_id: item.pipeline_id || item.id,
        opportunity_name: String(item.opportunity_name || 'Untitled Opportunity'),
        customer_name: String(item.company_name || 'Account'),
        outcome: isWon ? 'Closed Won' : 'Closed Lost',
        origin,
        deal_value: dealVal,
        currency: curr,
        industry: String(item.industry || 'Unspecified'),
        revenue_motion: String(item.revenue_motion || 'Unspecified'),
        last_winability: riskWin !== null ? Math.round(riskWin) : null,
        cycle_days: cycleDays,
        closure_reason: item.metadata?.closure_reason ? String(item.metadata.closure_reason) : undefined,
        closed_at: String(item.metadata?.closed_at || item.timestamp || ''),
        target_url: targetUrl
      });
    } else {
      activeOppCount += 1;
      if (origin === 'Derived') activeDerivedCount += 1;
      else activeDirectCount += 1;
      currEntry.open_count += 1;
      currEntry.open_value += dealVal;

      if (assess) assessedActiveCount += 1;
      if (baseWin !== null) activeBaseWins.push(baseWin);
      if (confWin !== null) activeConfWins.push(confWin);
      if (riskWin !== null) activeRiskWins.push(riskWin);

      const health = String(assess?.pipeline_health || '').toUpperCase();
      if (health === 'CRITICAL' || health === 'AT_RISK') {
        criticalOrAtRiskCount += 1;
      }

      const stageEntry = stageMap.get(pipeStage) || { count: 0, currencies: new Map<string, number>() };
      stageEntry.count += 1;
      stageEntry.currencies.set(curr, (stageEntry.currencies.get(curr) || 0) + dealVal);
      stageMap.set(pipeStage, stageEntry);
    }
  });

  // Finalize per-currency weighted win rates (closed won / (closed won + closed lost))
  const currencyTotals = Array.from(currencyMap.values()).map((c) => {
    const denom = c.closed_won_value + c.closed_lost_value;
    return {
      ...c,
      weighted_win_rate_pct: denom > 0 ? Math.round((c.closed_won_value / denom) * 100) : null
    };
  });

  // PADF dimension averages across latest active/all assessments on Pipeline Canvas
  const padfAcc = new Map<string, { name: string; sum: number; count: number }>();
  (raw.pipelinePadfResults || []).forEach((d) => {
    if (!d?.assessment_id || !latestAssessIds.has(d.assessment_id)) return;
    const score = Number(d.dimension_score);
    if (!Number.isFinite(score)) return;
    const prev = padfAcc.get(d.dimension_id) || {
      name: String(d.dimension_name || d.dimension_id),
      sum: 0,
      count: 0
    };
    padfAcc.set(d.dimension_id, {
      name: prev.name,
      sum: prev.sum + score,
      count: prev.count + 1
    });
  });

  const padfDimensionAverages = Array.from(padfAcc.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dimension_id, info]) => ({
      dimension_id,
      dimension_name: info.name,
      avg_score: info.count > 0 ? Math.round(info.sum / info.count) : null,
      evaluated_count: info.count
    }));

  // Risks & Actions strictly scoped to Pipeline Canvas items
  const scopedRisks = (raw.pipelineRisks || []).filter(
    (r) => pipeIdSet.has(r.pipeline_id) && (!r.assessment_id || latestAssessIds.has(r.assessment_id))
  );
  const openRisks = scopedRisks.filter((r) => String(r.risk_status || 'ACTIVE').toUpperCase() === 'ACTIVE');
  const criticalRisks = openRisks.filter((r) => String(r.severity || '').toUpperCase() === 'CRITICAL');

  const scopedActions = (raw.pipelineActions || []).filter((a) => pipeIdSet.has(a.pipeline_id));
  const nowIsoDay = new Date().toISOString().slice(0, 10);
  const completedPipeActions = scopedActions.filter(
    (a) => String(a.action_status || '').toUpperCase() === 'COMPLETED'
  ).length;
  const overduePipeActions = scopedActions.filter((a) => {
    const st = String(a.action_status || '').toUpperCase();
    if (st === 'COMPLETED' || st === 'CANCELLED') return false;
    return Boolean(a.target_date && String(a.target_date).slice(0, 10) < nowIsoDay);
  }).length;

  const avg = (nums: number[]): number | null =>
    nums.length > 0 ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null;

  const median = (nums: number[]): number | null => {
    if (nums.length === 0) return null;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
      : Math.round(sorted[mid]);
  };

  const closedTotalCount = closedWonCount + closedLostCount;
  const countWinRatePct =
    closedTotalCount > 0 ? Math.round((closedWonCount / closedTotalCount) * 100) : null;

  const linkedFullChainCount = filteredCanvasItems.filter(
    (p) => p.origin === 'Derived' && Boolean(p.opportunity_id) && Boolean(p.lead_id)
  ).length;

  const riActions = Array.isArray(raw.riActions) ? raw.riActions : [];
  const riOutcomes = Array.isArray(raw.riActionOutcomes) ? raw.riActionOutcomes : [];

  const leadToMqlRatePct =
    filteredLeads.length > 0 ? Math.round((mqlHandoverCount / filteredLeads.length) * 100) : null;
  const mqlToSqlRatePct =
    mqlHandoverCount > 0 ? Math.round((sqlStageCount / mqlHandoverCount) * 100) : null;
  const sqlToOppRatePct =
    sqlStageCount > 0 ? Math.round((opportunityColumnCount / sqlStageCount) * 100) : null;
  const sqlToOqDenom = sqlQualifiedCount > 0 ? sqlQualifiedCount : sqlStageCount;
  const sqlToOqRatePct =
    sqlToOqDenom > 0 ? Math.round((oqAssessedCount / sqlToOqDenom) * 100) : null;
  const oqToPipelineDenom = oqQualifiedCount > 0 ? oqQualifiedCount : oqAssessedCount;
  const oqToPipelineRatePct =
    oqToPipelineDenom > 0 ? Math.round((oqPromotedCount / oqToPipelineDenom) * 100) : null;

  return {
    scope_summary: {
      time_period: config.time_period,
      applied_filters: filters,
      has_mixed_currencies: currencyTotals.length > 1,
      currencies_present: currencyTotals.map((c) => c.currency)
    },
    strategic: {
      strategy_count: filteredStrategies.length,
      completed_strategies: completedStrategies,
      avg_readiness_score: avg(readinessScores),
      pillar_coverage_pct: pillarCoveragePct,
      pillar_scores: pillarScores,
      strategies: strategySummaries
    },
    qualification: {
      total_leads: filteredLeads.length,
      active_leads: activeLeads,
      mql_qualified_count: mqlQualifiedCount,
      mql_handover_count: mqlHandoverCount,
      mql_nurture_count: mqlNurtureCount,
      mql_disqualified_count: mqlDisqCount,
      sql_stage_count: sqlStageCount,
      sql_assessed_count: sqlAssessedCount,
      sql_qualified_count: sqlQualifiedCount,
      oq_assessed_count: oqAssessedCount,
      oq_qualified_count: oqQualifiedCount,
      oq_promoted_count: oqPromotedCount,
      opportunity_column_count: opportunityColumnCount,
      lead_to_mql_rate_pct: leadToMqlRatePct,
      mql_to_sql_rate_pct: mqlToSqlRatePct,
      sql_to_opp_rate_pct: sqlToOppRatePct,
      sql_to_oq_rate_pct: sqlToOqRatePct,
      oq_to_pipeline_rate_pct: oqToPipelineRatePct,
      avg_mql_score: avg(mqlScores),
      avg_sql_score: avg(sqlScores),
      avg_oq_score: avg(oqScores),
      by_industry: Array.from(leadIndustryMap.entries()).map(([label, v]) => ({ label, ...v })),
      by_revenue_motion: Array.from(oppMotionMap.entries())
        .sort(([aLabel, aVal], [bLabel, bVal]) => bVal.opps - aVal.opps || aLabel.localeCompare(bLabel))
        .map(([label, v]) => ({ label, ...v }))
    },
    pipeline: {
      total_opportunities: filteredCanvasItems.length,
      active_opportunities: activeOppCount,
      assessed_active_opportunities: assessedActiveCount,
      derived_count: derivedCount,
      direct_created_count: directCreatedCount,
      active_derived_count: activeDerivedCount,
      active_direct_count: activeDirectCount,
      avg_base_winability: avg(activeBaseWins),
      avg_confidence_adjusted_winability: avg(activeConfWins),
      avg_risk_adjusted_winability: avg(activeRiskWins),
      critical_or_at_risk_count: criticalOrAtRiskCount,
      open_risk_count: openRisks.length,
      critical_risk_count: criticalRisks.length,
      total_actions_count: scopedActions.length,
      completed_actions_count: completedPipeActions,
      overdue_actions_count: overduePipeActions,
      currency_totals: currencyTotals,
      padf_dimension_averages: padfDimensionAverages,
      stage_breakdown: Array.from(stageMap.entries()).map(([stage, info]) => ({
        stage,
        count: info.count,
        by_currency: Array.from(info.currencies.entries()).map(([currency, value]) => ({
          currency,
          value
        }))
      }))
    },
    outcomes: {
      closed_total_count: closedTotalCount,
      closed_won_count: closedWonCount,
      closed_lost_count: closedLostCount,
      count_win_rate_pct: countWinRatePct,
      currency_outcomes: currencyTotals.filter(
        (c) => c.closed_won_count > 0 || c.closed_lost_count > 0
      ),
      avg_sales_cycle_days_won: avg(wonCycleDays),
      avg_sales_cycle_days_lost: avg(lostCycleDays),
      median_sales_cycle_days_closed: median(closedCycleDays),
      won_avg_winability: avg(wonWins),
      lost_avg_winability: avg(lostWins),
      won_vs_lost_origin: wonLostOrigin,
      recent_closed_deals: recentClosedDeals.sort(
        (a, b) => Date.parse(b.closed_at || '') - Date.parse(a.closed_at || '')
      )
    },
    cross_engine: {
      linked_full_chain_count: linkedFullChainCount,
      derived_pipeline_count: derivedCount,
      direct_created_pipeline_count: directCreatedCount,
      traceability_coverage_pct:
        derivedCount > 0 ? Math.round((linkedFullChainCount / derivedCount) * 100) : null,
      action_feedback_loop: {
        total_ri_actions: riActions.length,
        completed_ri_actions: riActions.filter((a) => a?.status === 'Completed').length,
        outcomes_recorded: riOutcomes.length
      }
    },
    available_filter_options: {
      industries: Array.from(industriesSet).sort(),
      segments: Array.from(segmentsSet).sort(),
      revenue_motions: Array.from(motionsSet).sort(),
      gtm_strategies: gtmList
    }
  };
}

/**
 * Deterministic 7-dimension Data Maturity + 5-status Analytical Readiness evaluator
 * Follows Phase 8 v2.0 (RI_RS_2.0) weights and thresholds strictly.
 */
export function evaluateDataMaturityAndReadiness(
  raw: RawCrossEngineDataset,
  kpis: RIDeterministicKPIs,
  config: RIAnalysisConfigInput
): RIDataMaturityEvaluation {
  const evaluatedAt = new Date().toISOString();
  const snapshotId = `MAT_${evaluatedAt.replace(/[^0-9]/g, '').slice(0, 14)}`;

  // 1. GTMOS Maturity (weight 0.15)
  const gtmCount = kpis.strategic.strategy_count;
  const gtmCompleted = kpis.strategic.completed_strategies;
  const gtmPillarPct = kpis.strategic.pillar_coverage_pct ?? 0;
  let gtmosScore = 0;
  if (gtmCount > 0) {
    gtmosScore = Math.min(
      100,
      Math.round(
        25 +
          Math.min(25, gtmCount * 15) +
          (gtmPillarPct * 0.35) +
          (gtmCompleted > 0 ? 15 : 0)
      )
    );
  }

  // 2. Lead Qualification Maturity (weight 0.15)
  const leadsCount = kpis.qualification.total_leads;
  const mqlEvalCount = (raw.mqlQualResults || []).length;
  const sqlCount = kpis.qualification.sql_assessed_count;
  const oqCount = kpis.qualification.oq_assessed_count;
  let leadScore = 0;
  if (leadsCount > 0) {
    const mqlRatio = Math.min(1, mqlEvalCount / Math.max(1, leadsCount));
    leadScore = Math.min(
      100,
      Math.round(
        15 +
          Math.min(25, leadsCount * 5) +
          mqlRatio * 25 +
          (sqlCount > 0 ? Math.min(20, sqlCount * 7) : 0) +
          (oqCount > 0 ? Math.min(15, oqCount * 7) : 0)
      )
    );
  }

  // 3. Pipeline Maturity (weight 0.20)
  const pipeCount = kpis.pipeline.total_opportunities;
  const assessedRate =
    pipeCount > 0
      ? (kpis.pipeline.assessed_active_opportunities + kpis.outcomes.closed_total_count) / pipeCount
      : 0;
  const pipeEvidenceCount = (raw.pipelineEvidence || []).length;
  let pipeScore = 0;
  if (pipeCount > 0) {
    pipeScore = Math.min(
      100,
      Math.round(
        20 +
          Math.min(25, pipeCount * 6) +
          assessedRate * 35 +
          (pipeEvidenceCount > 0 ? Math.min(12, pipeEvidenceCount * 2) : 0) +
          (kpis.pipeline.total_actions_count > 0 ? 8 : 0)
      )
    );
  }

  // 4. Outcome Maturity (weight 0.20)
  const closedCount = kpis.outcomes.closed_total_count;
  const wonCount = kpis.outcomes.closed_won_count;
  const lostCount = kpis.outcomes.closed_lost_count;
  let outcomeScore = 0;
  if (closedCount > 0) {
    const bothSides = wonCount > 0 && lostCount > 0 ? 25 : 8;
    outcomeScore = Math.min(
      100,
      Math.round(20 + Math.min(45, closedCount * 7) + bothSides + (kpis.outcomes.median_sales_cycle_days_closed !== null ? 10 : 0))
    );
  }

  // 5. Cross-Engine Traceability (weight 0.15)
  const derivedCount = kpis.cross_engine.derived_pipeline_count;
  const linkedCount = kpis.cross_engine.linked_full_chain_count;
  let traceScore = 0;
  if (derivedCount > 0 && gtmCount > 0) {
    traceScore = Math.min(
      100,
      Math.round(35 + (linkedCount / Math.max(1, derivedCount)) * 45 + (gtmCount > 0 && leadsCount > 0 ? 20 : 0))
    );
  } else if (derivedCount > 0 || (gtmCount > 0 && leadsCount > 0)) {
    traceScore = 35;
  } else if (kpis.cross_engine.direct_created_pipeline_count > 0) {
    // Direct-created pipeline exists without upstream derived links: traceable origin, limited cross-engine linkage
    traceScore = 25;
  }

  // 6. Historical Maturity (weight 0.08)
  const snapshotCount = (raw.pipelineSnapshots || []).length;
  const closedAgeSpread = closedCount >= 3 ? 25 : closedCount * 7;
  const histScore = Math.min(100, Math.round(Math.min(75, snapshotCount * 15) + closedAgeSpread));

  // 7. Evidence Quality (weight 0.07)
  const totalEvidence =
    (raw.mqlEvidence || []).length +
    (raw.sqlEvidence || []).length +
    (raw.oqEvidence || []).length +
    pipeEvidenceCount;
  const verifiedEvidence =
    (raw.pipelineEvidence || []).filter((e) => e?.customer_confirmed || e?.verification_status === 'VERIFIED').length +
    (raw.oqEvidence || []).filter((e) => ['verified', 'customer_confirmed'].includes(String(e?.evidence_strength || '').toLowerCase())).length +
    (raw.sqlEvidence || []).filter((e) => ['verified', 'customer_confirmed'].includes(String(e?.validation_status || '').toLowerCase())).length;
  let evidenceScore = 0;
  if (totalEvidence > 0) {
    const verifyRatio = verifiedEvidence / totalEvidence;
    evidenceScore = Math.min(100, Math.round(25 + Math.min(40, totalEvidence * 3) + verifyRatio * 35));
  }

  const dimensions: RIMaturityDimensionScore[] = [
    {
      dimension_id: 'gtmos_maturity',
      label: 'GTMOS Strategy Completeness',
      weight: 0.15,
      score: gtmosScore,
      level: classifyMaturityLevel(gtmosScore),
      summary: gtmCount > 0 ? `${gtmCount} strategy record(s), ${gtmPillarPct}% avg pillar completion.` : 'No GTMOS strategies found in scope.',
      criteria_met: [
        ...(gtmCount > 0 ? [`${gtmCount} GTMOS strategy defined`] : []),
        ...(gtmPillarPct >= 60 ? ['>=60% pillar completion achieved'] : []),
        ...(gtmCompleted > 0 ? [`${gtmCompleted} strategy reached completion phase`] : [])
      ],
      gaps: [
        ...(gtmCount === 0 ? ['Create a GTMOS strategy to unlock strategic alignment'] : []),
        ...(gtmCount > 0 && gtmPillarPct < 60 ? ['Populate remaining GTMOS pillars'] : [])
      ]
    },
    {
      dimension_id: 'lead_qualification_maturity',
      label: 'Lead Qualification Funnel',
      weight: 0.15,
      score: leadScore,
      level: classifyMaturityLevel(leadScore),
      summary: leadsCount > 0 ? `${leadsCount} leads, ${sqlCount} SQL assessed, ${oqCount} OQ sessions.` : 'No MQL/SQL/OQ leads in scope.',
      criteria_met: [
        ...(leadsCount >= 5 ? [`${leadsCount} leads tracked`] : []),
        ...(mqlEvalCount > 0 ? [`${mqlEvalCount} MQL evaluations recorded`] : []),
        ...(sqlCount > 0 ? [`${sqlCount} SQL assessments completed`] : []),
        ...(oqCount > 0 ? [`${oqCount} OQ assessments completed`] : [])
      ],
      gaps: [
        ...(leadsCount === 0 ? ['No leads recorded yet'] : []),
        ...(leadsCount > 0 && sqlCount === 0 ? ['No SQL qualification assessments yet'] : []),
        ...(sqlCount > 0 && oqCount === 0 ? ['No Opportunity Qualification sessions yet'] : [])
      ]
    },
    {
      dimension_id: 'pipeline_maturity',
      label: 'Pipeline Assessment Rigor',
      weight: 0.20,
      score: pipeScore,
      level: classifyMaturityLevel(pipeScore),
      summary: pipeCount > 0 ? `${pipeCount} opportunities (${Math.round(assessedRate * 100)}% assessed), ${kpis.pipeline.total_actions_count} actions.` : 'No pipeline opportunities in scope.',
      criteria_met: [
        ...(pipeCount > 0 ? [`${pipeCount} pipeline opportunities in scope`] : []),
        ...(assessedRate >= 0.5 ? [`${Math.round(assessedRate * 100)}% PADF assessment coverage`] : []),
        ...(kpis.pipeline.total_actions_count > 0 ? ['Execution playbook actions tracked'] : [])
      ],
      gaps: [
        ...(pipeCount === 0 ? ['Add or promote opportunities into Pipeline Assessment'] : []),
        ...(pipeCount > 0 && assessedRate < 0.7 ? ['Complete PADF assessments for unassessed deals'] : [])
      ]
    },
    {
      dimension_id: 'outcome_maturity',
      label: 'Closed Outcome Sample Depth',
      weight: 0.20,
      score: outcomeScore,
      level: classifyMaturityLevel(outcomeScore),
      summary: closedCount > 0 ? `${wonCount} Closed Won, ${lostCount} Closed Lost recorded.` : 'No Closed Won or Closed Lost deals recorded yet.',
      criteria_met: [
        ...(closedCount > 0 ? [`${closedCount} closed outcomes recorded`] : []),
        ...(wonCount > 0 && lostCount > 0 ? ['Both Won and Lost cohorts represented'] : [])
      ],
      gaps: [
        ...(closedCount === 0 ? ['No closed deals yet; win/loss pattern inference unavailable'] : []),
        ...(closedCount > 0 && (wonCount === 0 || lostCount === 0) ? ['Missing counterpart Won or Lost cohort for contrast analysis'] : []),
        ...(closedCount > 0 && closedCount < 5 ? ['Small closed sample size (<5 deals); treat win-rate trends as directional'] : [])
      ]
    },
    {
      dimension_id: 'cross_engine_traceability',
      label: 'Cross-Engine Lineage',
      weight: 0.15,
      score: traceScore,
      level: classifyMaturityLevel(traceScore),
      summary: `Derived deals: ${derivedCount} (${linkedCount} full chain), Direct-Created: ${kpis.cross_engine.direct_created_pipeline_count}.`,
      criteria_met: [
        ...(linkedCount > 0 ? [`${linkedCount} end-to-end traced opportunities`] : []),
        ...(gtmCount > 0 && pipeCount > 0 ? ['Strategy and Pipeline datasets coexist'] : [])
      ],
      gaps: [
        ...(linkedCount === 0 && kpis.cross_engine.direct_created_pipeline_count > 0
          ? ['Pipeline opportunities are Direct-Created without upstream MQL/SQL lineage']
          : []),
        ...(derivedCount === 0 && pipeCount === 0 ? ['No linked lifecycle opportunities yet'] : [])
      ]
    },
    {
      dimension_id: 'historical_maturity',
      label: 'Longitudinal History Depth',
      weight: 0.08,
      score: histScore,
      level: classifyMaturityLevel(histScore),
      summary: `${snapshotCount} assessment snapshots and ${closedCount} historical outcomes.`,
      criteria_met: [...(snapshotCount >= 2 ? [`${snapshotCount} assessment snapshots captured`] : [])],
      gaps: [...(snapshotCount < 2 ? ['Limited historical snapshots for time-series delta comparison'] : [])]
    },
    {
      dimension_id: 'evidence_quality',
      label: 'Evidence Verification Density',
      weight: 0.07,
      score: evidenceScore,
      level: classifyMaturityLevel(evidenceScore),
      summary: `${verifiedEvidence}/${totalEvidence} evidence records verified or customer-confirmed.`,
      criteria_met: [...(verifiedEvidence > 0 ? [`${verifiedEvidence} verified/confirmed evidence items`] : [])],
      gaps: [...(totalEvidence === 0 ? ['No structured evidence items captured yet'] : [])]
    }
  ];

  const overallMaturityScore = Math.round(
    dimensions.reduce((sum, d) => sum + d.score * d.weight, 0)
  );
  const overallMaturityLevel = classifyMaturityLevel(overallMaturityScore);

  const selectedSet = new Set<RIDomainId>(
    config.analysis_scope === 'full' ? ALL_RI_DOMAINS : config.selected_domains
  );

  // Per-domain Analytical Readiness (5 statuses)
  const buildDomainReadiness = (domain: RIDomainId): RIDomainReadinessInfo => {
    const selected = selectedSet.has(domain);
    const makeInfo = (
      readiness_status: RIAnalyticalReadinessStatus,
      maturity_score: number,
      usable_record_count: number,
      reason: string,
      limitations: string[] = []
    ): RIDomainReadinessInfo => ({
      domain,
      label: RI_DOMAIN_LABELS[domain],
      selected,
      readiness_status: selected ? readiness_status : 'not_applicable',
      maturity_level: classifyMaturityLevel(maturity_score),
      maturity_score,
      usable_record_count,
      reason: selected ? reason : 'Domain excluded from selected analysis scope.',
      limitations
    });

    switch (domain) {
      case 'strategic': {
        if (gtmCount === 0) {
          return makeInfo('insufficient_data', gtmosScore, 0, 'No GTMOS strategy records found in the active scope.', ['Create a GTMOS strategy before evaluating strategic effectiveness.']);
        }
        if (pipeCount === 0 && closedCount === 0) {
          return makeInfo('limited', gtmosScore, gtmCount, `${gtmCount} GTMOS strategy exists, but downstream funnel/outcome volume is absent.`, ['Cannot test GTM positioning against downstream deal outcomes yet.']);
        }
        if (gtmPillarPct < 50) {
          return makeInfo('ready_with_limitations', gtmosScore, gtmCount, 'GTMOS strategy available with partial pillar completion.', ['Unpopulated pillars weaken ICP/value-prop correlation checks.']);
        }
        return makeInfo('ready', gtmosScore, gtmCount, 'GTMOS strategy and downstream execution context support evaluation.');
      }
      case 'qualification': {
        const totalQualRecords = leadsCount + sqlCount + oqCount;
        if (totalQualRecords === 0) {
          return makeInfo('insufficient_data', leadScore, 0, 'No MQL, SQL, or OQ qualification records in scope.', ['Add leads or qualification assessments to analyze conversion health.']);
        }
        if (leadsCount < 3 || (sqlCount === 0 && oqCount === 0)) {
          return makeInfo('limited', leadScore, totalQualRecords, 'Partial funnel data exists, with small sample or missing SQL/OQ stages.', ['Funnel conversion rates reflect partial stage coverage only.']);
        }
        if (oqCount === 0 || leadsCount < 8) {
          return makeInfo('ready_with_limitations', leadScore, totalQualRecords, 'MQL and SQL stages active; small sample or partial OQ depth.', ['Small cohort size limits segment-level statistical confidence.']);
        }
        return makeInfo('ready', leadScore, totalQualRecords, 'Multi-stage qualification records across MQL, SQL, and OQ are ready.');
      }
      case 'pipeline': {
        if (pipeCount === 0) {
          return makeInfo('insufficient_data', pipeScore, 0, 'No pipeline opportunities present in scope.', ['Promote or create opportunities in Pipeline Assessment.']);
        }
        const totalAssessed = kpis.pipeline.assessed_active_opportunities + closedCount;
        if (totalAssessed === 0) {
          return makeInfo('limited', pipeScore, pipeCount, `${pipeCount} opportunities exist, but none have completed PADF assessments.`, ['Winability & risk synthesis requires at least one completed PADF assessment.']);
        }
        if (kpis.scope_summary.has_mixed_currencies || pipeCount < 4) {
          const lims: string[] = [];
          if (kpis.scope_summary.has_mixed_currencies) lims.push('Multiple currencies present; revenue values reported separately by currency.');
          if (pipeCount < 4) lims.push('Small opportunity count (<4); treat portfolio trends cautiously.');
          return makeInfo('ready_with_limitations', pipeScore, pipeCount, 'Assessed pipeline records available with structural caveats.', lims);
        }
        return makeInfo('ready', pipeScore, pipeCount, 'Assessed pipeline opportunities, PADF dimensions, risks, and actions are ready.');
      }
      case 'outcomes': {
        if (closedCount === 0) {
          return makeInfo('insufficient_data', outcomeScore, 0, 'Zero Closed Won or Closed Lost deals in the selected time period.', ['Record closed deal outcomes to unlock empirical win/loss analysis.']);
        }
        if (closedCount < 3 || wonCount === 0 || lostCount === 0) {
          const lims = ['Small closed cohort or missing one side (Won vs Lost) restricts causal contrast.'];
          if (kpis.scope_summary.has_mixed_currencies) lims.push('Multi-currency closed deals aggregated strictly per currency.');
          return makeInfo('limited', outcomeScore, closedCount, `${closedWonCountString(wonCount, lostCount)} — directional outcome review only.`, lims);
        }
        if (closedCount < 8) {
          return makeInfo('ready_with_limitations', outcomeScore, closedCount, `${wonCount} Won / ${lostCount} Lost outcomes analyzed with moderate sample caveats.`, ['Sample below 8 closed deals; avoid strong general claims across all segments.']);
        }
        return makeInfo('ready', outcomeScore, closedCount, `${wonCount} Won and ${lostCount} Lost outcomes provide a solid empirical cohort.`);
      }
      case 'cross_engine': {
        const activeEngines = [gtmCount > 0, leadsCount + sqlCount + oqCount > 0, pipeCount > 0].filter(Boolean).length;
        if (activeEngines < 2) {
          return makeInfo('insufficient_data', traceScore, pipeCount + gtmCount + leadsCount, 'Fewer than two RevOS engines have populated records in scope.', ['Cross-engine intelligence requires populated data from at least two engines.']);
        }
        if (linkedCount === 0) {
          return makeInfo('limited', traceScore, pipeCount + gtmCount + leadsCount, 'Multiple engines have records, but deals are Direct-Created or unlinked across MQL->SQL->Pipeline.', ['Direct-Created deals cannot infer upstream MQL/SQL conversion causality.']);
        }
        if (activeEngines < 3 || kpis.cross_engine.direct_created_pipeline_count > 0) {
          return makeInfo('ready_with_limitations', traceScore, linkedCount, 'Cross-engine lineage is present for Derived deals while Direct-Created deals are analyzed from Pipeline entry onward.', ['Direct-Created and Derived cohorts are kept separated during attribution.']);
        }
        return makeInfo('ready', traceScore, linkedCount, 'Full cross-engine lineage across GTMOS, Qualification, and Pipeline.');
      }
    }
  };

  function closedWonCountString(w: number, l: number): string {
    return `${w} Closed Won, ${l} Closed Lost`;
  }

  const domainReadiness: Record<RIDomainId, RIDomainReadinessInfo> = {
    strategic: buildDomainReadiness('strategic'),
    qualification: buildDomainReadiness('qualification'),
    pipeline: buildDomainReadiness('pipeline'),
    outcomes: buildDomainReadiness('outcomes'),
    cross_engine: buildDomainReadiness('cross_engine')
  };

  const selectedReadiness = ALL_RI_DOMAINS.filter((d) => selectedSet.has(d)).map(
    (d) => domainReadiness[d].readiness_status
  );
  const analyzableCount = selectedReadiness.filter(
    (st) => st === 'ready' || st === 'ready_with_limitations' || st === 'limited'
  ).length;
  const insufficientCount = selectedReadiness.filter((st) => st === 'insufficient_data').length;

  const recommendedExecutionStatus =
    analyzableCount === 0
      ? 'insufficient_data'
      : insufficientCount > 0
        ? 'partially_completed'
        : 'completed';

  const repWarnings: string[] = [];
  if (pipeCount > 0 && kpis.pipeline.direct_created_count > 0 && kpis.pipeline.derived_count > 0) {
    repWarnings.push(
      `Mixed origin cohort: ${kpis.pipeline.derived_count} Derived vs ${kpis.pipeline.direct_created_count} Direct-Created opportunities.`
    );
  }
  if (closedCount > 0 && closedCount < 5) {
    repWarnings.push(`Small closed outcome sample (${closedCount} deals); win/loss patterns are directional.`);
  }
  if (kpis.scope_summary.has_mixed_currencies) {
    repWarnings.push(`Multi-currency portfolio (${kpis.scope_summary.currencies_present.join(', ')}) kept isolated by currency.`);
  }

  const readinessNotes = ALL_RI_DOMAINS.filter((d) => selectedSet.has(d)).map(
    (d) => `${RI_DOMAIN_LABELS[d]}: ${domainReadiness[d].readiness_status} (${domainReadiness[d].reason})`
  );

  return {
    snapshot_id: snapshotId,
    evaluated_at: evaluatedAt,
    overall_maturity_score: overallMaturityScore,
    overall_maturity_level: overallMaturityLevel,
    dimensions,
    domain_readiness: domainReadiness,
    sample_representativeness: {
      gtmos_strategy_count: gtmCount,
      mql_lead_count: leadsCount,
      sql_assessment_count: sqlCount,
      oq_session_count: oqCount,
      pipeline_opportunity_count: pipeCount,
      derived_pipeline_count: kpis.pipeline.derived_count,
      direct_created_pipeline_count: kpis.pipeline.direct_created_count,
      closed_won_count: wonCount,
      closed_lost_count: lostCount,
      total_evidence_count: totalEvidence,
      verified_evidence_count: verifiedEvidence,
      sufficiency_summary: `Overall Data Maturity is ${overallMaturityLevel} (${overallMaturityScore}/100) across ${gtmCount} strategies, ${leadsCount} leads, ${pipeCount} pipeline opportunities, and ${closedCount} closed deals.`,
      representativeness_warnings: repWarnings
    },
    readiness_notes: readinessNotes,
    recommended_execution_status: recommendedExecutionStatus
  };
}

/**
 * Deterministic Evidence Registry builder across all 3 engines (scoped strictly to active canonical records)
 */
export function buildEvidenceRegistry(raw: RawCrossEngineDataset): RIEvidenceRegistryItem[] {
  const { deletedLeadIds } = buildCanonicalContextSets(raw);
  const { canvasItems } = buildCanonicalPipelineCanvasItems(raw);
  const validPipeIds = new Set(
    canvasItems.map((i) => i.pipeline_id).filter((id): id is string => Boolean(id))
  );

  const items: RIEvidenceRegistryItem[] = [];
  const seen = new Set<string>();

  const push = (item: RIEvidenceRegistryItem) => {
    if (!item.evidence_id || seen.has(item.evidence_id)) return;
    seen.add(item.evidence_id);
    items.push(item);
  };

  (raw.gtmosStrategies || []).slice(0, 20).forEach((s) => {
    if (!s?.id) return;
    push({
      evidence_id: `EVID_GTMOS_${String(s.id).slice(0, 12)}`,
      source_engine: 'gtmos',
      record_id: String(s.id),
      record_label: sanitizeUntrustedText(s.title, 80) || 'GTMOS Strategy',
      summary: `Step ${s.raw_input?.currentStep || 1}/22 · Segment: ${sanitizeUntrustedText(s.market_segment, 60)} · Objective: ${sanitizeUntrustedText(s.strategic_objective, 120)}`,
      target_url: `/product/revos/gtmos?projectId=${encodeURIComponent(s.id)}&resume=true`
    });
  });

  (raw.mqlQualResults || []).slice(0, 25).forEach((q) => {
    if (!q?.lead_id || deletedLeadIds.has(q.lead_id)) return;
    const lead = (raw.mqlLeads || []).find((l) => l.id === q.lead_id);
    push({
      evidence_id: `EVID_MQL_${String(q.lead_id).slice(0, 12)}`,
      source_engine: 'mql',
      record_id: String(q.lead_id),
      record_label: sanitizeUntrustedText(lead?.company_name || `${lead?.first_name || ''} ${lead?.last_name || ''}` || 'Lead', 80),
      summary: `Status: ${sanitizeUntrustedText(q.qualification_status, 40)} (${q.qualification_score ?? '--'}/100) · ${sanitizeUntrustedText(q.reasoning?.summary, 140)}`,
      target_url: `/product/revos/leads?leadId=${encodeURIComponent(q.lead_id)}`
    });
  });

  (raw.sqlEvidence || []).slice(0, 30).forEach((e) => {
    const id = e.evidence_object_id || e.id;
    if (!id) return;
    push({
      evidence_id: `EVID_SQL_${String(id).slice(0, 16)}`,
      source_engine: 'sql',
      record_id: String(e.assessment_id || id),
      record_label: `SQL ${sanitizeUntrustedText(e.dimension_code || 'Evidence', 30)}`,
      summary: sanitizeUntrustedText(e.evidence_content, 160),
      verification_status: String(e.validation_status || ''),
      target_url: `/product/revos/leads?col=sql`
    });
  });

  (raw.oqEvidence || []).slice(0, 30).forEach((e) => {
    const id = e.evidence_id || e.id;
    if (!id) return;
    push({
      evidence_id: `EVID_OQ_${String(id).slice(0, 16)}`,
      source_engine: 'oq',
      record_id: String(e.session_id || id),
      record_label: `OQ ${sanitizeUntrustedText(e.dimension_code || 'Evidence', 30)}`,
      summary: `${sanitizeUntrustedText(e.question_text, 70)}: ${sanitizeUntrustedText(e.answer_value, 90)}`,
      verification_status: String(e.evidence_strength || ''),
      target_url: `/product/revos/leads?col=opp`
    });
  });

  (raw.pipelineEvidence || []).slice(0, 40).forEach((e) => {
    const id = e.evidence_instance_id || e.evidence_object_id || e.id;
    if (!id || (e.pipeline_id && !validPipeIds.has(e.pipeline_id))) return;
    const canvasItem = canvasItems.find((c) => c.pipeline_id === e.pipeline_id);
    const linkTarget = canvasItem?.id || e.pipeline_id;
    push({
      evidence_id: String(e.evidence_instance_id || `EVID_PIPE_${String(id).slice(0, 14)}`),
      source_engine: 'pipeline',
      record_id: String(e.pipeline_id || id),
      record_label: sanitizeUntrustedText(canvasItem?.opportunity_name || canvasItem?.company_name || e.pipeline_id, 80),
      summary: sanitizeUntrustedText(e.evidence_statement, 170),
      verification_status: String(e.verification_status || ''),
      target_url: `/product/revos/pipeline?opportunityId=${encodeURIComponent(linkTarget || '')}`
    });
  });

  canvasItems.slice(0, 40).forEach((item) => {
    if (!item?.id) return;
    const isClosed =
      item.lifecycle_status === 'CLOSED_WON' ||
      item.lifecycle_status === 'CLOSED_LOST' ||
      item.pipeline_stage === 'Closed Won' ||
      item.pipeline_stage === 'Closed Lost';
    const evidKey = item.pipeline_id || item.id;
    push({
      evidence_id: `EVID_PIPE_REC_${String(evidKey).slice(0, 14)}`,
      source_engine: isClosed ? 'outcomes' : 'pipeline',
      record_id: String(evidKey),
      record_label: sanitizeUntrustedText(item.opportunity_name || item.company_name, 80),
      summary: `${item.origin} (${item.source}) · ${item.pipeline_stage} · ${item.currency} ${item.deal_value}${item.metadata?.closure_reason ? ` · Reason: ${sanitizeUntrustedText(item.metadata.closure_reason, 80)}` : ''}`,
      target_url: `/product/revos/pipeline?opportunityId=${encodeURIComponent(item.id)}${item.lead_id ? `&leadId=${encodeURIComponent(item.lead_id)}` : ''}`
    });
  });

  return items;
}

/**
 * Deterministic Stage 13 Validation Guard
 * Verifies every cited evidence_id against supplied evidence_registry, strips fabricated IDs,
 * and records warnings.
 */
export function validateRunOutputGrounding(
  run: Pick<RIAnalysisRun, 'insights' | 'recommendations' | 'evidence_registry' | 'maturity'>
): {
  sanitizedInsights: RIAnalysisRun['insights'];
  sanitizedRecommendations: RIAnalysisRun['recommendations'];
  validationReport: RIValidationReport;
} {
  const validEvidenceIds = new Set(run.evidence_registry.map((e) => e.evidence_id));
  const evidenceMap = new Map(run.evidence_registry.map((e) => [e.evidence_id, e]));
  const strippedSet = new Set<string>();
  const warnings: string[] = [];

  const sanitizedInsights = (run.insights || []).map((ins) => {
    const keptIds: string[] = [];
    (ins.evidence_ids || []).forEach((id) => {
      const clean = String(id || '').trim();
      if (validEvidenceIds.has(clean)) {
        keptIds.push(clean);
      } else if (clean) {
        strippedSet.add(clean);
      }
    });

    // Hydrate affected records strictly from validated evidence items if missing
    const affectedMap = new Map<string, { record_id: string; record_label: string; engine: string; target_url: string }>();
    (ins.affected_records || []).forEach((rec) => {
      if (rec?.record_id) affectedMap.set(rec.record_id, rec);
    });
    keptIds.forEach((eid) => {
      const ev = evidenceMap.get(eid);
      if (ev && !affectedMap.has(ev.record_id)) {
        affectedMap.set(ev.record_id, {
          record_id: ev.record_id,
          record_label: ev.record_label,
          engine: ev.source_engine,
          target_url: ev.target_url
        });
      }
    });

    if (ins.domain !== 'summary') {
      const domStatus = run.maturity.domain_readiness[ins.domain as RIDomainId]?.readiness_status;
      if (domStatus === 'insufficient_data') {
        warnings.push(`Insight "${ins.title}" targets domain "${ins.domain}" which has insufficient_data readiness.`);
      }
    }

    return {
      ...ins,
      evidence_ids: Array.from(new Set(keptIds)),
      affected_records: Array.from(affectedMap.values())
    };
  });

  const sanitizedRecommendations = (run.recommendations || []).map((rec) => {
    const keptIds: string[] = [];
    (rec.evidence_ids || []).forEach((id) => {
      const clean = String(id || '').trim();
      if (validEvidenceIds.has(clean)) {
        keptIds.push(clean);
      } else if (clean) {
        strippedSet.add(clean);
      }
    });
    return {
      ...rec,
      evidence_ids: Array.from(new Set(keptIds))
    };
  });

  if (strippedSet.size > 0) {
    warnings.push(`Removed ${strippedSet.size} unverified evidence reference(s) not present in the authoritative evidence registry.`);
  }

  return {
    sanitizedInsights,
    sanitizedRecommendations,
    validationReport: {
      validation_status: warnings.length > 0 ? 'passed_with_warnings' : 'passed',
      stripped_invalid_evidence_ids: Array.from(strippedSet),
      warnings,
      checked_at: new Date().toISOString()
    }
  };
}

/**
 * Check historical comparison compatibility between two saved analysis runs (Phase 8 §11)
 */
export function assessRunCompatibility(
  runA: Pick<RIAnalysisRunListItem, 'analysis_scope' | 'selected_domains' | 'filters' | 'prompt_architecture_version' | 'reasoning_strategy_version'>,
  runB: Pick<RIAnalysisRunListItem, 'analysis_scope' | 'selected_domains' | 'filters' | 'prompt_architecture_version' | 'reasoning_strategy_version'>
): { status: RIVersionCompatibilityStatus; notes: string[] } {
  const notes: string[] = [];
  if (
    runA.prompt_architecture_version !== runB.prompt_architecture_version ||
    runA.reasoning_strategy_version !== runB.reasoning_strategy_version
  ) {
    notes.push(
      `Methodology version mismatch (${runA.prompt_architecture_version}/${runA.reasoning_strategy_version} vs ${runB.prompt_architecture_version}/${runB.reasoning_strategy_version}).`
    );
    return { status: 'Incompatible', notes };
  }

  const domainsA = [...(runA.selected_domains || [])].sort().join(',');
  const domainsB = [...(runB.selected_domains || [])].sort().join(',');
  const filtersA = JSON.stringify(runA.filters || {});
  const filtersB = JSON.stringify(runB.filters || {});

  if (runA.analysis_scope !== runB.analysis_scope || domainsA !== domainsB) {
    notes.push('Selected domain scopes differ; compare overlapping domains only.');
  }
  if (filtersA !== filtersB) {
    notes.push('Applied business filters differ between runs.');
  }

  if (notes.length > 0) {
    return { status: 'Partially Compatible', notes };
  }
  return { status: 'Compatible', notes: ['Full schema, methodology, domain scope, and filter match.'] };
}
