import { supabase } from '../../../../lib/supabase';
import type { PipelineCardItem } from '../../pipeline/components/PipelineCard';
import {
  isPipelineItemClosed,
  loadCanonicalPipelinePortfolio
} from '../../pipeline/services/pipelinePortfolioLoader';
import {
  getActiveRevOSOrganizationId,
  getScopedStorageItem,
  resolveAuthenticatedRevOSUserId,
  subscribeRevOSOrgChange,
  subscribeRevOSUserChange
} from '../../utils/userIsolation';
import {
  RevOSVisibilityContext,
  RevOSVisibilityScope,
  clampVisibilityScope,
  getExplicitShareLevel,
  isRecordVisibleInScope,
  loadRevOSVisibilityContext
} from '../../utils/visibilityScope';

export interface DashboardFetchOptions {
  scope?: RevOSVisibilityScope;
  visibilityCtx?: RevOSVisibilityContext | null;
}

export type EngineBranchStatus = 'ready' | 'error' | 'permission_denied';

export interface EngineBranchResult<T> {
  status: EngineBranchStatus;
  errorMessage?: string;
  data: T | null;
}

export interface GtmOngoingItem {
  id: string;
  title: string;
  marketSegment: string;
  currentStep: number;
  stageName: string;
  readinessScore: number | null;
  attentionNeeded: boolean;
  attentionReason?: string;
  updatedAt: string;
  targetUrl: string;
}

export interface GtmosDashboardData {
  totalStrategies: number;
  activeStrategies: number;
  completedStrategies: number;
  needsAttentionCount: number;
  averageReadinessScore: number | null;
  ongoingStrategies: GtmOngoingItem[];
  activities: RevOSActivityItem[];
}

export interface LeadOngoingItem {
  id: string;
  contactName: string;
  companyName: string;
  jobTitle?: string;
  stageLabel: 'Nurture' | 'MQL' | 'SQL' | 'Opportunity' | 'Disqualified';
  statusRaw: string;
  score: number | null;
  attentionNeeded: boolean;
  attentionReason?: string;
  updatedAt: string;
  targetUrl: string;
}

export interface EligibleSqlLeadItem {
  id: string;
  contactName: string;
  companyName: string;
  jobTitle?: string;
  score: number | null;
  updatedAt: string;
  targetUrl: string;
}

export interface LeadsDashboardData {
  totalLeads: number;
  activeLeadsCount: number;
  mqlCount: number;
  sqlCount: number;
  convertedOpportunitiesCount: number;
  disqualifiedCount: number;
  mqlToSqlRate: number | null;
  ongoingLeads: LeadOngoingItem[];
  eligibleSqlLeads: EligibleSqlLeadItem[];
  activities: RevOSActivityItem[];
}

export interface PipelineOngoingItem {
  pipelineId: string;
  opportunityId?: string;
  leadId?: string;
  opportunityName: string;
  customerName: string;
  dealValue: number;
  currency: string;
  pipelineStage: string;
  salesStage: string;
  winability: number | null;
  healthStatus: 'STRONG' | 'HEALTHY' | 'MODERATE' | 'AT_RISK' | 'CRITICAL' | 'UNASSESSED';
  attentionNeeded: boolean;
  attentionReason?: string;
  updatedAt: string;
  targetUrl: string;
}

export interface PipelineDashboardData {
  totalOpportunities: number;
  activeOpportunitiesCount: number;
  closedWonCount: number;
  closedLostCount: number;
  assessedActiveCount: number;
  averageWinability: number | null;
  highRiskCount: number;
  totalPipelineValue: number | null;
  currency: string | null;
  hasMixedCurrencies: boolean;
  currencyBreakdown: Array<{ currency: string; totalValue: number; count: number }>;
  ongoingOpportunities: PipelineOngoingItem[];
  activities: RevOSActivityItem[];
}

export type ActivityEngine = 'gtmos' | 'leads' | 'pipeline';

export interface RevOSActivityItem {
  id: string;
  engine: ActivityEngine;
  title: string;
  subtitle: string;
  timestamp: string;
  targetUrl: string;
}

export type DashboardAdoptionState = 'first_time' | 'progressive' | 'active';

export interface RevOSDashboardSnapshot {
  userId: string | null;
  organizationId?: string | null;
  scope?: RevOSVisibilityScope;
  fetchedAt: string;
  gtmos: EngineBranchResult<GtmosDashboardData>;
  leads: EngineBranchResult<LeadsDashboardData>;
  pipeline: EngineBranchResult<PipelineDashboardData>;
  adoptionState: DashboardAdoptionState;
  recentActivities: RevOSActivityItem[];
}

export const GTMOS_STAGE_NAMES: Record<number, string> = {
  1: 'Workspace Config',
  2: 'Company Info',
  3: 'Product Segment',
  4: 'Business Plan',
  5: 'Market Info',
  6: 'Customer Base',
  7: 'Current GTM',
  8: 'Execution Force',
  9: 'Metrics Ledger',
  10: 'AI Reasoning',
  11: 'GTM Strategy Draft',
  12: 'GTM Strategy Canvas',
  13: 'Revenue Decomposition',
  14: 'GTM Simulation',
  15: 'GTM Execution Engine',
  16: 'Execution Pipeline',
  17: 'Execution Dashboard',
  18: 'Defense Audit',
  19: 'Pivotal Actions',
  20: 'Execution Insights',
  21: 'Executive Dashboard',
  22: 'GTM Report'
};

export function getGtmosStageName(step: number): string {
  const clamped = Math.min(Math.max(Math.round(step || 1), 1), 22);
  return GTMOS_STAGE_NAMES[clamped] || `Phase ${clamped}`;
}

export function isGtmosStrategyCompleted(rawInput: any, structuredIntel?: any): boolean {
  const raw = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const intel = structuredIntel && typeof structuredIntel === 'object' ? structuredIntel : {};
  const step = Number(raw.currentStep || 1);
  const explicitStatus = String(raw.status || intel.status || '')
    .trim()
    .toLowerCase();

  if (explicitStatus === 'completed' || explicitStatus === 'archived' || explicitStatus === 'done') {
    return true;
  }
  return step >= 22;
}

export function formatCompactCurrency(
  amount: number | null | undefined,
  currency = 'USD'
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '--';
  const code = (currency || 'USD').toUpperCase();
  const abs = Math.abs(amount);
  const symbolMap: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    CAD: 'CA$',
    AUD: 'A$'
  };
  const prefix = symbolMap[code] ?? `${code} `;
  if (abs >= 1_000_000_000) {
    return `${prefix}${(amount / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  }
  if (abs >= 1_000_000) {
    return `${prefix}${(amount / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${prefix}${(amount / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${prefix}${Math.round(amount).toLocaleString()}`;
}

export function classifyDashboardError(err: any): {
  status: 'error' | 'permission_denied';
  message: string;
} {
  const code = String(err?.code || '').trim();
  const statusNum = Number(err?.status || err?.statusCode || 0);
  const rawMsg = String(err?.message || err || '').trim();
  const lower = rawMsg.toLowerCase();

  if (
    code === '42501' ||
    code === 'PGRST301' ||
    statusNum === 401 ||
    statusNum === 403 ||
    lower.includes('permission denied') ||
    lower.includes('row-level security') ||
    lower.includes('unauthorized') ||
    lower.includes('jwt')
  ) {
    return {
      status: 'permission_denied',
      message: 'Access restricted for the current workspace session.'
    };
  }

  return {
    status: 'error',
    message: rawMsg || 'Unable to load workspace intelligence from the database.'
  };
}

function toTimestampMs(val: any): number {
  if (!val) return 0;
  const parsed = new Date(val).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function toIsoOrFallback(val: any, fallback = ''): string {
  const ms = toTimestampMs(val);
  return ms > 0 ? new Date(ms).toISOString() : fallback;
}

export function buildGtmosDashboardData(rows: any[]): GtmosDashboardData {
  // Exact 1-to-1 parity with GTMOSModule "GTM Strategy List":
  // every row owned by creator_id in revos_gtmos_strategies is an active listed strategy.
  const listedStrategies = (Array.isArray(rows) ? rows : []).filter((r) => Boolean(r && r.id));

  let completedStrategies = 0;
  let needsAttentionCount = 0;
  const readinessValues: number[] = [];
  const ongoing: GtmOngoingItem[] = [];
  const activities: RevOSActivityItem[] = [];

  listedStrategies.forEach((row) => {
    const raw = row.raw_input && typeof row.raw_input === 'object' ? row.raw_input : {};
    const intel =
      row.structured_intelligence && typeof row.structured_intelligence === 'object'
        ? row.structured_intelligence
        : {};
    const step = Math.min(Math.max(Number(raw.currentStep || 1), 1), 22);
    const reportPhaseReached = isGtmosStrategyCompleted(raw, intel);
    const readinessRaw = intel.readinessScore;
    const readinessScore =
      typeof readinessRaw === 'number' && Number.isFinite(readinessRaw)
        ? Math.round(readinessRaw)
        : null;

    if (readinessScore !== null) {
      readinessValues.push(readinessScore);
    }

    if (reportPhaseReached) {
      completedStrategies += 1;
    }

    const updatedAt = toIsoOrFallback(row.updated_at || row.created_at);
    const createdAt = toIsoOrFallback(row.created_at);
    const title = String(row.title || 'Untitled Sandbox GTM').trim();
    const marketSegment = String(row.market_segment || 'General B2B').trim();
    const vulnCount = Array.isArray(intel.aiVulnerabilities) ? intel.aiVulnerabilities.length : 0;

    let attentionNeeded = false;
    let attentionReason: string | undefined;

    if (readinessScore !== null && readinessScore < 65) {
      attentionNeeded = true;
      attentionReason = `Readiness ${readinessScore}% (<65%)`;
    } else if (vulnCount > 0) {
      attentionNeeded = true;
      attentionReason = `${vulnCount} risk flag${vulnCount > 1 ? 's' : ''} detected`;
    } else if (step <= 1) {
      attentionNeeded = true;
      attentionReason = 'Onboarding setup pending';
    }

    if (attentionNeeded) {
      needsAttentionCount += 1;
    }

    ongoing.push({
      id: row.id,
      title,
      marketSegment,
      currentStep: step,
      stageName: getGtmosStageName(step),
      readinessScore,
      attentionNeeded,
      attentionReason,
      updatedAt,
      targetUrl: `/product/revos/gtmos?projectId=${encodeURIComponent(row.id)}&resume=true`
    });

    if (updatedAt) {
      activities.push({
        id: `gtmos-upd-${row.id}-${updatedAt}`,
        engine: 'gtmos',
        title: `GTM Strategy updated: ${title}`,
        subtitle: `Phase ${step}/22 · ${getGtmosStageName(step)}`,
        timestamp: updatedAt,
        targetUrl: `/product/revos/gtmos?projectId=${encodeURIComponent(row.id)}&resume=true`
      });
    }
    if (createdAt && Math.abs(toTimestampMs(updatedAt) - toTimestampMs(createdAt)) > 60_000) {
      activities.push({
        id: `gtmos-crt-${row.id}-${createdAt}`,
        engine: 'gtmos',
        title: `GTM Strategy created: ${title}`,
        subtitle: marketSegment,
        timestamp: createdAt,
        targetUrl: `/product/revos/gtmos?projectId=${encodeURIComponent(row.id)}`
      });
    }
  });

  ongoing.sort((a, b) => {
    if (a.attentionNeeded !== b.attentionNeeded) return a.attentionNeeded ? -1 : 1;
    return toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt);
  });

  const averageReadinessScore =
    readinessValues.length > 0
      ? Math.round(readinessValues.reduce((sum, val) => sum + val, 0) / readinessValues.length)
      : null;

  return {
    totalStrategies: listedStrategies.length,
    activeStrategies: listedStrategies.length,
    completedStrategies,
    needsAttentionCount,
    averageReadinessScore,
    ongoingStrategies: ongoing,
    activities
  };
}

export interface BuildLeadsInput {
  leads: any[];
  qualResults: any[];
  mqlSqlPromos: any[];
  sqlOppPromos: any[];
  deletedLeadIds?: Set<string>;
  scopedHandoverLeadIds?: Set<string>;
  scopedSqlOppLeadIds?: Set<string>;
}

export function buildLeadsDashboardData(input: BuildLeadsInput): LeadsDashboardData {
  const deletedSet = input.deletedLeadIds ?? new Set<string>();
  const scopedHandoverSet = input.scopedHandoverLeadIds ?? new Set<string>();
  const scopedSqlOppSet = input.scopedSqlOppLeadIds ?? new Set<string>();

  const activeLeadsPool = (Array.isArray(input.leads) ? input.leads : []).filter(
    (l) => l && l.id && !deletedSet.has(l.id)
  );

  const qualByLeadId = new Map<string, any>();
  (Array.isArray(input.qualResults) ? input.qualResults : []).forEach((q) => {
    if (!q?.lead_id) return;
    const prev = qualByLeadId.get(q.lead_id);
    if (!prev || toTimestampMs(q.evaluated_at) >= toTimestampMs(prev.evaluated_at)) {
      qualByLeadId.set(q.lead_id, q);
    }
  });

  const mqlPromoByLeadId = new Map<string, any>();
  (Array.isArray(input.mqlSqlPromos) ? input.mqlSqlPromos : []).forEach((p) => {
    if (p?.lead_id) mqlPromoByLeadId.set(p.lead_id, p);
  });

  const oppPromoByLeadId = new Map<string, any>();
  (Array.isArray(input.sqlOppPromos) ? input.sqlOppPromos : []).forEach((p) => {
    if (p?.lead_id) oppPromoByLeadId.set(p.lead_id, p);
  });

  let unprocessedLeadLabelCount = 0;
  let mqlCount = 0;
  let sqlCount = 0;
  let convertedOpportunitiesCount = 0;
  let disqualifiedCount = 0;

  const ongoingLeads: Array<LeadOngoingItem & { priorityWeight: number }> = [];
  const eligibleSqlLeads: EligibleSqlLeadItem[] = [];
  const activities: RevOSActivityItem[] = [];

  activeLeadsPool.forEach((lead) => {
    const statusRaw = String(lead.status || 'New').trim();
    const qual = qualByLeadId.get(lead.id);
    const recs = qual?.recommendations;
    const handoverTicket =
      recs && typeof recs === 'object' && !Array.isArray(recs) ? recs.handover_ticket : null;
    const hasHandover =
      Boolean(handoverTicket) ||
      scopedHandoverSet.has(lead.id) ||
      lead.handover_status === 'Handover to Sales';

    // Exact match to LeadCanvas.tsx column & tag definitions:
    const isQual = Boolean(
      statusRaw && (statusRaw.includes('Qualified') || statusRaw === 'Highly Qualified MQL')
    );
    const isDisqualified = statusRaw.includes('Disqualified');
    const isNurture = statusRaw.includes('Nurture');

    const isOpp = Boolean(
      sqlOppSetCheck(lead, oppPromoByLeadId, scopedSqlOppSet)
    );
    const isSql = statusRaw === 'SQL' || mqlPromoByLeadId.has(lead.id);

    // Lead Column in LeadCanvas renders "Lead" badge when none of Handover / MQL / Nurture / Disqualified (or SQL/Opp) apply
    const isUnprocessedLeadLabel =
      !hasHandover && !isQual && !isNurture && !isDisqualified && !isSql && !isOpp;

    if (isUnprocessedLeadLabel) {
      unprocessedLeadLabelCount += 1;
    }
    if (isDisqualified) {
      disqualifiedCount += 1;
    }
    if (hasHandover) {
      mqlCount += 1;
    }
    if (isSql) {
      sqlCount += 1;
    }
    if (isOpp) {
      convertedOpportunitiesCount += 1;
    }

    const contactName =
      `${lead.first_name || ''} ${lead.last_name || ''}`.trim() ||
      lead.email ||
      'Unnamed Contact';
    const companyName = String(lead.company_name || 'Unknown Account').trim();
    const score =
      typeof qual?.qualification_score === 'number' && Number.isFinite(qual.qualification_score)
        ? Math.round(qual.qualification_score)
        : null;
    const updatedAt = toIsoOrFallback(lead.updated_at || lead.created_at);

    if (isSql && !isOpp && !isDisqualified) {
      eligibleSqlLeads.push({
        id: lead.id,
        contactName,
        companyName,
        jobTitle: lead.job_title || undefined,
        score,
        updatedAt,
        targetUrl: `/product/revos/leads?action=qualify_sql&leadId=${encodeURIComponent(lead.id)}`
      });
    }

    // "Active Leads under qualification" = all leads beside unprocessed "Lead"-labeled leads in Lead Canvas Lead Column
    if (!isUnprocessedLeadLabel) {
      if (isOpp) {
        ongoingLeads.push({
          id: lead.id,
          contactName,
          companyName,
          jobTitle: lead.job_title || undefined,
          stageLabel: 'Opportunity',
          statusRaw,
          score,
          attentionNeeded: false,
          attentionReason: 'Promoted to Opportunity',
          updatedAt,
          targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=opp`,
          priorityWeight: 2
        });
      } else if (isSql) {
        ongoingLeads.push({
          id: lead.id,
          contactName,
          companyName,
          jobTitle: lead.job_title || undefined,
          stageLabel: 'SQL',
          statusRaw,
          score,
          attentionNeeded: true,
          attentionReason: 'Ready for Opportunity qualification',
          updatedAt,
          targetUrl: `/product/revos/leads?action=qualify_sql&leadId=${encodeURIComponent(lead.id)}`,
          priorityWeight: 4
        });
      } else if (hasHandover) {
        ongoingLeads.push({
          id: lead.id,
          contactName,
          companyName,
          jobTitle: lead.job_title || undefined,
          stageLabel: 'MQL',
          statusRaw,
          score,
          attentionNeeded: true,
          attentionReason: 'Handed over · Ready for SQL',
          updatedAt,
          targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=mql`,
          priorityWeight: 3
        });
      } else if (isQual) {
        ongoingLeads.push({
          id: lead.id,
          contactName,
          companyName,
          jobTitle: lead.job_title || undefined,
          stageLabel: 'MQL',
          statusRaw,
          score,
          attentionNeeded: true,
          attentionReason: 'Qualified · Ready for handover',
          updatedAt,
          targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=lead`,
          priorityWeight: 3
        });
      } else if (isNurture) {
        ongoingLeads.push({
          id: lead.id,
          contactName,
          companyName,
          jobTitle: lead.job_title || undefined,
          stageLabel: 'Nurture',
          statusRaw,
          score,
          attentionNeeded: false,
          attentionReason: 'In MQL nurture track',
          updatedAt,
          targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=lead`,
          priorityWeight: 1
        });
      } else if (isDisqualified) {
        ongoingLeads.push({
          id: lead.id,
          contactName,
          companyName,
          jobTitle: lead.job_title || undefined,
          stageLabel: 'Disqualified',
          statusRaw,
          score,
          attentionNeeded: false,
          attentionReason: 'Disqualified in MQL review',
          updatedAt,
          targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=lead`,
          priorityWeight: 0
        });
      }
    }

    const createdAt = toIsoOrFallback(lead.created_at);
    if (createdAt) {
      activities.push({
        id: `lead-crt-${lead.id}-${createdAt}`,
        engine: 'leads',
        title: `Lead added: ${contactName}`,
        subtitle: companyName,
        timestamp: createdAt,
        targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=${isOpp ? 'opp' : isSql ? 'sql' : hasHandover ? 'mql' : 'lead'}`
      });
    }

    const evaluatedAt = toIsoOrFallback(qual?.evaluated_at);
    if (evaluatedAt) {
      activities.push({
        id: `lead-eval-${lead.id}-${evaluatedAt}`,
        engine: 'leads',
        title: `MQL evaluated: ${contactName}`,
        subtitle: `${qual.qualification_status || 'Evaluated'}${score !== null ? ` (${score}/100)` : ''}`,
        timestamp: evaluatedAt,
        targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=${hasHandover ? 'mql' : 'lead'}`
      });
    }

    const sqlPromo = mqlPromoByLeadId.get(lead.id);
    const sqlPromoTs = toIsoOrFallback(sqlPromo?.promoted_at);
    if (sqlPromoTs) {
      activities.push({
        id: `lead-sql-${lead.id}-${sqlPromoTs}`,
        engine: 'leads',
        title: `Lead promoted to SQL: ${contactName}`,
        subtitle: companyName,
        timestamp: sqlPromoTs,
        targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=sql`
      });
    }

    const oppPromo = oppPromoByLeadId.get(lead.id);
    const oppPromoTs = toIsoOrFallback(oppPromo?.promoted_at || oppPromo?.updated_at);
    if (oppPromoTs) {
      activities.push({
        id: `lead-opp-${lead.id}-${oppPromoTs}`,
        engine: 'leads',
        title: `SQL promoted to Opportunity: ${companyName}`,
        subtitle: contactName,
        timestamp: oppPromoTs,
        targetUrl: `/product/revos/leads?leadId=${encodeURIComponent(lead.id)}&col=opp`
      });
    }
  });

  ongoingLeads.sort((a, b) => {
    if (b.priorityWeight !== a.priorityWeight) return b.priorityWeight - a.priorityWeight;
    return toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt);
  });

  eligibleSqlLeads.sort((a, b) => toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt));

  const totalLeads = activeLeadsPool.length;
  const activeLeadsCount = Math.max(0, totalLeads - unprocessedLeadLabelCount);
  // Matches LeadCanvas MQL -> SQL ratio: sqlLeads.length / mqlLeads.length
  const mqlToSqlRate = mqlCount > 0 ? Math.round((sqlCount / mqlCount) * 100) : null;

  return {
    totalLeads,
    activeLeadsCount,
    mqlCount,
    sqlCount,
    convertedOpportunitiesCount,
    disqualifiedCount,
    mqlToSqlRate,
    ongoingLeads: ongoingLeads.map(({ priorityWeight: _w, ...rest }) => rest),
    eligibleSqlLeads,
    activities
  };
}

function sqlOppSetCheck(
  lead: any,
  oppPromoByLeadId: Map<string, any>,
  scopedSqlOppSet: Set<string>
): boolean {
  return (
    String(lead.status || '').trim() === 'Opportunity' ||
    lead.is_opportunity === true ||
    oppPromoByLeadId.has(lead.id) ||
    scopedSqlOppSet.has(lead.id)
  );
}

export function buildPipelineDashboardData(input: {
  opportunities: any[];
  assessments: any[];
  deletedPipelineIds?: Set<string>;
  deletedOppIds?: Set<string>;
  deletedLeadIds?: Set<string>;
}): PipelineDashboardData {
  const deletedPipeSet = input.deletedPipelineIds ?? new Set<string>();
  const deletedOppSet = input.deletedOppIds ?? new Set<string>();
  const deletedLeadSet = input.deletedLeadIds ?? new Set<string>();

  const validOpportunities = (Array.isArray(input.opportunities) ? input.opportunities : []).filter(
    (opp) => {
      if (!opp?.pipeline_id) return false;
      if (deletedPipeSet.has(opp.pipeline_id)) return false;
      if (opp.opportunity_id && deletedOppSet.has(opp.opportunity_id)) return false;
      if (opp.lead_id && deletedLeadSet.has(opp.lead_id)) return false;
      return true;
    }
  );

  // Deduplicate assessments strictly by pipeline_id -> highest assessment_sequence
  const latestAssessmentByPipeId = new Map<string, any>();
  (Array.isArray(input.assessments) ? input.assessments : []).forEach((assess) => {
    if (!assess?.pipeline_id) return;
    const statusLower = String(assess.assessment_status || 'COMPLETED').toLowerCase();
    if (statusLower === 'failed' || statusLower === 'cancelled') return;

    const prev = latestAssessmentByPipeId.get(assess.pipeline_id);
    if (!prev) {
      latestAssessmentByPipeId.set(assess.pipeline_id, assess);
      return;
    }
    const seqA = Number(assess.assessment_sequence || 0);
    const seqB = Number(prev.assessment_sequence || 0);
    if (seqA > seqB) {
      latestAssessmentByPipeId.set(assess.pipeline_id, assess);
    } else if (seqA === seqB) {
      const tsA = toTimestampMs(assess.completed_at || assess.updated_at || assess.created_at);
      const tsB = toTimestampMs(prev.completed_at || prev.updated_at || prev.created_at);
      if (tsA >= tsB) {
        latestAssessmentByPipeId.set(assess.pipeline_id, assess);
      }
    }
  });

  let activeOpportunitiesCount = 0;
  let closedWonCount = 0;
  let closedLostCount = 0;
  let highRiskCount = 0;
  const activeWinabilities: number[] = [];

  const currencyTotals = new Map<string, { totalValue: number; count: number }>();
  const ongoing: Array<PipelineOngoingItem & { riskPriority: number }> = [];
  const activities: RevOSActivityItem[] = [];

  validOpportunities.forEach((opp) => {
    const lifecycle = String(opp.lifecycle_status || 'ACTIVE').toUpperCase();
    const pipelineStage = String(opp.pipeline_stage || 'Active Assessment').trim();
    const salesStage = String(opp.sales_stage || 'Discovery & Solutioning').trim();
    const isClosedWon = lifecycle === 'CLOSED_WON' || pipelineStage === 'Closed Won';
    const isClosedLost = lifecycle === 'CLOSED_LOST' || pipelineStage === 'Closed Lost';
    const isClosed = isClosedWon || isClosedLost;

    if (isClosedWon) closedWonCount += 1;
    if (isClosedLost) closedLostCount += 1;

    const latestAssess = latestAssessmentByPipeId.get(opp.pipeline_id);
    const rawWin = latestAssess?.risk_adjusted_winability;
    const parsedWin =
      rawWin !== null && rawWin !== undefined && Number.isFinite(Number(rawWin))
        ? Math.round(Number(rawWin))
        : null;
    const rawHealth = String(latestAssess?.pipeline_health || '').toUpperCase();
    const healthStatus: PipelineOngoingItem['healthStatus'] =
      rawHealth === 'STRONG' ||
      rawHealth === 'HEALTHY' ||
      rawHealth === 'MODERATE' ||
      rawHealth === 'AT_RISK' ||
      rawHealth === 'CRITICAL'
        ? (rawHealth as PipelineOngoingItem['healthStatus'])
        : 'UNASSESSED';

    const dealValue = Number.isFinite(Number(opp.deal_value)) ? Number(opp.deal_value) : 0;
    const currency = String(opp.currency || 'USD').toUpperCase();
    const oppName = String(opp.opportunity_name || opp.customer_name || 'Untitled Opportunity').trim();
    const customerName = String(opp.customer_name || 'Enterprise Account').trim();
    const updatedAt = toIsoOrFallback(opp.updated_at || opp.created_at);
    const assessTs = toIsoOrFallback(
      latestAssess?.completed_at || latestAssess?.updated_at || latestAssess?.created_at
    );

    const targetUrl = opp.opportunity_id
      ? `/product/revos/pipeline?opportunityId=${encodeURIComponent(opp.opportunity_id)}${
          opp.lead_id ? `&leadId=${encodeURIComponent(opp.lead_id)}` : ''
        }`
      : `/product/revos/pipeline?opportunityId=${encodeURIComponent(opp.pipeline_id)}`;

    if (!isClosed) {
      activeOpportunitiesCount += 1;
      if (parsedWin !== null) {
        activeWinabilities.push(parsedWin);
      }

      const prevCurr = currencyTotals.get(currency) || { totalValue: 0, count: 0 };
      currencyTotals.set(currency, {
        totalValue: prevCurr.totalValue + dealValue,
        count: prevCurr.count + 1
      });

      const isHighRisk = healthStatus === 'AT_RISK' || healthStatus === 'CRITICAL';
      if (isHighRisk) {
        highRiskCount += 1;
      }

      const riskPriority =
        healthStatus === 'CRITICAL'
          ? 5
          : healthStatus === 'AT_RISK'
            ? 4
            : healthStatus === 'UNASSESSED'
              ? 3
              : healthStatus === 'MODERATE'
                ? 2
                : 1;

      ongoing.push({
        pipelineId: opp.pipeline_id,
        opportunityId: opp.opportunity_id || undefined,
        leadId: opp.lead_id || undefined,
        opportunityName: oppName,
        customerName,
        dealValue,
        currency,
        pipelineStage,
        salesStage,
        winability: parsedWin,
        healthStatus,
        attentionNeeded: isHighRisk || healthStatus === 'UNASSESSED',
        attentionReason:
          healthStatus === 'CRITICAL'
            ? 'Critical pipeline risk'
            : healthStatus === 'AT_RISK'
              ? 'At-risk winability'
              : healthStatus === 'UNASSESSED'
                ? 'Assessment pending'
                : undefined,
        updatedAt: assessTs && toTimestampMs(assessTs) > toTimestampMs(updatedAt) ? assessTs : updatedAt,
        targetUrl,
        riskPriority
      });
    }

    const createdAt = toIsoOrFallback(opp.created_at);
    if (createdAt) {
      activities.push({
        id: `pipe-crt-${opp.pipeline_id}-${createdAt}`,
        engine: 'pipeline',
        title: `Opportunity added to Pipeline: ${oppName}`,
        subtitle: `${customerName} · ${formatCompactCurrency(dealValue, currency)}`,
        timestamp: createdAt,
        targetUrl
      });
    }

    if (assessTs && parsedWin !== null) {
      activities.push({
        id: `pipe-assess-${opp.pipeline_id}-${latestAssess.assessment_id || assessTs}`,
        engine: 'pipeline',
        title: `Pipeline assessment completed: ${oppName}`,
        subtitle: `Winability ${parsedWin}% · ${healthStatus.replace('_', ' ')}`,
        timestamp: assessTs,
        targetUrl
      });
    }

    if (isClosed && updatedAt) {
      activities.push({
        id: `pipe-closed-${opp.pipeline_id}-${updatedAt}`,
        engine: 'pipeline',
        title: `Opportunity ${isClosedWon ? 'Closed Won' : 'Closed Lost'}: ${oppName}`,
        subtitle: customerName,
        timestamp: updatedAt,
        targetUrl
      });
    }
  });

  ongoing.sort((a, b) => {
    if (b.riskPriority !== a.riskPriority) return b.riskPriority - a.riskPriority;
    return toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt);
  });

  const averageWinability =
    activeWinabilities.length > 0
      ? Math.round(activeWinabilities.reduce((sum, w) => sum + w, 0) / activeWinabilities.length)
      : null;

  const currencyBreakdown = Array.from(currencyTotals.entries()).map(([currency, info]) => ({
    currency,
    totalValue: info.totalValue,
    count: info.count
  }));

  const hasMixedCurrencies = currencyBreakdown.length > 1;
  const totalPipelineValue =
    currencyBreakdown.length === 1
      ? currencyBreakdown[0].totalValue
      : currencyBreakdown.length === 0
        ? 0
        : null;
  const currency = currencyBreakdown.length === 1 ? currencyBreakdown[0].currency : null;

  return {
    totalOpportunities: validOpportunities.length,
    activeOpportunitiesCount,
    closedWonCount,
    closedLostCount,
    assessedActiveCount: activeWinabilities.length,
    averageWinability,
    highRiskCount,
    totalPipelineValue,
    currency,
    hasMixedCurrencies,
    currencyBreakdown,
    ongoingOpportunities: ongoing.map(({ riskPriority: _p, ...rest }) => rest),
    activities
  };
}

export function buildPipelineDashboardDataFromCanvasItems(
  canvasItems: PipelineCardItem[]
): PipelineDashboardData {
  const validItems = (Array.isArray(canvasItems) ? canvasItems : []).filter((item) =>
    Boolean(item && item.id)
  );

  let activeOpportunitiesCount = 0;
  let closedWonCount = 0;
  let closedLostCount = 0;
  let highRiskCount = 0;
  const activeWinabilities: number[] = [];

  const currencyTotals = new Map<string, { totalValue: number; count: number }>();
  const ongoing: Array<PipelineOngoingItem & { riskPriority: number }> = [];
  const activities: RevOSActivityItem[] = [];

  validItems.forEach((item) => {
    const pipeOpp = item.pipeline_opp;
    const lifecycle = String(pipeOpp?.lifecycle_status || 'ACTIVE').toUpperCase();
    const pipelineStage = String(item.pipeline_stage || pipeOpp?.pipeline_stage || 'Qualification').trim();
    const salesStage = String(item.opportunity_stage || pipeOpp?.sales_stage || 'Emerging Opportunity').trim();

    const isClosedWon = lifecycle === 'CLOSED_WON' || pipelineStage === 'Closed Won';
    const isClosedLost = lifecycle === 'CLOSED_LOST' || pipelineStage === 'Closed Lost';
    const isClosed = isClosedWon || isClosedLost || isPipelineItemClosed(item);

    if (isClosedWon) closedWonCount += 1;
    if (isClosedLost) closedLostCount += 1;

    const candidateAssess = pipeOpp?.latest_assessment;
    const assessStatusLower = String(candidateAssess?.assessment_status || 'COMPLETED').toLowerCase();
    const latestAssess =
      candidateAssess && assessStatusLower !== 'failed' && assessStatusLower !== 'cancelled'
        ? candidateAssess
        : undefined;

    const rawWin = latestAssess?.risk_adjusted_winability;
    const parsedWin =
      rawWin !== null && rawWin !== undefined && Number.isFinite(Number(rawWin))
        ? Math.round(Number(rawWin))
        : null;
    const rawHealth = String(latestAssess?.pipeline_health || '').toUpperCase();
    const healthStatus: PipelineOngoingItem['healthStatus'] =
      rawHealth === 'STRONG' ||
      rawHealth === 'HEALTHY' ||
      rawHealth === 'MODERATE' ||
      rawHealth === 'AT_RISK' ||
      rawHealth === 'CRITICAL'
        ? (rawHealth as PipelineOngoingItem['healthStatus'])
        : 'UNASSESSED';

    const dealValue = Number.isFinite(Number(item.estimated_value)) ? Number(item.estimated_value) : 0;
    const currency = String(pipeOpp?.currency || 'USD').toUpperCase();
    const oppName = String(
      item.opportunity_name || item.company_name || 'Untitled Opportunity'
    ).trim();
    const customerName = String(item.company_name || 'Enterprise Account').trim();

    const updatedAt = toIsoOrFallback(pipeOpp?.updated_at || pipeOpp?.created_at);
    const assessTs = toIsoOrFallback(
      latestAssess?.completed_at || latestAssess?.updated_at || latestAssess?.created_at
    );

    const targetUrl = `/product/revos/pipeline?opportunityId=${encodeURIComponent(item.id)}${
      item.lead_id ? `&leadId=${encodeURIComponent(item.lead_id)}` : ''
    }&source=pipeline_canvas`;

    if (!isClosed) {
      activeOpportunitiesCount += 1;
      if (parsedWin !== null) {
        activeWinabilities.push(parsedWin);
      }

      const prevCurr = currencyTotals.get(currency) || { totalValue: 0, count: 0 };
      currencyTotals.set(currency, {
        totalValue: prevCurr.totalValue + dealValue,
        count: prevCurr.count + 1
      });

      const isHighRisk = healthStatus === 'AT_RISK' || healthStatus === 'CRITICAL';
      if (isHighRisk) {
        highRiskCount += 1;
      }

      const riskPriority =
        healthStatus === 'CRITICAL'
          ? 5
          : healthStatus === 'AT_RISK'
            ? 4
            : healthStatus === 'UNASSESSED'
              ? 3
              : healthStatus === 'MODERATE'
                ? 2
                : 1;

      ongoing.push({
        pipelineId: pipeOpp?.pipeline_id || item.id,
        opportunityId: pipeOpp?.opportunity_id || item.id,
        leadId: item.lead_id || pipeOpp?.lead_id || undefined,
        opportunityName: oppName,
        customerName,
        dealValue,
        currency,
        pipelineStage,
        salesStage,
        winability: parsedWin,
        healthStatus,
        attentionNeeded: isHighRisk || healthStatus === 'UNASSESSED',
        attentionReason:
          healthStatus === 'CRITICAL'
            ? 'Critical pipeline risk'
            : healthStatus === 'AT_RISK'
              ? 'At-risk winability'
              : healthStatus === 'UNASSESSED'
                ? 'Assessment pending'
                : undefined,
        updatedAt: assessTs && toTimestampMs(assessTs) > toTimestampMs(updatedAt) ? assessTs : updatedAt,
        targetUrl,
        riskPriority
      });
    }

    const itemKey = pipeOpp?.pipeline_id || item.id;
    const createdAt = toIsoOrFallback(pipeOpp?.created_at);
    if (createdAt) {
      activities.push({
        id: `pipe-crt-${itemKey}-${createdAt}`,
        engine: 'pipeline',
        title: `Opportunity added to Pipeline: ${oppName}`,
        subtitle: `${customerName} · ${formatCompactCurrency(dealValue, currency)}`,
        timestamp: createdAt,
        targetUrl
      });
    }

    if (assessTs && parsedWin !== null) {
      activities.push({
        id: `pipe-assess-${itemKey}-${latestAssess?.assessment_id || assessTs}`,
        engine: 'pipeline',
        title: `Pipeline assessment completed: ${oppName}`,
        subtitle: `Winability ${parsedWin}% · ${healthStatus.replace('_', ' ')}`,
        timestamp: assessTs,
        targetUrl
      });
    }

    if (isClosed && updatedAt) {
      activities.push({
        id: `pipe-closed-${itemKey}-${updatedAt}`,
        engine: 'pipeline',
        title: `Opportunity ${isClosedWon ? 'Closed Won' : 'Closed Lost'}: ${oppName}`,
        subtitle: customerName,
        timestamp: updatedAt,
        targetUrl
      });
    }
  });

  ongoing.sort((a, b) => {
    if (b.riskPriority !== a.riskPriority) return b.riskPriority - a.riskPriority;
    return toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt);
  });

  const averageWinability =
    activeWinabilities.length > 0
      ? Math.round(activeWinabilities.reduce((sum, w) => sum + w, 0) / activeWinabilities.length)
      : null;

  const currencyBreakdown = Array.from(currencyTotals.entries()).map(([currency, info]) => ({
    currency,
    totalValue: info.totalValue,
    count: info.count
  }));

  const hasMixedCurrencies = currencyBreakdown.length > 1;
  const totalPipelineValue =
    currencyBreakdown.length === 1
      ? currencyBreakdown[0].totalValue
      : currencyBreakdown.length === 0
        ? 0
        : null;
  const currency = currencyBreakdown.length === 1 ? currencyBreakdown[0].currency : null;

  return {
    totalOpportunities: validItems.length,
    activeOpportunitiesCount,
    closedWonCount,
    closedLostCount,
    assessedActiveCount: activeWinabilities.length,
    averageWinability,
    highRiskCount,
    totalPipelineValue,
    currency,
    hasMixedCurrencies,
    currencyBreakdown,
    ongoingOpportunities: ongoing.map(({ riskPriority: _p, ...rest }) => rest),
    activities
  };
}

export function resolveDashboardAdoptionState(branches: {
  gtmos: EngineBranchResult<GtmosDashboardData>;
  leads: EngineBranchResult<LeadsDashboardData>;
  pipeline: EngineBranchResult<PipelineDashboardData>;
}): DashboardAdoptionState {
  const readyCount = [branches.gtmos, branches.leads, branches.pipeline].filter(
    (b) => b.status === 'ready'
  ).length;
  if (readyCount === 0) {
    return 'active';
  }

  const hasGtmos = (branches.gtmos.data?.totalStrategies ?? 0) > 0;
  const hasLeads = (branches.leads.data?.totalLeads ?? 0) > 0;
  const hasPipeline = (branches.pipeline.data?.totalOpportunities ?? 0) > 0;
  const populatedEngines = [hasGtmos, hasLeads, hasPipeline].filter(Boolean).length;

  if (populatedEngines === 0) return 'first_time';
  if (populatedEngines < 3) return 'progressive';
  return 'active';
}

export function buildRecentActivities(
  branches: {
    gtmos: EngineBranchResult<GtmosDashboardData>;
    leads: EngineBranchResult<LeadsDashboardData>;
    pipeline: EngineBranchResult<PipelineDashboardData>;
  },
  limit = 15
): RevOSActivityItem[] {
  const combined: RevOSActivityItem[] = [
    ...(branches.gtmos.data?.activities ?? []),
    ...(branches.leads.data?.activities ?? []),
    ...(branches.pipeline.data?.activities ?? [])
  ];

  return combined
    .filter((item) => toTimestampMs(item.timestamp) > 0)
    .sort((a, b) => toTimestampMs(b.timestamp) - toTimestampMs(a.timestamp))
    .slice(0, limit);
}

function readScopedIdSet(key: string, userId: string): Set<string> {
  if (typeof window === 'undefined') return new Set<string>();
  try {
    const raw = getScopedStorageItem(key, userId);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((val): val is string => typeof val === 'string' && val.length > 0));
    }
  } catch {}
  return new Set<string>();
}

function readScopedLeadHandoverSet(leadIds: string[], userId: string): Set<string> {
  const result = new Set<string>();
  if (typeof window === 'undefined') return result;
  leadIds.forEach((leadId) => {
    try {
      const stored = getScopedStorageItem(`mql_handover_${leadId}`, userId);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed) result.add(leadId);
      }
    } catch {}
  });
  return result;
}

async function resolveDashboardScopeContext(
  userId: string,
  options?: DashboardFetchOptions
): Promise<{
  activeOrgId: string | null;
  visibilityCtx: RevOSVisibilityContext | null;
  effectiveScope: RevOSVisibilityScope;
}> {
  const activeOrgId = getActiveRevOSOrganizationId();
  if (!activeOrgId) {
    return {
      activeOrgId: null,
      visibilityCtx: null,
      effectiveScope: options?.scope || 'my'
    };
  }

  const visibilityCtx =
    options?.visibilityCtx !== undefined
      ? options.visibilityCtx
      : await loadRevOSVisibilityContext({ userId, organizationId: activeOrgId });

  const effectiveScope = visibilityCtx
    ? clampVisibilityScope(
        options?.scope || visibilityCtx.defaultScope,
        visibilityCtx.allowedScopes,
        visibilityCtx.defaultScope
      )
    : options?.scope || 'my';

  return {
    activeOrgId,
    visibilityCtx,
    effectiveScope
  };
}

export async function fetchGtmosDashboardBranch(
  userId: string,
  options?: DashboardFetchOptions
): Promise<EngineBranchResult<GtmosDashboardData>> {
  try {
    const { activeOrgId, visibilityCtx, effectiveScope } = await resolveDashboardScopeContext(
      userId,
      options
    );
    let gtmosQuery = supabase
      .from('revos_gtmos_strategies')
      .select('*');
    if (activeOrgId) {
      gtmosQuery = gtmosQuery.eq('org_id', activeOrgId);
    }
    const { data, error } = await gtmosQuery
      .order('updated_at', { ascending: false });

    if (error) {
      const classified = classifyDashboardError(error);
      return { status: classified.status, errorMessage: classified.message, data: null };
    }

    const scopedRows = (data || []).filter((row: any) => {
      if (!visibilityCtx) return true;
      return isRecordVisibleInScope(
        {
          id: row.id,
          org_id: row.org_id,
          owner_membership_id: row.owner_membership_id,
          organizational_unit_id: row.organizational_unit_id,
          creator_id: row.creator_id
        },
        effectiveScope,
        visibilityCtx,
        'gtmos_strategy'
      );
    });

    return {
      status: 'ready',
      data: buildGtmosDashboardData(scopedRows)
    };
  } catch (err: any) {
    const classified = classifyDashboardError(err);
    return { status: classified.status, errorMessage: classified.message, data: null };
  }
}

export async function fetchLeadsDashboardBranch(
  userId: string,
  options?: DashboardFetchOptions
): Promise<EngineBranchResult<LeadsDashboardData>> {
  try {
    const { activeOrgId, visibilityCtx, effectiveScope } = await resolveDashboardScopeContext(
      userId,
      options
    );
    let leadsQuery = supabase
      .from('mql_leads')
      .select(
        'id, campaign_id, first_name, last_name, email, company_name, job_title, status, lead_date, created_at, updated_at, org_id, owner_membership_id, organizational_unit_id, created_by'
      );
    if (activeOrgId) {
      leadsQuery = leadsQuery.eq('org_id', activeOrgId);
    }
    const { data: leadRows, error: leadsError } = await leadsQuery
      .order('created_at', { ascending: false });

    if (leadsError) {
      const classified = classifyDashboardError(leadsError);
      return { status: classified.status, errorMessage: classified.message, data: null };
    }

    const ownedLeads = (leadRows || []).filter((l: any) => {
      if (!visibilityCtx) return true;
      if (isRecordVisibleInScope(l, effectiveScope, visibilityCtx, 'mql_lead')) {
        return true;
      }
      if (
        l.campaign_id &&
        getExplicitShareLevel({ id: l.campaign_id }, visibilityCtx, 'mql_campaign')
      ) {
        return true;
      }
      return false;
    });
    const ownedLeadIds = ownedLeads.map((l: any) => l.id).filter(Boolean);

    if (ownedLeadIds.length === 0) {
      return {
        status: 'ready',
        data: buildLeadsDashboardData({
          leads: [],
          qualResults: [],
          mqlSqlPromos: [],
          sqlOppPromos: []
        })
      };
    }

    const [qualRes, mqlPromoRes, sqlOppPromoRes] = await Promise.all([
      supabase
        .from('mql_qualification_results')
        .select('lead_id, qualification_status, qualification_score, recommendations, evaluated_at')
        .in('lead_id', ownedLeadIds),
      supabase
        .from('mql_sql_promotions')
        .select('lead_id, opportunity_id, status, promoted_at')
        .in('lead_id', ownedLeadIds),
      supabase
        .from('sql_opportunity_promotions')
        .select('lead_id, opportunity_id, status, promoted_at, updated_at')
        .in('lead_id', ownedLeadIds)
    ]);

    if (qualRes.error) {
      const classified = classifyDashboardError(qualRes.error);
      return { status: classified.status, errorMessage: classified.message, data: null };
    }
    if (mqlPromoRes.error) {
      const classified = classifyDashboardError(mqlPromoRes.error);
      return { status: classified.status, errorMessage: classified.message, data: null };
    }

    // sql_opportunity_promotions table may not exist yet in older Supabase deployments
    const sqlOppPromos = sqlOppPromoRes.error ? [] : sqlOppPromoRes.data || [];

    const deletedLeadIds = readScopedIdSet('mql_deleted_lead_ids', userId);
    const scopedHandoverLeadIds = readScopedLeadHandoverSet(ownedLeadIds, userId);
    const scopedSqlOppLeadIds = readScopedIdSet('sql_opportunity_promoted_lead_ids', userId);
    if (typeof window !== 'undefined') {
      ownedLeadIds.forEach((lid: string) => {
        if (getScopedStorageItem(`sql_opp_promoted_lead_${lid}`, userId) === 'true') {
          scopedSqlOppLeadIds.add(lid);
        }
      });
    }

    return {
      status: 'ready',
      data: buildLeadsDashboardData({
        leads: ownedLeads,
        qualResults: qualRes.data || [],
        mqlSqlPromos: mqlPromoRes.data || [],
        sqlOppPromos,
        deletedLeadIds,
        scopedHandoverLeadIds,
        scopedSqlOppLeadIds
      })
    };
  } catch (err: any) {
    const classified = classifyDashboardError(err);
    return { status: classified.status, errorMessage: classified.message, data: null };
  }
}

export async function fetchPipelineDashboardBranch(
  userId: string,
  options?: DashboardFetchOptions
): Promise<EngineBranchResult<PipelineDashboardData>> {
  try {
    const { activeOrgId, visibilityCtx, effectiveScope } = await resolveDashboardScopeContext(
      userId,
      options
    );
    // Exact 1-to-1 parity with Pipeline Canvas ("PipelineOverviewCanvas"):
    // source opportunities exclusively from the canonical Pipeline Canvas portfolio loader.
    const canvasItems = await loadCanonicalPipelinePortfolio({
      forceRefresh: true,
      scope: visibilityCtx ? effectiveScope : undefined,
      visibilityContext: visibilityCtx
    });

    if (canvasItems.length === 0) {
      let pipeProbeQuery = supabase
        .from('pipeline_opportunities')
        .select('pipeline_id', { count: 'exact', head: true });
      if (activeOrgId) pipeProbeQuery = pipeProbeQuery.eq('org_id', activeOrgId);

      let oppProbeQuery = supabase
        .from('opportunities')
        .select('id', { count: 'exact', head: true });
      if (activeOrgId) oppProbeQuery = oppProbeQuery.eq('org_id', activeOrgId);

      const [pipeProbe, oppProbe] = await Promise.all([pipeProbeQuery, oppProbeQuery]);
      const probeError = pipeProbe.error || oppProbe.error;
      if (probeError) {
        const classified = classifyDashboardError(probeError);
        return { status: classified.status, errorMessage: classified.message, data: null };
      }
    }

    return {
      status: 'ready',
      data: buildPipelineDashboardDataFromCanvasItems(canvasItems)
    };
  } catch (err: any) {
    const classified = classifyDashboardError(err);
    return { status: classified.status, errorMessage: classified.message, data: null };
  }
}

let inMemorySnapshot: RevOSDashboardSnapshot | null = null;
subscribeRevOSUserChange(() => {
  inMemorySnapshot = null;
});
subscribeRevOSOrgChange(() => {
  inMemorySnapshot = null;
});

export function getCachedRevOSDashboardSnapshot(
  userId: string,
  organizationId?: string | null,
  scope?: RevOSVisibilityScope
): RevOSDashboardSnapshot | null {
  if (!inMemorySnapshot || inMemorySnapshot.userId !== userId) {
    return null;
  }
  if (
    organizationId !== undefined &&
    (inMemorySnapshot.organizationId ?? null) !== (organizationId ?? null)
  ) {
    return null;
  }
  if (scope !== undefined && inMemorySnapshot.scope !== scope) {
    return null;
  }
  return inMemorySnapshot;
}

export async function fetchRevOSDashboardSnapshot(
  options?: DashboardFetchOptions
): Promise<RevOSDashboardSnapshot> {
  const userId = await resolveAuthenticatedRevOSUserId();
  const now = new Date().toISOString();

  if (!userId) {
    const unauthBranch = {
      status: 'permission_denied' as const,
      errorMessage: 'Authentication required to load RevOS workspace data.',
      data: null
    };
    return {
      userId: null,
      organizationId: null,
      scope: 'my',
      fetchedAt: now,
      gtmos: unauthBranch,
      leads: unauthBranch,
      pipeline: unauthBranch,
      adoptionState: 'first_time',
      recentActivities: []
    };
  }

  const resolvedScope = await resolveDashboardScopeContext(userId, options);
  const branchOptions: DashboardFetchOptions = {
    scope: resolvedScope.effectiveScope,
    visibilityCtx: resolvedScope.visibilityCtx
  };

  const [gtmos, leads, pipeline] = await Promise.all([
    fetchGtmosDashboardBranch(userId, branchOptions),
    fetchLeadsDashboardBranch(userId, branchOptions),
    fetchPipelineDashboardBranch(userId, branchOptions)
  ]);

  const branches = { gtmos, leads, pipeline };
  const snapshot: RevOSDashboardSnapshot = {
    userId,
    organizationId: resolvedScope.activeOrgId,
    scope: resolvedScope.effectiveScope,
    fetchedAt: now,
    gtmos,
    leads,
    pipeline,
    adoptionState: resolveDashboardAdoptionState(branches),
    recentActivities: buildRecentActivities(branches, 15)
  };

  inMemorySnapshot = snapshot;
  return snapshot;
}
