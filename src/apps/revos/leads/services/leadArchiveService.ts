import { supabase } from '../../../../lib/supabase';
import { MQLCampaign } from '../../types/mql';
import {
  getActiveRevOSOrganizationId,
  getActiveRevOSUserId,
  getScopedStorageItem,
  removeScopedStorageItem,
  resolveAuthenticatedRevOSUserId,
  setScopedStorageItem
} from '../../utils/userIsolation';

export const LEAD_ARCHIVE_FORMAT = 'revos-lead-qualification-archive' as const;
export const LEAD_ARCHIVE_SCHEMA_VERSION = 1 as const;

export type LeadArchiveStage = 'Lead' | 'MQL' | 'SQL' | 'Opportunity';

export interface LeadArchiveCampaignSnapshot {
  name: string;
  objective?: string | null;
  target_market?: string | null;
  icp_definition?: string | null;
  revenue_motion?: string | null;
  industry?: string | null;
}

export interface LeadArchiveSummary {
  leadName: string;
  firstName: string;
  lastName: string;
  email: string;
  companyName: string;
  jobTitle: string;
  campaignName: string;
  campaignIndustry: string;
  campaignRevenueMotion: string;
  stage: LeadArchiveStage;
  leadStatus: string;
  handoverStatus: string | null;
  isMqlHandedOver: boolean;
  isSqlPromoted: boolean;
  isOpportunityPromoted: boolean;
  mqlScore: number | null;
  sqlScore: number | null;
  oqScore: number | null;
  mqlEvidenceCount: number;
  sqlEvidenceCount: number;
  oqEvidenceCount: number;
  opportunityName: string | null;
  estimatedRevenue: string | null;
}

export interface LeadArchiveClientStorage {
  mql_lead_extra?: string | null;
  mql_handover?: string | null;
  mql_promotion_date?: string | null;
  mql_result?: string | null;
  sql_isolated_card_edits?: string | null;
  opp_isolated_card_edits?: string | null;
  oq_started?: string | null;
  oq_has_saved_evidence?: string | null;
  oq_evidence_count?: string | null;
  oq_has_result?: string | null;
  oq_result?: string | null;
  oq_history?: string | null;
  oq_promotion_date?: string | null;
}

export interface LeadArchiveGraph {
  campaign_ref_key: string | null;
  campaign_snapshot: LeadArchiveCampaignSnapshot | null;
  lead: Record<string, any>;
  mql_evidence_assessments: Array<Record<string, any>>;
  mql_qualification_result: Record<string, any> | null;
  mql_sql_promotions: Array<Record<string, any>>;
  opportunity: Record<string, any> | null;
  sql_assessments: Array<Record<string, any>>;
  sql_evidence_records: Array<Record<string, any>>;
  sql_dimension_results: Array<Record<string, any>>;
  sql_reasoning_sessions: Array<Record<string, any>>;
  sql_recommendations: Array<Record<string, any>>;
  opportunity_form_record: Record<string, any> | null;
  opportunity_sql_handover_detail: Record<string, any> | null;
  opportunity_qualification_sessions: Array<Record<string, any>>;
  opportunity_qualification_evidence: Array<Record<string, any>>;
  opportunity_qualification_results: Array<Record<string, any>>;
  opportunity_qualification_history: Array<Record<string, any>>;
  opportunity_promotions: Array<Record<string, any>>;
  sql_opportunity_promotions: Array<Record<string, any>>;
  client_storage?: LeadArchiveClientStorage | null;
}

export interface LeadArchiveEntry {
  campaign_ref_key: string | null;
  summary: LeadArchiveSummary;
  data: LeadArchiveGraph;
}

export interface LeadArchiveBundle {
  format: typeof LEAD_ARCHIVE_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  checksumSha256: string;
  campaigns: Record<string, LeadArchiveCampaignSnapshot>;
  leads: LeadArchiveEntry[];
}

export type LeadArchiveParseResult =
  | { ok: true; bundle: LeadArchiveBundle }
  | { ok: false; error: string };

export interface ExportedBackendLeadDescriptor {
  source_ids: {
    lead_id: string;
    opportunity_id: string | null;
  };
  can_archive_remove: boolean;
  campaign_ref_key: string | null;
  summary: LeadArchiveSummary;
  data: LeadArchiveGraph;
}

export interface CampaignRestorePreviewItem {
  refKey: string;
  campaignName: string;
  industry: string;
  revenueMotion: string;
  leadCount: number;
  action: 'reuse' | 'restore';
  existingCampaignId?: string;
}

const SYSTEM_IDENTITY_KEYS = new Set([
  'id',
  'created_by',
  'owner_email',
  'org_id',
  'organization_id',
  'owner_membership_id',
  'organizational_unit_id',
  'tenant_id',
  'promoted_by',
  'mql_campaigns',
  'opportunities'
]);

function deepCloneJsonSafe<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function stableSortValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(stableSortValue);
  }
  if (val && typeof val === 'object') {
    const record = val as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const next = record[key];
      if (next !== undefined) {
        sorted[key] = stableSortValue(next);
      }
    }
    return sorted;
  }
  return val;
}

export function canonicalLeadJsonStringify(value: unknown): string {
  return JSON.stringify(stableSortValue(value));
}

export async function computeLeadSha256Hex(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SHA-256 is unavailable in this environment.');
  }
  const bytes = new TextEncoder().encode(input);
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function scrubRecordObject(
  raw: unknown,
  extraDropKeys: string[] = []
): Record<string, any> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const dropSet = new Set([...SYSTEM_IDENTITY_KEYS, ...extraDropKeys]);
  const out: Record<string, any> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!dropSet.has(key) && val !== undefined) {
      out[key] = deepCloneJsonSafe(val);
    }
  }
  return out;
}

export function scrubLeadArchiveGraph(rawGraph: Partial<LeadArchiveGraph>): LeadArchiveGraph {
  const cleanLead = scrubRecordObject(rawGraph.lead, ['campaign_id']);
  const cleanQual = rawGraph.mql_qualification_result
    ? scrubRecordObject(rawGraph.mql_qualification_result, ['lead_id'])
    : null;
  if (
    cleanQual?.recommendations &&
    typeof cleanQual.recommendations === 'object' &&
    cleanQual.recommendations.handover_ticket
  ) {
    cleanQual.recommendations = {
      ...cleanQual.recommendations,
      handover_ticket: {
        ...cleanQual.recommendations.handover_ticket,
        lead_id: null
      }
    };
  }

  const cleanCampSnap = rawGraph.campaign_snapshot
    ? (scrubRecordObject(rawGraph.campaign_snapshot) as LeadArchiveCampaignSnapshot)
    : null;

  return {
    campaign_ref_key: rawGraph.campaign_ref_key ? String(rawGraph.campaign_ref_key) : null,
    campaign_snapshot: cleanCampSnap && cleanCampSnap.name ? cleanCampSnap : null,
    lead: cleanLead,
    mql_evidence_assessments: Array.isArray(rawGraph.mql_evidence_assessments)
      ? rawGraph.mql_evidence_assessments.map((r) => scrubRecordObject(r, ['lead_id']))
      : [],
    mql_qualification_result: cleanQual && Object.keys(cleanQual).length > 0 ? cleanQual : null,
    mql_sql_promotions: Array.isArray(rawGraph.mql_sql_promotions)
      ? rawGraph.mql_sql_promotions.map((r) => scrubRecordObject(r, ['lead_id', 'opportunity_id']))
      : [],
    opportunity: rawGraph.opportunity
      ? scrubRecordObject(rawGraph.opportunity, ['mql_reference_id'])
      : null,
    sql_assessments: Array.isArray(rawGraph.sql_assessments)
      ? rawGraph.sql_assessments.map((r) => scrubRecordObject(r, ['opportunity_id']))
      : [],
    sql_evidence_records: Array.isArray(rawGraph.sql_evidence_records)
      ? rawGraph.sql_evidence_records.map((r) => scrubRecordObject(r, ['assessment_id']))
      : [],
    sql_dimension_results: Array.isArray(rawGraph.sql_dimension_results)
      ? rawGraph.sql_dimension_results.map((r) => scrubRecordObject(r, ['assessment_id']))
      : [],
    sql_reasoning_sessions: Array.isArray(rawGraph.sql_reasoning_sessions)
      ? rawGraph.sql_reasoning_sessions.map((r) => scrubRecordObject(r, ['assessment_id']))
      : [],
    sql_recommendations: Array.isArray(rawGraph.sql_recommendations)
      ? rawGraph.sql_recommendations.map((r) => scrubRecordObject(r, ['assessment_id']))
      : [],
    opportunity_form_record: rawGraph.opportunity_form_record
      ? scrubRecordObject(rawGraph.opportunity_form_record, ['opportunity_id'])
      : null,
    opportunity_sql_handover_detail: rawGraph.opportunity_sql_handover_detail
      ? scrubRecordObject(rawGraph.opportunity_sql_handover_detail, ['opportunity_id', 'session_id'])
      : null,
    opportunity_qualification_sessions: Array.isArray(rawGraph.opportunity_qualification_sessions)
      ? rawGraph.opportunity_qualification_sessions.map((r) => scrubRecordObject(r, ['opportunity_id']))
      : [],
    opportunity_qualification_evidence: Array.isArray(rawGraph.opportunity_qualification_evidence)
      ? rawGraph.opportunity_qualification_evidence.map((r) => scrubRecordObject(r, ['session_id']))
      : [],
    opportunity_qualification_results: Array.isArray(rawGraph.opportunity_qualification_results)
      ? rawGraph.opportunity_qualification_results.map((r) =>
          scrubRecordObject(r, ['session_id', 'opportunity_id'])
        )
      : [],
    opportunity_qualification_history: Array.isArray(rawGraph.opportunity_qualification_history)
      ? rawGraph.opportunity_qualification_history.map((r) =>
          scrubRecordObject(r, ['session_id', 'opportunity_id'])
        )
      : [],
    opportunity_promotions: Array.isArray(rawGraph.opportunity_promotions)
      ? rawGraph.opportunity_promotions.map((r) =>
          scrubRecordObject(r, ['session_id', 'opportunity_id'])
        )
      : [],
    sql_opportunity_promotions: Array.isArray(rawGraph.sql_opportunity_promotions)
      ? rawGraph.sql_opportunity_promotions.map((r) =>
          scrubRecordObject(r, ['lead_id', 'opportunity_id'])
        )
      : [],
    client_storage: rawGraph.client_storage ? deepCloneJsonSafe(rawGraph.client_storage) : null
  };
}

export function classifyLeadEntryStages(entry: LeadArchiveEntry): {
  isLead: boolean;
  isMql: boolean;
  isSql: boolean;
  isOpportunity: boolean;
  stage: LeadArchiveStage;
} {
  const graph = entry?.data || ({} as LeadArchiveGraph);
  const srcLead = graph.lead || {};
  const mqlQual = graph.mql_qualification_result || null;
  const mqlSql = Array.isArray(graph.mql_sql_promotions) ? graph.mql_sql_promotions : [];
  const sqlAsmts = Array.isArray(graph.sql_assessments) ? graph.sql_assessments : [];
  const oqSess = Array.isArray(graph.opportunity_qualification_sessions)
    ? graph.opportunity_qualification_sessions
    : [];
  const oppPromos = Array.isArray(graph.opportunity_promotions) ? graph.opportunity_promotions : [];
  const sqlOppPromos = Array.isArray(graph.sql_opportunity_promotions)
    ? graph.sql_opportunity_promotions
    : [];

  const isOpportunity =
    Boolean(srcLead.is_opportunity) ||
    srcLead.status === 'Opportunity' ||
    sqlOppPromos.some((p) => (p?.status || 'Promoted') === 'Promoted') ||
    oqSess.some((s) => s?.is_promoted === true) ||
    oppPromos.length > 0 ||
    entry?.summary?.stage === 'Opportunity';

  const isSql =
    isOpportunity ||
    srcLead.status === 'SQL' ||
    mqlSql.some((p) => (p?.status || 'Promoted') === 'Promoted') ||
    sqlAsmts.length > 0 ||
    entry?.summary?.stage === 'SQL';

  const isMql =
    isSql ||
    srcLead.handover_status === 'Handover to Sales' ||
    mqlQual?.recommendations?.handover_ticket?.is_handed_over === true ||
    Boolean(mqlQual?.recommendations?.handover_ticket?.handed_over_at) ||
    mqlQual?.recommendations?.is_handed_over === true ||
    entry?.summary?.stage === 'MQL';

  const stage: LeadArchiveStage = isOpportunity
    ? 'Opportunity'
    : isSql
      ? 'SQL'
      : isMql
        ? 'MQL'
        : 'Lead';

  return { isLead: true, isMql, isSql, isOpportunity, stage };
}

export function countLeadArchiveColumnDeltas(entries: LeadArchiveEntry[]): {
  leadDelta: number;
  mqlDelta: number;
  sqlDelta: number;
  oppDelta: number;
} {
  if (!Array.isArray(entries) || entries.length === 0) {
    return { leadDelta: 0, mqlDelta: 0, sqlDelta: 0, oppDelta: 0 };
  }
  let mqlDelta = 0;
  let sqlDelta = 0;
  let oppDelta = 0;
  for (const entry of entries) {
    const flags = classifyLeadEntryStages(entry);
    if (flags.isMql) mqlDelta += 1;
    if (flags.isSql) sqlDelta += 1;
    if (flags.isOpportunity) oppDelta += 1;
  }
  return {
    leadDelta: entries.length,
    mqlDelta,
    sqlDelta,
    oppDelta
  };
}

export function normalizeCampaignMatchKey(camp: {
  name?: string | null;
  industry?: string | null;
  revenue_motion?: string | null;
}): string {
  return `${String(camp?.name || '').trim().toLowerCase()}||${String(camp?.industry || '').trim().toLowerCase()}||${String(camp?.revenue_motion || '').trim().toLowerCase()}`;
}

export function resolveCampaignRestorePlan(
  selectedEntries: LeadArchiveEntry[],
  archiveCampaigns: Record<string, LeadArchiveCampaignSnapshot>,
  existingWorkspaceCampaigns: MQLCampaign[]
): CampaignRestorePreviewItem[] {
  const existingMap = new Map<string, MQLCampaign>();
  for (const camp of existingWorkspaceCampaigns || []) {
    const key = normalizeCampaignMatchKey(camp);
    if (!existingMap.has(key)) {
      existingMap.set(key, camp);
    }
  }

  const grouped = new Map<string, CampaignRestorePreviewItem>();

  for (const entry of selectedEntries || []) {
    const refKey = entry.campaign_ref_key || entry.data?.campaign_ref_key || 'default_icp';
    const snap =
      (refKey && archiveCampaigns?.[refKey]) ||
      entry.data?.campaign_snapshot || {
        name: entry.summary?.campaignName || 'Restored ICP Campaign',
        industry: entry.summary?.campaignIndustry || '',
        revenue_motion: entry.summary?.campaignRevenueMotion || ''
      };

    const campaignName = String(snap?.name || entry.summary?.campaignName || 'Restored ICP Campaign').trim();
    const industry = String(snap?.industry || entry.summary?.campaignIndustry || '').trim();
    const revenueMotion = String(snap?.revenue_motion || entry.summary?.campaignRevenueMotion || '').trim();

    const existing = grouped.get(refKey);
    if (existing) {
      existing.leadCount += 1;
      continue;
    }

    const matchKey = normalizeCampaignMatchKey({ name: campaignName, industry, revenue_motion: revenueMotion });
    const matchedWorkspaceCamp = existingMap.get(matchKey);

    grouped.set(refKey, {
      refKey,
      campaignName,
      industry,
      revenueMotion,
      leadCount: 1,
      action: matchedWorkspaceCamp ? 'reuse' : 'restore',
      existingCampaignId: matchedWorkspaceCamp?.id
    });
  }

  return Array.from(grouped.values());
}

export function collectClientStorageForLead(
  leadId: string,
  oppId?: string | null,
  explicitUserId?: string | null
): LeadArchiveClientStorage | null {
  if (typeof window === 'undefined') return null;
  const uid = explicitUserId !== undefined ? explicitUserId : getActiveRevOSUserId();
  if (!uid || !leadId) return null;

  const storage: LeadArchiveClientStorage = {
    mql_lead_extra: getScopedStorageItem(`mql_lead_extra_${leadId}`, uid),
    mql_handover: getScopedStorageItem(`mql_handover_${leadId}`, uid),
    mql_promotion_date: getScopedStorageItem(`mql_promotion_date_${leadId}`, uid),
    mql_result: getScopedStorageItem(`mql_result_${leadId}`, uid),
    sql_isolated_card_edits: getScopedStorageItem(`sql_isolated_card_edits_${leadId}`, uid),
    opp_isolated_card_edits: getScopedStorageItem(`opp_isolated_card_edits_${leadId}`, uid),
    ...(oppId
      ? {
          oq_started: getScopedStorageItem(`oq_started_${oppId}`, uid),
          oq_has_saved_evidence: getScopedStorageItem(`oq_has_saved_evidence_${oppId}`, uid),
          oq_evidence_count: getScopedStorageItem(`oq_evidence_count_${oppId}`, uid),
          oq_has_result: getScopedStorageItem(`oq_has_result_${oppId}`, uid),
          oq_result: getScopedStorageItem(`oq_result_${oppId}`, uid),
          oq_history: getScopedStorageItem(`oq_history_${oppId}`, uid),
          oq_promotion_date: getScopedStorageItem(`oq_promotion_date_${oppId}`, uid)
        }
      : {})
  };

  const hasAny = Object.values(storage).some((v) => v !== null && v !== undefined && v !== '');
  return hasAny ? storage : null;
}

export function rehydrateClientStorageForLead(params: {
  userId: string | null | undefined;
  newLeadId: string;
  newOppId: string | null;
  storage: LeadArchiveClientStorage | null | undefined;
  stage?: string | null;
}): void {
  if (typeof window === 'undefined') return;
  const uid = params.userId || getActiveRevOSUserId();
  if (!uid || !params.newLeadId) return;

  const st = params.storage || {};
  if (st.mql_lead_extra) setScopedStorageItem(`mql_lead_extra_${params.newLeadId}`, st.mql_lead_extra, uid);
  if (st.mql_handover) setScopedStorageItem(`mql_handover_${params.newLeadId}`, st.mql_handover, uid);
  if (st.mql_promotion_date) setScopedStorageItem(`mql_promotion_date_${params.newLeadId}`, st.mql_promotion_date, uid);
  if (st.mql_result) setScopedStorageItem(`mql_result_${params.newLeadId}`, st.mql_result, uid);
  if (st.sql_isolated_card_edits) {
    setScopedStorageItem(`sql_isolated_card_edits_${params.newLeadId}`, st.sql_isolated_card_edits, uid);
  }
  if (st.opp_isolated_card_edits) {
    setScopedStorageItem(`opp_isolated_card_edits_${params.newLeadId}`, st.opp_isolated_card_edits, uid);
  }

  if (params.stage === 'Opportunity') {
    setScopedStorageItem(`sql_opp_promoted_lead_${params.newLeadId}`, 'true', uid);
  }

  if (params.newOppId) {
    if (st.oq_started) setScopedStorageItem(`oq_started_${params.newOppId}`, st.oq_started, uid);
    if (st.oq_has_saved_evidence) setScopedStorageItem(`oq_has_saved_evidence_${params.newOppId}`, st.oq_has_saved_evidence, uid);
    if (st.oq_evidence_count) setScopedStorageItem(`oq_evidence_count_${params.newOppId}`, st.oq_evidence_count, uid);
    if (st.oq_has_result) setScopedStorageItem(`oq_has_result_${params.newOppId}`, st.oq_has_result, uid);
    if (st.oq_result) setScopedStorageItem(`oq_result_${params.newOppId}`, st.oq_result, uid);
    if (st.oq_history) setScopedStorageItem(`oq_history_${params.newOppId}`, st.oq_history, uid);
    if (st.oq_promotion_date) setScopedStorageItem(`oq_promotion_date_${params.newOppId}`, st.oq_promotion_date, uid);
    if (params.stage === 'Opportunity') {
      setScopedStorageItem(`sql_opp_promoted_opp_${params.newOppId}`, 'true', uid);
      setScopedStorageItem(`oq_promoted_${params.newOppId}`, 'true', uid);
    }
  }
}

export function cleanupClientStorageForLead(
  leadId: string,
  oppId?: string | null,
  explicitUserId?: string | null
): void {
  if (typeof window === 'undefined') return;
  const uid = explicitUserId !== undefined ? explicitUserId : getActiveRevOSUserId();
  if (!uid || !leadId) return;

  const leadKeys = [
    `mql_lead_extra_${leadId}`,
    `mql_handover_${leadId}`,
    `mql_promotion_date_${leadId}`,
    `mql_result_${leadId}`,
    `sql_isolated_card_edits_${leadId}`,
    `opp_isolated_card_edits_${leadId}`,
    `sql_opp_promoted_lead_${leadId}`
  ];
  for (const k of leadKeys) {
    removeScopedStorageItem(k, uid);
  }

  if (oppId) {
    const oppKeys = [
      `sql_opp_promoted_opp_${oppId}`,
      `oq_promoted_${oppId}`,
      `oq_started_${oppId}`,
      `oq_has_saved_evidence_${oppId}`,
      `oq_evidence_count_${oppId}`,
      `oq_has_result_${oppId}`,
      `oq_result_${oppId}`,
      `oq_history_${oppId}`,
      `oq_promotion_date_${oppId}`
    ];
    for (const k of oppKeys) {
      removeScopedStorageItem(k, uid);
    }
  }
}

export async function buildLeadArchiveBundle(
  descriptors: ExportedBackendLeadDescriptor[],
  campaignsMap: Record<string, LeadArchiveCampaignSnapshot> = {},
  exportedAtIso: string = new Date().toISOString()
): Promise<LeadArchiveBundle> {
  if (!Array.isArray(descriptors) || descriptors.length === 0) {
    throw new Error('Select at least one lead to build an archive.');
  }

  const scrubbedCampaigns: Record<string, LeadArchiveCampaignSnapshot> = {};
  for (const [key, snap] of Object.entries(campaignsMap || {})) {
    scrubbedCampaigns[key] = scrubRecordObject(snap) as LeadArchiveCampaignSnapshot;
  }

  const leads: LeadArchiveEntry[] = descriptors.map((item) => {
    const scrubbedData = scrubLeadArchiveGraph(item.data);
    if (
      item.campaign_ref_key &&
      !scrubbedCampaigns[item.campaign_ref_key] &&
      scrubbedData.campaign_snapshot
    ) {
      scrubbedCampaigns[item.campaign_ref_key] = scrubbedData.campaign_snapshot;
    }
    return {
      campaign_ref_key: item.campaign_ref_key ?? scrubbedData.campaign_ref_key ?? null,
      summary: deepCloneJsonSafe(item.summary),
      data: scrubbedData
    };
  });

  const bodyWithoutChecksum = {
    format: LEAD_ARCHIVE_FORMAT,
    schemaVersion: LEAD_ARCHIVE_SCHEMA_VERSION,
    exportedAt: exportedAtIso,
    campaigns: scrubbedCampaigns,
    leads
  };

  const checksumSha256 = await computeLeadSha256Hex(
    canonicalLeadJsonStringify(bodyWithoutChecksum)
  );

  return {
    ...bodyWithoutChecksum,
    checksumSha256
  };
}

export async function parseAndVerifyLeadArchive(
  rawText: string
): Promise<LeadArchiveParseResult> {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'The selected file is empty.' };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Invalid archive file: content is not valid JSON.'
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Invalid archive structure: expected a Lead Qualification archive object.'
    };
  }

  if (parsed.format !== LEAD_ARCHIVE_FORMAT) {
    return {
      ok: false,
      error: `Unsupported archive format "${String(parsed.format || 'unknown')}". Select a valid .revos-lead file.`
    };
  }

  if (parsed.schemaVersion !== LEAD_ARCHIVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported archive schema version "${String(parsed.schemaVersion ?? 'unknown')}".`
    };
  }

  if (!Array.isArray(parsed.leads) || parsed.leads.length === 0) {
    return {
      ok: false,
      error: 'Archive contains zero leads.'
    };
  }

  const providedChecksum = String(parsed.checksumSha256 || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedChecksum)) {
    return {
      ok: false,
      error: 'Archive integrity verification failed: missing or malformed SHA-256 checksum.'
    };
  }

  const { checksumSha256: _ignored, ...payloadToHash } = parsed;
  const computedChecksum = await computeLeadSha256Hex(
    canonicalLeadJsonStringify(payloadToHash)
  );
  if (computedChecksum !== providedChecksum) {
    return {
      ok: false,
      error: 'Archive integrity verification failed: SHA-256 checksum mismatch (file may be modified or corrupted).'
    };
  }

  const cleanCampaigns: Record<string, LeadArchiveCampaignSnapshot> = {};
  if (parsed.campaigns && typeof parsed.campaigns === 'object' && !Array.isArray(parsed.campaigns)) {
    for (const [k, v] of Object.entries(parsed.campaigns)) {
      cleanCampaigns[k] = scrubRecordObject(v) as LeadArchiveCampaignSnapshot;
    }
  }

  const normalizedEntries: LeadArchiveEntry[] = [];
  for (let i = 0; i < parsed.leads.length; i += 1) {
    const rawEntry = parsed.leads[i];
    if (!rawEntry || typeof rawEntry !== 'object' || !rawEntry.data?.lead) {
      return {
        ok: false,
        error: `Lead entry #${i + 1} is missing required lead data.`
      };
    }
    const cleanData = scrubLeadArchiveGraph(rawEntry.data);
    const refKey = rawEntry.campaign_ref_key ?? cleanData.campaign_ref_key ?? null;
    if (refKey && !cleanCampaigns[refKey] && cleanData.campaign_snapshot) {
      cleanCampaigns[refKey] = cleanData.campaign_snapshot;
    }

    const summary = rawEntry.summary || {};
    const stageFlags = classifyLeadEntryStages({
      campaign_ref_key: refKey,
      summary: summary as LeadArchiveSummary,
      data: cleanData
    });

    normalizedEntries.push({
      campaign_ref_key: refKey,
      summary: {
        leadName: String(
          summary.leadName ||
            `${cleanData.lead.first_name || ''} ${cleanData.lead.last_name || ''}`.trim() ||
            cleanData.lead.email ||
            'Unnamed Lead'
        ),
        firstName: String(summary.firstName ?? cleanData.lead.first_name ?? ''),
        lastName: String(summary.lastName ?? cleanData.lead.last_name ?? ''),
        email: String(summary.email ?? cleanData.lead.email ?? ''),
        companyName: String(summary.companyName ?? cleanData.lead.company_name ?? 'Unknown Company'),
        jobTitle: String(summary.jobTitle ?? cleanData.lead.job_title ?? ''),
        campaignName: String(
          summary.campaignName ||
            (refKey ? cleanCampaigns[refKey]?.name : '') ||
            cleanData.campaign_snapshot?.name ||
            'Restored ICP Campaign'
        ),
        campaignIndustry: String(
          summary.campaignIndustry ||
            (refKey ? cleanCampaigns[refKey]?.industry : '') ||
            cleanData.campaign_snapshot?.industry ||
            ''
        ),
        campaignRevenueMotion: String(
          summary.campaignRevenueMotion ||
            (refKey ? cleanCampaigns[refKey]?.revenue_motion : '') ||
            cleanData.campaign_snapshot?.revenue_motion ||
            ''
        ),
        stage: stageFlags.stage,
        leadStatus: String(summary.leadStatus ?? cleanData.lead.status ?? 'New'),
        handoverStatus: summary.handoverStatus ?? cleanData.lead.handover_status ?? null,
        isMqlHandedOver: stageFlags.isMql,
        isSqlPromoted: stageFlags.isSql,
        isOpportunityPromoted: stageFlags.isOpportunity,
        mqlScore: summary.mqlScore ?? null,
        sqlScore: summary.sqlScore ?? null,
        oqScore: summary.oqScore ?? null,
        mqlEvidenceCount: Number(summary.mqlEvidenceCount ?? cleanData.mql_evidence_assessments.length ?? 0),
        sqlEvidenceCount: Number(summary.sqlEvidenceCount ?? cleanData.sql_evidence_records.length ?? 0),
        oqEvidenceCount: Number(summary.oqEvidenceCount ?? cleanData.opportunity_qualification_evidence.length ?? 0),
        opportunityName: summary.opportunityName ?? cleanData.opportunity_form_record?.opportunity_name ?? cleanData.opportunity?.opportunity_name ?? null,
        estimatedRevenue: summary.estimatedRevenue ?? cleanData.opportunity_form_record?.estimated_revenue ?? null
      },
      data: cleanData
    });
  }

  return {
    ok: true,
    bundle: {
      format: LEAD_ARCHIVE_FORMAT,
      schemaVersion: LEAD_ARCHIVE_SCHEMA_VERSION,
      exportedAt: String(parsed.exportedAt || new Date().toISOString()),
      checksumSha256: providedChecksum,
      campaigns: cleanCampaigns,
      leads: normalizedEntries
    }
  };
}

export function buildLeadArchiveFilename(
  entries: Array<{ leadName?: string; companyName?: string }>,
  date: Date = new Date()
): string {
  const datePart = date.toISOString().slice(0, 10);
  const slugify = (val: string) =>
    String(val || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);

  if (entries.length === 1) {
    const first = entries[0];
    const slug = slugify(first.companyName || first.leadName || 'lead') || 'lead';
    return `revos-lead-${slug}-${datePart}.revos-lead`;
  }
  return `revos-leads-${entries.length}-leads-${datePart}.revos-lead`;
}

export function triggerLeadArchiveDownload(bundle: LeadArchiveBundle, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const serialized = JSON.stringify(bundle, null, 2);
  const blob = new Blob([serialized], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isEdgeFunctionMissingActionError(err: any): boolean {
  const msg = String(err?.message || err?.error || err || '').toLowerCase();
  return (
    msg.includes('leadid is required') ||
    msg.includes('lead_id is required') ||
    msg.includes('functionshttperror') ||
    msg.includes('non-2xx status code') ||
    msg.includes('not found') ||
    msg.includes('unrecognized') ||
    msg.includes('invalid_request')
  );
}

function generateClientUuid(): string {
  const gCrypto = globalThis.crypto as Crypto | undefined;
  if (gCrypto && typeof gCrypto.randomUUID === 'function') {
    return gCrypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function insertWithSchemaToleranceClient(
  table: string,
  payload: Record<string, any> | Array<Record<string, any>>,
  options?: { single?: boolean; selectCols?: string; returnMinimal?: boolean }
): Promise<any> {
  const isArr = Array.isArray(payload);
  let working: any = isArr ? payload.map((item) => ({ ...item })) : { ...payload };

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const query = supabase.from(table).insert(working);
    const exec = options?.returnMinimal
      ? query
      : options?.single
        ? query.select(options.selectCols || '*').single()
        : options?.selectCols
          ? query.select(options.selectCols)
          : query;
    const { data, error } = await exec;
    if (!error) return options?.returnMinimal ? working : data;

    const msg = String(error?.message || '');
    const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
    const pgMatch = msg.match(/column "([^"]+)" of relation/i);
    const missingCol = pgrstMatch?.[1] || pgMatch?.[1] || null;
    if (missingCol && (error?.code === 'PGRST204' || error?.code === '42703' || Boolean(pgMatch))) {
      if (isArr) {
        working = working.map((row: Record<string, any>) => {
          const copy = { ...row };
          delete copy[missingCol];
          return copy;
        });
      } else {
        delete working[missingCol];
      }
      continue;
    }
    throw error;
  }
  throw new Error(`Failed inserting into ${table} after schema retries.`);
}

export async function exportLeadsDirectlyFromClient(leadIds: string[]): Promise<{
  entries: ExportedBackendLeadDescriptor[];
  campaigns: Record<string, LeadArchiveCampaignSnapshot>;
}> {
  const cleanLeadIds = Array.from(new Set(leadIds.map((id) => String(id || '').trim()).filter(Boolean)));
  if (cleanLeadIds.length === 0) {
    return { entries: [], campaigns: {} };
  }

  const campaignSnapshotMap: Record<string, LeadArchiveCampaignSnapshot> = {};
  const campaignKeyByOrigId = new Map<string, string>();
  let campaignCounter = 0;
  const exportedEntries: ExportedBackendLeadDescriptor[] = [];
  const uid = getActiveRevOSUserId();

  for (const leadId of cleanLeadIds) {
    const { data: leadRow, error: leadFetchErr } = await supabase
      .from('mql_leads')
      .select('*')
      .eq('id', leadId)
      .maybeSingle();
    if (leadFetchErr) throw leadFetchErr;
    if (!leadRow) continue;

    let campaignRefKey: string | null = null;
    let inlineCampaignSnapshot: LeadArchiveCampaignSnapshot | null = null;
    if (leadRow.campaign_id) {
      const origCampId = String(leadRow.campaign_id);
      if (campaignKeyByOrigId.has(origCampId)) {
        campaignRefKey = campaignKeyByOrigId.get(origCampId)!;
        inlineCampaignSnapshot = campaignSnapshotMap[campaignRefKey] || null;
      } else {
        const { data: campRow } = await supabase
          .from('mql_campaigns')
          .select('*')
          .eq('id', origCampId)
          .maybeSingle();
        if (campRow) {
          campaignCounter += 1;
          campaignRefKey = `camp_${campaignCounter}`;
          campaignKeyByOrigId.set(origCampId, campaignRefKey);
          inlineCampaignSnapshot = scrubRecordObject(campRow) as LeadArchiveCampaignSnapshot;
          campaignSnapshotMap[campaignRefKey] = inlineCampaignSnapshot;
        }
      }
    }

    const [
      { data: mqlEvidenceRows },
      { data: mqlQualRows },
      { data: mqlSqlPromoRows }
    ] = await Promise.all([
      supabase.from('mql_evidence_assessments').select('*').eq('lead_id', leadId),
      supabase
        .from('mql_qualification_results')
        .select('*')
        .eq('lead_id', leadId)
        .order('evaluated_at', { ascending: false })
        .limit(1),
      supabase.from('mql_sql_promotions').select('*').eq('lead_id', leadId)
    ]);

    const primaryMqlQual = Array.isArray(mqlQualRows) && mqlQualRows[0] ? { ...mqlQualRows[0] } : null;
    if (
      primaryMqlQual?.recommendations &&
      typeof primaryMqlQual.recommendations === 'object' &&
      primaryMqlQual.recommendations.handover_ticket
    ) {
      primaryMqlQual.recommendations = {
        ...primaryMqlQual.recommendations,
        handover_ticket: {
          ...primaryMqlQual.recommendations.handover_ticket,
          lead_id: null
        }
      };
    }

    let oppRow: any = null;
    const { data: oppsByMql } = await supabase
      .from('opportunities')
      .select('*')
      .eq('mql_reference_id', leadId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (Array.isArray(oppsByMql) && oppsByMql[0]) {
      oppRow = oppsByMql[0];
    } else {
      const promoOppId = (mqlSqlPromoRows || []).find((p: any) => p?.opportunity_id)?.opportunity_id;
      if (promoOppId) {
        const { data: oppById } = await supabase
          .from('opportunities')
          .select('*')
          .eq('id', promoOppId)
          .maybeSingle();
        if (oppById) oppRow = oppById;
      }
    }

    const sourceOppId = oppRow?.id ? String(oppRow.id) : null;

    let sqlAssessments: any[] = [];
    let sqlEvidence: any[] = [];
    let sqlDimensions: any[] = [];
    let sqlReasoningSessions: any[] = [];
    let sqlRecommendations: any[] = [];
    let oppFormRecord: any = null;
    let oppHandoverDetail: any = null;
    let oqSessions: any[] = [];
    let oqEvidence: any[] = [];
    let oqResults: any[] = [];
    let oqHistory: any[] = [];
    let oppPromotions: any[] = [];
    let sqlOppPromotions: any[] = [];

    if (sourceOppId) {
      const [
        sqlAsmtRes,
        formRes,
        hoRes,
        oqSessRes,
        oppPromoRes,
        oqHistByOppRes,
        sqlOppByOppRes,
        sqlOppByLeadRes
      ] = await Promise.all([
        supabase.from('sql_assessments').select('*').eq('opportunity_id', sourceOppId).order('created_at', { ascending: true }),
        supabase.from('opportunity_form_records').select('*').eq('opportunity_id', sourceOppId).maybeSingle(),
        supabase.from('opportunity_sql_handover_details').select('*').eq('opportunity_id', sourceOppId).maybeSingle(),
        supabase.from('opportunity_qualification_sessions').select('*').eq('opportunity_id', sourceOppId).order('created_at', { ascending: true }),
        supabase.from('opportunity_promotions').select('*').eq('opportunity_id', sourceOppId),
        supabase.from('opportunity_qualification_history').select('*').eq('opportunity_id', sourceOppId).order('created_at', { ascending: true }),
        supabase.from('sql_opportunity_promotions').select('*').eq('opportunity_id', sourceOppId),
        supabase.from('sql_opportunity_promotions').select('*').eq('lead_id', leadId)
      ]);

      sqlAssessments = sqlAsmtRes.data || [];
      oppFormRecord = formRes.data || null;
      oppHandoverDetail = hoRes.data || null;
      oqSessions = oqSessRes.data || [];
      oppPromotions = oppPromoRes.data || [];

      const sqlOppSeen = new Set<string>();
      for (const row of [...(sqlOppByLeadRes.data || []), ...(sqlOppByOppRes.data || [])]) {
        const key = String(row?.id || `${row?.lead_id || ''}:${row?.opportunity_id || ''}`);
        if (!sqlOppSeen.has(key)) {
          sqlOppSeen.add(key);
          sqlOppPromotions.push(row);
        }
      }

      const assessmentIds = sqlAssessments.map((a: any) => a.id).filter(Boolean);
      if (assessmentIds.length > 0) {
        const [evRes, dimRes, rsRes, recRes] = await Promise.all([
          supabase.from('sql_evidence_records').select('*').in('assessment_id', assessmentIds),
          supabase.from('sql_dimension_results').select('*').in('assessment_id', assessmentIds),
          supabase.from('sql_reasoning_sessions').select('*').in('assessment_id', assessmentIds),
          supabase.from('sql_recommendations').select('*').in('assessment_id', assessmentIds)
        ]);
        sqlEvidence = evRes.data || [];
        sqlDimensions = dimRes.data || [];
        sqlReasoningSessions = rsRes.data || [];
        sqlRecommendations = recRes.data || [];
      }

      const oqSessionIds = oqSessions.map((s: any) => s.id).filter(Boolean);
      let oqResBySess: any[] = [];
      if (oqSessionIds.length > 0) {
        const [oqEvRes, oqResultRes, oqHistRes] = await Promise.all([
          supabase.from('opportunity_qualification_evidence').select('*').in('session_id', oqSessionIds),
          supabase.from('opportunity_qualification_results').select('*').in('session_id', oqSessionIds),
          supabase.from('opportunity_qualification_history').select('*').in('session_id', oqSessionIds)
        ]);
        oqEvidence = oqEvRes.data || [];
        oqResBySess = oqResultRes.data || [];
        const histSeen = new Set<string>();
        for (const h of [...(oqHistByOppRes.data || []), ...(oqHistRes.data || [])]) {
          const hk = String(h?.id || `${h?.event_name || ''}:${h?.event_date || ''}`);
          if (!histSeen.has(hk)) {
            histSeen.add(hk);
            oqHistory.push(h);
          }
        }
      } else {
        oqHistory = oqHistByOppRes.data || [];
      }

      try {
        const { data: oqResByOpp } = await supabase
          .from('opportunity_qualification_results')
          .select('*')
          .eq('opportunity_id', sourceOppId);
        const resSeen = new Set<string>();
        for (const r of [...oqResBySess, ...(oqResByOpp || [])]) {
          const rk = String(r?.id || r?.session_id || Math.random());
          if (!resSeen.has(rk)) {
            resSeen.add(rk);
            oqResults.push(r);
          }
        }
      } catch {
        oqResults = oqResBySess;
      }
    } else {
      const { data: sqlOppByLead } = await supabase
        .from('sql_opportunity_promotions')
        .select('*')
        .eq('lead_id', leadId);
      sqlOppPromotions = sqlOppByLead || [];
    }

    const asmtRefMap = new Map<string, string>();
    sqlAssessments.forEach((a: any, idx: number) => {
      if (a?.id) asmtRefMap.set(String(a.id), `asmt_${idx + 1}`);
    });
    const sessRefMap = new Map<string, string>();
    oqSessions.forEach((s: any, idx: number) => {
      if (s?.id) sessRefMap.set(String(s.id), `sess_${idx + 1}`);
    });

    const isMqlHandedOver =
      leadRow.handover_status === 'Handover to Sales' ||
      primaryMqlQual?.recommendations?.handover_ticket?.is_handed_over === true ||
      Boolean(primaryMqlQual?.recommendations?.handover_ticket?.handed_over_at) ||
      primaryMqlQual?.recommendations?.is_handed_over === true;

    const isSqlPromoted =
      leadRow.status === 'SQL' ||
      (mqlSqlPromoRows || []).some((p: any) => (p?.status || 'Promoted') === 'Promoted') ||
      sqlAssessments.length > 0;

    const isOppPromoted =
      Boolean(leadRow.is_opportunity) ||
      leadRow.status === 'Opportunity' ||
      sqlOppPromotions.some((p: any) => (p?.status || 'Promoted') === 'Promoted') ||
      oqSessions.some((s: any) => s?.is_promoted === true) ||
      oppPromotions.length > 0;

    const stage: LeadArchiveStage = isOppPromoted
      ? 'Opportunity'
      : isSqlPromoted
        ? 'SQL'
        : isMqlHandedOver
          ? 'MQL'
          : 'Lead';

    const latestSqlScore = sqlAssessments.find((a: any) => a?.overall_score != null)?.overall_score ?? null;
    const latestOqScore =
      oqResults.find((r: any) => r?.overall_score != null)?.overall_score ??
      oqSessions.find((s: any) => s?.overall_score != null)?.overall_score ??
      null;

    const fullName =
      `${leadRow.first_name || ''} ${leadRow.last_name || ''}`.trim() || leadRow.email || 'Unnamed Lead';

    const clientStorage = collectClientStorageForLead(leadId, sourceOppId, uid);

    exportedEntries.push({
      source_ids: {
        lead_id: leadId,
        opportunity_id: sourceOppId
      },
      can_archive_remove: (leadRow as any).can_delete !== false,
      campaign_ref_key: campaignRefKey,
      summary: {
        leadName: fullName,
        firstName: leadRow.first_name || '',
        lastName: leadRow.last_name || '',
        email: leadRow.email || '',
        companyName: leadRow.company_name || 'Unknown Company',
        jobTitle: leadRow.job_title || '',
        campaignName: inlineCampaignSnapshot?.name || 'Default ICP Campaign',
        campaignIndustry: inlineCampaignSnapshot?.industry || leadRow.lead_industry || '',
        campaignRevenueMotion: inlineCampaignSnapshot?.revenue_motion || '',
        stage,
        leadStatus: leadRow.status || 'New',
        handoverStatus: leadRow.handover_status || null,
        isMqlHandedOver,
        isSqlPromoted,
        isOpportunityPromoted: isOppPromoted,
        mqlScore: primaryMqlQual?.qualification_score ?? leadRow.mql_score ?? null,
        sqlScore: latestSqlScore !== null ? Number(latestSqlScore) : null,
        oqScore: latestOqScore !== null ? Number(latestOqScore) : null,
        mqlEvidenceCount: (mqlEvidenceRows || []).length,
        sqlEvidenceCount: sqlEvidence.length,
        oqEvidenceCount: oqEvidence.length,
        opportunityName: oppFormRecord?.opportunity_name || oppRow?.opportunity_name || null,
        estimatedRevenue: oppFormRecord?.estimated_revenue || null
      },
      data: {
        campaign_ref_key: campaignRefKey,
        campaign_snapshot: inlineCampaignSnapshot,
        lead: scrubRecordObject(leadRow, ['campaign_id']),
        mql_evidence_assessments: (mqlEvidenceRows || [])
          .map((r: any) => scrubRecordObject(r, ['lead_id']))
          .filter(Boolean),
        mql_qualification_result: primaryMqlQual ? scrubRecordObject(primaryMqlQual, ['lead_id']) : null,
        mql_sql_promotions: (mqlSqlPromoRows || [])
          .map((r: any) => scrubRecordObject(r, ['lead_id', 'opportunity_id']))
          .filter(Boolean),
        opportunity: oppRow ? scrubRecordObject(oppRow, ['mql_reference_id']) : null,
        sql_assessments: sqlAssessments.map((a: any, idx: number) => ({
          _ref_key: asmtRefMap.get(String(a.id)) || `asmt_${idx + 1}`,
          ...(scrubRecordObject(a, ['opportunity_id']) || {})
        })),
        sql_evidence_records: sqlEvidence.map((r: any) => ({
          _assessment_ref: asmtRefMap.get(String(r.assessment_id)) || null,
          ...(scrubRecordObject(r, ['assessment_id']) || {})
        })),
        sql_dimension_results: sqlDimensions.map((r: any) => ({
          _assessment_ref: asmtRefMap.get(String(r.assessment_id)) || null,
          ...(scrubRecordObject(r, ['assessment_id']) || {})
        })),
        sql_reasoning_sessions: sqlReasoningSessions.map((r: any) => ({
          _assessment_ref: asmtRefMap.get(String(r.assessment_id)) || null,
          ...(scrubRecordObject(r, ['assessment_id']) || {})
        })),
        sql_recommendations: sqlRecommendations.map((r: any) => ({
          _assessment_ref: asmtRefMap.get(String(r.assessment_id)) || null,
          ...(scrubRecordObject(r, ['assessment_id']) || {})
        })),
        opportunity_form_record: oppFormRecord ? scrubRecordObject(oppFormRecord, ['opportunity_id']) : null,
        opportunity_sql_handover_detail: oppHandoverDetail
          ? {
              _session_ref: oppHandoverDetail.session_id
                ? (sessRefMap.get(String(oppHandoverDetail.session_id)) || null)
                : null,
              ...(scrubRecordObject(oppHandoverDetail, ['opportunity_id', 'session_id']) || {})
            }
          : null,
        opportunity_qualification_sessions: oqSessions.map((s: any, idx: number) => ({
          _ref_key: sessRefMap.get(String(s.id)) || `sess_${idx + 1}`,
          ...(scrubRecordObject(s, ['opportunity_id']) || {})
        })),
        opportunity_qualification_evidence: oqEvidence.map((r: any) => ({
          _session_ref: sessRefMap.get(String(r.session_id)) || null,
          ...(scrubRecordObject(r, ['session_id']) || {})
        })),
        opportunity_qualification_results: oqResults.map((r: any) => ({
          _session_ref: r.session_id ? (sessRefMap.get(String(r.session_id)) || null) : null,
          ...(scrubRecordObject(r, ['session_id', 'opportunity_id']) || {})
        })),
        opportunity_qualification_history: oqHistory.map((r: any) => ({
          _session_ref: r.session_id ? (sessRefMap.get(String(r.session_id)) || null) : null,
          ...(scrubRecordObject(r, ['session_id', 'opportunity_id']) || {})
        })),
        opportunity_promotions: oppPromotions.map((r: any) => ({
          _session_ref: r.session_id ? (sessRefMap.get(String(r.session_id)) || null) : null,
          ...(scrubRecordObject(r, ['session_id', 'opportunity_id']) || {})
        })),
        sql_opportunity_promotions: sqlOppPromotions
          .map((r: any) => scrubRecordObject(r, ['lead_id', 'opportunity_id']))
          .filter(Boolean),
        client_storage: clientStorage
      }
    });
  }

  return {
    entries: exportedEntries,
    campaigns: campaignSnapshotMap
  };
}

export async function exportLeadsViaBackend(leadIds: string[]): Promise<{
  entries: ExportedBackendLeadDescriptor[];
  campaigns: Record<string, LeadArchiveCampaignSnapshot>;
}> {
  const organizationId = getActiveRevOSOrganizationId();
  try {
    const { data, error } = await supabase.functions.invoke('lead-qualification', {
      body: {
        action: 'export-lead-archive',
        ...(organizationId ? { organization_id: organizationId } : {}),
        lead_ids: leadIds
      }
    });

    if (error) {
      let parsedErr: any = null;
      try {
        const ctx = (error as any)?.context;
        if (ctx && typeof ctx.json === 'function') parsedErr = await ctx.json();
      } catch {}
      const errMsg = String(parsedErr?.error || error.message || '');
      if (isEdgeFunctionMissingActionError(errMsg)) {
        return await exportLeadsDirectlyFromClient(leadIds);
      }
      throw new Error(parsedErr?.error || error.message || 'Unable to export selected leads.');
    }
    if (data?.error) {
      const errMsg = String(data.error);
      if (isEdgeFunctionMissingActionError(errMsg)) {
        return await exportLeadsDirectlyFromClient(leadIds);
      }
      throw new Error(errMsg);
    }

    const uid = getActiveRevOSUserId();
    const rawEntries: ExportedBackendLeadDescriptor[] = Array.isArray(data?.entries) ? data.entries : [];
    const enrichedEntries = rawEntries.map((desc) => {
      const clientStorage = collectClientStorageForLead(
        desc.source_ids?.lead_id,
        desc.source_ids?.opportunity_id,
        uid
      );
      return {
        ...desc,
        data: {
          ...desc.data,
          client_storage: clientStorage
        }
      };
    });

    return {
      entries: enrichedEntries,
      campaigns: (data?.campaigns && typeof data.campaigns === 'object' ? data.campaigns : {}) as Record<
        string,
        LeadArchiveCampaignSnapshot
      >
    };
  } catch (err: any) {
    if (isEdgeFunctionMissingActionError(err)) {
      return await exportLeadsDirectlyFromClient(leadIds);
    }
    throw err;
  }
}

export async function importLeadArchiveDirectlyFromClient(params: {
  entries: LeadArchiveEntry[];
  campaigns: Record<string, LeadArchiveCampaignSnapshot>;
}): Promise<{
  importedCount: number;
  campaignsReused: number;
  campaignsCreated: number;
  importedLeads: any[];
}> {
  const userId = await resolveAuthenticatedRevOSUserId();
  if (!userId) {
    throw new Error('Authentication required to import leads.');
  }
  let activeOrgId = getActiveRevOSOrganizationId();
  let ownerMembershipId: string | null = null;
  let organizationalUnitId: string | null = null;

  // Defensively resolve activeOrgId & membership if in-memory context is uninitialized
  if (!activeOrgId) {
    try {
      const { data: revosProf } = await supabase
        .from('revos_profiles')
        .select('org_id')
        .eq('id', userId)
        .maybeSingle();
      if (revosProf?.org_id) {
        activeOrgId = String(revosProf.org_id);
      }
    } catch {}
  }

  if (activeOrgId) {
    const { data: mem } = await supabase
      .from('organization_memberships')
      .select('id, organizational_unit_id, status')
      .eq('organization_id', activeOrgId)
      .eq('user_id', userId)
      .maybeSingle();
    if (mem && mem.status === 'active') {
      ownerMembershipId = String(mem.id);
      organizationalUnitId = mem.organizational_unit_id ? String(mem.organizational_unit_id) : null;
    }
  } else {
    try {
      const { data: memRows } = await supabase
        .from('organization_memberships')
        .select('id, organization_id, organizational_unit_id, status')
        .eq('user_id', userId)
        .eq('status', 'active')
        .limit(1);
      const firstMem = Array.isArray(memRows) ? memRows[0] : null;
      if (firstMem?.organization_id) {
        activeOrgId = String(firstMem.organization_id);
        ownerMembershipId = String(firstMem.id);
        organizationalUnitId = firstMem.organizational_unit_id
          ? String(firstMem.organizational_unit_id)
          : null;
      }
    } catch {}
  }

  // 1. Dual quota gate across 4 Lead Canvas columns & pipeline capacity
  const deltas = countLeadArchiveColumnDeltas(params.entries);
  const quotaChecks: Array<{ key: string; delta: number; stage: string }> = [
    { key: 'lead_column', delta: deltas.leadDelta, stage: 'lead' },
    ...(deltas.mqlDelta > 0 ? [{ key: 'mql_column', delta: deltas.mqlDelta, stage: 'mql' }] : []),
    ...(deltas.sqlDelta > 0 ? [{ key: 'sql_column', delta: deltas.sqlDelta, stage: 'sql' }] : []),
    ...(deltas.oppDelta > 0 ? [{ key: 'opp_column', delta: deltas.oppDelta, stage: 'opportunity' }] : [])
  ];

  for (const qc of quotaChecks) {
    const { data: quotaRes, error: quotaErr } = await supabase.rpc('check_revos_quantity_quota', {
      p_user_id: userId,
      p_resource_key: qc.key,
      p_org_id: activeOrgId,
      p_delta: qc.delta
    });
    if (!quotaErr && quotaRes && quotaRes.allowed === false) {
      const quotaErrObj: any = new Error(quotaRes.message || 'Lead Canvas capacity reached.');
      quotaErrObj.code = quotaRes.code || 'QUANTITY_QUOTA_EXCEEDED';
      quotaErrObj.stage = quotaRes.stage || qc.stage;
      quotaErrObj.used = quotaRes.used;
      quotaErrObj.limit = quotaRes.limit;
      quotaErrObj.active_deals_count = quotaRes.active_deals_count;
      quotaErrObj.pipeline_limit = quotaRes.pipeline_limit;
      throw quotaErrObj;
    }
  }

  // 3. Campaign matching or restoration
  const { data: existingCampRows } = activeOrgId
    ? await supabase.from('mql_campaigns').select('*').eq('org_id', activeOrgId)
    : await supabase.from('mql_campaigns').select('*').eq('created_by', userId);

  const existingCampByMatchKey = new Map<string, any>();
  for (const c of existingCampRows || []) {
    const k = normalizeCampaignMatchKey(c);
    if (!existingCampByMatchKey.has(k)) {
      existingCampByMatchKey.set(k, c);
    }
  }

  const resolvedCampaignIdByRefKey = new Map<string, string>();
  const createdCampaignIdsForRollback: string[] = [];
  const createdLeadIdsForRollback: string[] = [];
  const createdOppIdsForRollback: string[] = [];
  const reusedCampaignIds = new Set<string>();
  const createdCampaignIds = new Set<string>();

  const rollbackAllCreated = async () => {
    for (const lid of createdLeadIdsForRollback) {
      try {
        await supabase.from('sql_opportunity_promotions').delete().eq('lead_id', lid);
        await supabase.from('mql_sql_promotions').delete().eq('lead_id', lid);
        await supabase.from('mql_leads').delete().eq('id', lid);
      } catch {}
    }
    for (const oid of createdOppIdsForRollback) {
      try {
        await supabase.from('sql_opportunity_promotions').delete().eq('opportunity_id', oid);
        await supabase.from('opportunities').delete().eq('id', oid);
      } catch {}
    }
    for (const cid of createdCampaignIdsForRollback) {
      try {
        await supabase.from('mql_campaigns').delete().eq('id', cid);
      } catch {}
    }
    try {
      await supabase.rpc('refresh_revos_engine_quantities_used', {
        p_org_id: activeOrgId,
        p_user_id: userId
      });
    } catch {}
  };

  const resolveOrCreateCampaignId = async (rawEntry: LeadArchiveEntry): Promise<string> => {
    const refKey = String(rawEntry?.campaign_ref_key || rawEntry?.data?.campaign_ref_key || '').trim();
    if (refKey && resolvedCampaignIdByRefKey.has(refKey)) {
      return resolvedCampaignIdByRefKey.get(refKey)!;
    }

    const campSnap =
      (refKey && params.campaigns[refKey]) ||
      rawEntry.data?.campaign_snapshot ||
      null;

    const candidateCamp = {
      name: String(campSnap?.name || rawEntry?.summary?.campaignName || 'Restored ICP Campaign').trim(),
      objective: campSnap?.objective || 'Restored from .revos-lead qualification archive',
      target_market: campSnap?.target_market || '',
      icp_definition: campSnap?.icp_definition || '',
      revenue_motion: campSnap?.revenue_motion || rawEntry?.summary?.campaignRevenueMotion || 'Digital Solution Selling',
      industry: campSnap?.industry || rawEntry?.summary?.campaignIndustry || 'Enterprise Software'
    };

    const matchKey = normalizeCampaignMatchKey(candidateCamp);
    const existingMatch = existingCampByMatchKey.get(matchKey);
    if (existingMatch?.id) {
      reusedCampaignIds.add(String(existingMatch.id));
      if (refKey) resolvedCampaignIdByRefKey.set(refKey, String(existingMatch.id));
      return String(existingMatch.id);
    }

    const insertedCamp = await insertWithSchemaToleranceClient(
      'mql_campaigns',
      {
        ...candidateCamp,
        created_by: userId,
        ...(activeOrgId ? { org_id: activeOrgId } : {}),
        ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {})
      },
      { single: true }
    );

    const newCampId = String(insertedCamp.id);
    createdCampaignIdsForRollback.push(newCampId);
    createdCampaignIds.add(newCampId);
    existingCampByMatchKey.set(matchKey, insertedCamp);
    if (refKey) resolvedCampaignIdByRefKey.set(refKey, newCampId);
    return newCampId;
  };

  const importedLeadsSummary: any[] = [];
  const nowIso = new Date().toISOString();

  try {
    for (const rawEntry of params.entries) {
      const graph: LeadArchiveGraph = (rawEntry?.data || {}) as LeadArchiveGraph;
      const srcLead = graph.lead || {};
      const flags = classifyLeadEntryStages(rawEntry);
      const campaignId = await resolveOrCreateCampaignId(rawEntry);

      const cleanLead = scrubLeadArchiveGraph({ lead: srcLead }).lead || {};
      const rawLeadStatus = String(cleanLead.status || 'New');
      const safeInitialStatus =
        rawLeadStatus === 'SQL' || rawLeadStatus === 'Opportunity'
          ? 'Qualified'
          : rawLeadStatus;

      const preGeneratedLeadId = generateClientUuid();
      const leadInsertPayload = {
        ...cleanLead,
        id: preGeneratedLeadId,
        campaign_id: campaignId,
        first_name: cleanLead.first_name || rawEntry?.summary?.firstName || 'Imported',
        last_name: cleanLead.last_name || rawEntry?.summary?.lastName || 'Lead',
        company_name: cleanLead.company_name || rawEntry?.summary?.companyName || 'Enterprise Account',
        status: safeInitialStatus,
        handover_status: flags.isMql ? 'Handover to Sales' : (cleanLead.handover_status || null),
        is_opportunity: false,
        created_by: userId,
        ...(activeOrgId ? { org_id: activeOrgId } : {}),
        ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {}),
        updated_at: nowIso
      };

      // Insert with returnMinimal (no INSERT ... RETURNING *) to avoid PostgreSQL STABLE snapshot
      // visibility failure in UOAM select mql_leads -> uoam_can_access_mql_lead(id, 'view').
      const insertedLeadMinimal = await insertWithSchemaToleranceClient(
        'mql_leads',
        leadInsertPayload,
        { returnMinimal: true }
      );

      const newLeadId = String(insertedLeadMinimal?.id || preGeneratedLeadId);
      createdLeadIdsForRollback.push(newLeadId);

      let insertedLead = insertedLeadMinimal;
      try {
        const { data: fetchedLead } = await supabase
          .from('mql_leads')
          .select('*')
          .eq('id', newLeadId)
          .maybeSingle();
        if (fetchedLead) insertedLead = fetchedLead;
      } catch {}

      // 1. MQL Evidence Assessments
      const srcMqlEv = Array.isArray(graph.mql_evidence_assessments) ? graph.mql_evidence_assessments : [];
      if (srcMqlEv.length > 0) {
        await insertWithSchemaToleranceClient(
          'mql_evidence_assessments',
          srcMqlEv.map((ev: any) => ({
            ...scrubRecordObject(ev, ['lead_id']),
            lead_id: newLeadId,
            updated_at: nowIso
          }))
        );
      }

      // 2. MQL Qualification Results
      const srcMqlQual = graph.mql_qualification_result || null;
      if (srcMqlQual || flags.isMql) {
        const cleanQual = scrubRecordObject(srcMqlQual, ['lead_id']) || {};
        let recs = cleanQual.recommendations;
        if (flags.isMql) {
          if (recs && typeof recs === 'object' && !Array.isArray(recs)) {
            recs = {
              ...recs,
              is_handed_over: true,
              handover_ticket: {
                ...(recs.handover_ticket && typeof recs.handover_ticket === 'object' ? recs.handover_ticket : {}),
                lead_id: newLeadId,
                is_handed_over: true,
                handed_over_at: recs.handover_ticket?.handed_over_at || nowIso
              }
            };
          } else {
            recs = {
              items: Array.isArray(recs) ? recs : [],
              is_handed_over: true,
              handover_ticket: {
                lead_id: newLeadId,
                is_handed_over: true,
                handed_over_at: nowIso
              }
            };
          }
        }

        await insertWithSchemaToleranceClient('mql_qualification_results', {
          ...cleanQual,
          lead_id: newLeadId,
          qualification_status: cleanQual.qualification_status || (flags.isMql ? 'Qualified MQL' : 'Marketing Nurture'),
          qualification_score: cleanQual.qualification_score ?? cleanLead.mql_score ?? 0,
          confidence_score: cleanQual.confidence_score ?? cleanLead.confidence_score ?? 0,
          recommendations: recs ?? [],
          evaluated_at: cleanQual.evaluated_at || nowIso
        });
      }

      // 3. Linked Opportunity
      let newOppId: string | null = null;
      const hasSqlOrOppArtifacts =
        flags.isSql ||
        flags.isOpportunity ||
        Boolean(graph.opportunity) ||
        (Array.isArray(graph.sql_assessments) && graph.sql_assessments.length > 0) ||
        Boolean(graph.opportunity_form_record) ||
        (Array.isArray(graph.opportunity_qualification_sessions) && graph.opportunity_qualification_sessions.length > 0);

      if (hasSqlOrOppArtifacts) {
        const cleanOpp = scrubRecordObject(graph.opportunity, ['mql_reference_id']) || {};
        const insertedOpp = await insertWithSchemaToleranceClient(
          'opportunities',
          {
            ...cleanOpp,
            company_name: cleanOpp.company_name || insertedLead.company_name,
            industry: cleanOpp.industry || insertedLead.lead_industry || rawEntry?.summary?.campaignIndustry || 'Enterprise Software',
            revenue_motion: cleanOpp.revenue_motion || rawEntry?.summary?.campaignRevenueMotion || 'Digital Solution Selling',
            opportunity_name:
              cleanOpp.opportunity_name ||
              rawEntry?.summary?.opportunityName ||
              `${insertedLead.company_name || 'Enterprise'} Opportunity`,
            source: cleanOpp.source || 'MQL Handover',
            mql_reference_id: newLeadId,
            created_by: userId,
            ...(activeOrgId ? { org_id: activeOrgId, organization_id: activeOrgId } : {}),
            ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {}),
            updated_at: nowIso
          },
          { single: true }
        );
        newOppId = String(insertedOpp.id);
        createdOppIdsForRollback.push(newOppId);
      }

      // 4. MQL -> SQL Promotion
      const srcMqlSqlPromos = Array.isArray(graph.mql_sql_promotions) ? graph.mql_sql_promotions : [];
      if (flags.isSql || srcMqlSqlPromos.length > 0) {
        const promoBase = srcMqlSqlPromos[0] ? scrubRecordObject(srcMqlSqlPromos[0], ['lead_id', 'opportunity_id']) : {};
        await insertWithSchemaToleranceClient('mql_sql_promotions', {
          ...promoBase,
          lead_id: newLeadId,
          ...(newOppId ? { opportunity_id: newOppId } : {}),
          status: promoBase.status || 'Promoted',
          promotion_date: promoBase.promotion_date || nowIso.slice(0, 10),
          promoted_by: userId,
          created_by: userId,
          ...(activeOrgId ? { org_id: activeOrgId } : {}),
          ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {})
        });
      }

      // 5. SQL Assessments & Child Tables
      if (newOppId) {
        const srcSqlAsmts = Array.isArray(graph.sql_assessments) ? graph.sql_assessments : [];
        const asmtIdByRef = new Map<string, string>();
        let firstAsmtId: string | null = null;

        for (let i = 0; i < srcSqlAsmts.length; i += 1) {
          const srcA = srcSqlAsmts[i];
          const refKey = String(srcA?._ref_key || `asmt_${i + 1}`);
          const cleanA = scrubRecordObject(srcA, ['opportunity_id', '_ref_key']) || {};
          const insA = await insertWithSchemaToleranceClient(
            'sql_assessments',
            { ...cleanA, opportunity_id: newOppId },
            { single: true }
          );
          const mappedId = String(insA.id);
          asmtIdByRef.set(refKey, mappedId);
          if (!firstAsmtId) firstAsmtId = mappedId;
        }

        if (firstAsmtId) {
          const mapAsmtRef = (rec: any) => {
            const ref = rec?._assessment_ref ? String(rec._assessment_ref) : '';
            return asmtIdByRef.get(ref) || firstAsmtId;
          };

          const srcSqlEv = Array.isArray(graph.sql_evidence_records) ? graph.sql_evidence_records : [];
          if (srcSqlEv.length > 0) {
            await insertWithSchemaToleranceClient(
              'sql_evidence_records',
              srcSqlEv.map((r: any) => ({
                ...scrubRecordObject(r, ['assessment_id', '_assessment_ref']),
                assessment_id: mapAsmtRef(r)
              }))
            );
          }

          const srcSqlDim = Array.isArray(graph.sql_dimension_results) ? graph.sql_dimension_results : [];
          if (srcSqlDim.length > 0) {
            await insertWithSchemaToleranceClient(
              'sql_dimension_results',
              srcSqlDim.map((r: any) => ({
                ...scrubRecordObject(r, ['assessment_id', '_assessment_ref']),
                assessment_id: mapAsmtRef(r)
              }))
            );
          }

          const srcSqlReason = Array.isArray(graph.sql_reasoning_sessions) ? graph.sql_reasoning_sessions : [];
          if (srcSqlReason.length > 0) {
            await insertWithSchemaToleranceClient(
              'sql_reasoning_sessions',
              srcSqlReason.map((r: any) => ({
                ...scrubRecordObject(r, ['assessment_id', '_assessment_ref']),
                assessment_id: mapAsmtRef(r)
              }))
            );
          }

          const srcSqlRec = Array.isArray(graph.sql_recommendations) ? graph.sql_recommendations : [];
          if (srcSqlRec.length > 0) {
            await insertWithSchemaToleranceClient(
              'sql_recommendations',
              srcSqlRec.map((r: any) => ({
                ...scrubRecordObject(r, ['assessment_id', '_assessment_ref']),
                assessment_id: mapAsmtRef(r)
              }))
            );
          }
        }

        // 6. Opportunity Form Record
        if (graph.opportunity_form_record && typeof graph.opportunity_form_record === 'object') {
          const cleanForm = scrubRecordObject(graph.opportunity_form_record, ['opportunity_id']) || {};
          await insertWithSchemaToleranceClient('opportunity_form_records', {
            ...cleanForm,
            opportunity_id: newOppId,
            company_name: cleanForm.company_name || insertedLead.company_name || 'Enterprise Account',
            opportunity_name: cleanForm.opportunity_name || rawEntry?.summary?.opportunityName || `${insertedLead.company_name} Opportunity`,
            updated_at: nowIso
          });
        }

        // 7. OQ Sessions & Children
        const srcOqSess = Array.isArray(graph.opportunity_qualification_sessions)
          ? graph.opportunity_qualification_sessions
          : [];
        const sessIdByRef = new Map<string, string>();
        let firstSessId: string | null = null;

        for (let i = 0; i < srcOqSess.length; i += 1) {
          const srcS = srcOqSess[i];
          const refKey = String(srcS?._ref_key || `sess_${i + 1}`);
          const cleanS = scrubRecordObject(srcS, ['opportunity_id', '_ref_key']) || {};
          const insS = await insertWithSchemaToleranceClient(
            'opportunity_qualification_sessions',
            { ...cleanS, opportunity_id: newOppId, updated_at: nowIso },
            { single: true }
          );
          const mappedId = String(insS.id);
          sessIdByRef.set(refKey, mappedId);
          if (!firstSessId) firstSessId = mappedId;
        }

        const resolveSessRef = (rec: any) => {
          const ref = rec?._session_ref ? String(rec._session_ref) : '';
          return (ref && sessIdByRef.get(ref)) || firstSessId || null;
        };

        if (graph.opportunity_sql_handover_detail && typeof graph.opportunity_sql_handover_detail === 'object') {
          const cleanHo = scrubRecordObject(graph.opportunity_sql_handover_detail, ['opportunity_id', 'session_id', '_session_ref']) || {};
          await insertWithSchemaToleranceClient('opportunity_sql_handover_details', {
            ...cleanHo,
            opportunity_id: newOppId,
            ...(resolveSessRef(graph.opportunity_sql_handover_detail) ? { session_id: resolveSessRef(graph.opportunity_sql_handover_detail) } : {}),
            updated_at: nowIso
          });
        }

        const srcOqEv = Array.isArray(graph.opportunity_qualification_evidence) ? graph.opportunity_qualification_evidence : [];
        if (srcOqEv.length > 0 && firstSessId) {
          await insertWithSchemaToleranceClient(
            'opportunity_qualification_evidence',
            srcOqEv.map((r: any) => ({
              ...scrubRecordObject(r, ['session_id', '_session_ref']),
              session_id: resolveSessRef(r) || firstSessId,
              updated_at: nowIso
            }))
          );
        }

        const srcOqRes = Array.isArray(graph.opportunity_qualification_results) ? graph.opportunity_qualification_results : [];
        if (srcOqRes.length > 0) {
          for (const r of srcOqRes) {
            const targetSessId = resolveSessRef(r);
            if (!targetSessId) continue;
            await insertWithSchemaToleranceClient('opportunity_qualification_results', {
              ...scrubRecordObject(r, ['session_id', 'opportunity_id', '_session_ref']),
              session_id: targetSessId,
              opportunity_id: newOppId
            });
          }
        }

        const srcOqHist = Array.isArray(graph.opportunity_qualification_history) ? graph.opportunity_qualification_history : [];
        if (srcOqHist.length > 0) {
          await insertWithSchemaToleranceClient(
            'opportunity_qualification_history',
            srcOqHist.map((r: any) => ({
              ...scrubRecordObject(r, ['session_id', 'opportunity_id', '_session_ref']),
              opportunity_id: newOppId,
              ...(resolveSessRef(r) ? { session_id: resolveSessRef(r) } : {})
            }))
          );
        }

        const srcOppPromos = Array.isArray(graph.opportunity_promotions) ? graph.opportunity_promotions : [];
        if (srcOppPromos.length > 0) {
          const p = srcOppPromos[0];
          await insertWithSchemaToleranceClient('opportunity_promotions', {
            ...scrubRecordObject(p, ['session_id', 'opportunity_id', '_session_ref']),
            opportunity_id: newOppId,
            ...(resolveSessRef(p) ? { session_id: resolveSessRef(p) } : {}),
            promoted_by: userId,
            created_by: userId,
            ...(activeOrgId ? { org_id: activeOrgId } : {}),
            ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {}),
            updated_at: nowIso
          });
        }

        // 8. SQL -> Opportunity Promotion
        const srcSqlOppPromos = Array.isArray(graph.sql_opportunity_promotions) ? graph.sql_opportunity_promotions : [];
        if (flags.isOpportunity || srcSqlOppPromos.length > 0) {
          const sop = srcSqlOppPromos[0] ? scrubRecordObject(srcSqlOppPromos[0], ['lead_id', 'opportunity_id']) : {};
          await insertWithSchemaToleranceClient('sql_opportunity_promotions', {
            ...sop,
            lead_id: newLeadId,
            opportunity_id: newOppId,
            status: sop.status || 'Promoted',
            promoted_by: userId,
            created_by: userId,
            ...(activeOrgId ? { org_id: activeOrgId } : {}),
            ...(ownerMembershipId ? { owner_membership_id: ownerMembershipId, organizational_unit_id: organizationalUnitId } : {}),
            updated_at: nowIso
          });

          try {
            await supabase
              .from('mql_leads')
              .update({ is_opportunity: true, updated_at: nowIso })
              .eq('id', newLeadId);
          } catch {}
        }
      }

      importedLeadsSummary.push({
        new_lead_id: newLeadId,
        new_opportunity_id: newOppId,
        campaign_id: campaignId,
        stage: flags.isOpportunity ? 'Opportunity' : flags.isSql ? 'SQL' : flags.isMql ? 'MQL' : 'Lead',
        client_storage: graph?.client_storage || null
      });
    }
  } catch (err: any) {
    await rollbackAllCreated();
    throw err;
  }

  // Rehydrate client scoped storage
  removeScopedStorageItem('revos_cached_promoted_lead_ids', userId);
  removeScopedStorageItem('sql_opportunity_promoted_lead_ids', userId);
  removeScopedStorageItem('revos_cached_opp_revenue_map', userId);
  removeScopedStorageItem('revos_cached_opp_name_map', userId);

  importedLeadsSummary.forEach((rec, idx) => {
    const srcStorage = rec.client_storage || params.entries[idx]?.data?.client_storage || null;
    rehydrateClientStorageForLead({
      userId,
      newLeadId: rec.new_lead_id,
      newOppId: rec.new_opportunity_id || null,
      storage: srcStorage,
      stage: rec.stage
    });
  });

  try {
    await supabase.rpc('refresh_revos_engine_quantities_used', {
      p_org_id: activeOrgId,
      p_user_id: userId
    });
  } catch {}

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('opportunity_form_updated'));
    window.dispatchEvent(new CustomEvent('opportunity_qualification_updated'));
  }

  return {
    importedCount: importedLeadsSummary.length,
    campaignsReused: reusedCampaignIds.size,
    campaignsCreated: createdCampaignIds.size,
    importedLeads: importedLeadsSummary
  };
}

export async function importLeadArchiveViaBackend(params: {
  entries: LeadArchiveEntry[];
  campaigns: Record<string, LeadArchiveCampaignSnapshot>;
}): Promise<{
  importedCount: number;
  campaignsReused: number;
  campaignsCreated: number;
  importedLeads: any[];
}> {
  const organizationId = getActiveRevOSOrganizationId();
  const payloadEntries = params.entries.map((entry) => ({
    campaign_ref_key: entry.campaign_ref_key,
    summary: entry.summary,
    data: entry.data
  }));

  try {
    const { data, error } = await supabase.functions.invoke('lead-qualification', {
      body: {
        action: 'import-lead-archive',
        ...(organizationId ? { organization_id: organizationId } : {}),
        campaigns: params.campaigns,
        entries: payloadEntries
      }
    });

    if (error) {
      let parsedErr: any = null;
      try {
        const ctx = (error as any)?.context;
        if (ctx && typeof ctx.json === 'function') {
          parsedErr = await ctx.json();
        }
      } catch {}
      const errMsg = String(parsedErr?.error || parsedErr?.message || error.message || '');
      if (parsedErr?.code === 'QUANTITY_QUOTA_EXCEEDED' || parsedErr?.code === 'PIPELINE_DEALS_QUOTA_EXCEEDED') {
        const quotaErr: any = new Error(parsedErr.message || parsedErr.error || 'Lead Canvas quota reached.');
        quotaErr.code = parsedErr.code;
        quotaErr.http_status = 429;
        quotaErr.stage = parsedErr.stage || (parsedErr.code === 'PIPELINE_DEALS_QUOTA_EXCEEDED' ? 'pipeline' : 'lead');
        quotaErr.used = parsedErr.used;
        quotaErr.limit = parsedErr.limit;
        quotaErr.active_deals_count = parsedErr.active_deals_count;
        quotaErr.pipeline_limit = parsedErr.pipeline_limit;
        throw quotaErr;
      }
      if (isEdgeFunctionMissingActionError(errMsg)) {
        return await importLeadArchiveDirectlyFromClient(params);
      }
      throw new Error(parsedErr?.error || error.message || 'Unable to import selected leads.');
    }

    if (data?.error) {
      const errMsg = String(data.error);
      if (data.code === 'QUANTITY_QUOTA_EXCEEDED' || data.code === 'PIPELINE_DEALS_QUOTA_EXCEEDED') {
        const errObj: any = new Error(errMsg);
        errObj.code = data.code;
        errObj.stage = data.stage;
        errObj.used = data.used;
        errObj.limit = data.limit;
        errObj.active_deals_count = data.active_deals_count;
        errObj.pipeline_limit = data.pipeline_limit;
        throw errObj;
      }
      if (isEdgeFunctionMissingActionError(errMsg)) {
        return await importLeadArchiveDirectlyFromClient(params);
      }
      const errObj: any = new Error(errMsg);
      if (data.code) errObj.code = data.code;
      if (data.stage) errObj.stage = data.stage;
      throw errObj;
    }

    const uid = getActiveRevOSUserId();
    const importedList = Array.isArray(data?.imported_leads) ? data.imported_leads : [];
    if (uid) {
      removeScopedStorageItem('revos_cached_promoted_lead_ids', uid);
      removeScopedStorageItem('sql_opportunity_promoted_lead_ids', uid);
      removeScopedStorageItem('revos_cached_opp_revenue_map', uid);
      removeScopedStorageItem('revos_cached_opp_name_map', uid);

      importedList.forEach((rec: any, idx: number) => {
        const srcStorage = rec?.client_storage || params.entries[idx]?.data?.client_storage || null;
        rehydrateClientStorageForLead({
          userId: uid,
          newLeadId: rec?.new_lead_id,
          newOppId: rec?.new_opportunity_id || null,
          storage: srcStorage,
          stage: rec?.stage || params.entries[idx]?.summary?.stage
        });
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('opportunity_form_updated'));
      window.dispatchEvent(new CustomEvent('opportunity_qualification_updated'));
    }

    return {
      importedCount: Number(data?.imported_count || importedList.length),
      campaignsReused: Number(data?.campaigns_reused || 0),
      campaignsCreated: Number(data?.campaigns_created || 0),
      importedLeads: importedList
    };
  } catch (err: any) {
    if (err?.code === 'QUANTITY_QUOTA_EXCEEDED' || err?.code === 'PIPELINE_DEALS_QUOTA_EXCEEDED') {
      throw err;
    }
    if (isEdgeFunctionMissingActionError(err)) {
      return await importLeadArchiveDirectlyFromClient(params);
    }
    throw err;
  }
}

export async function archiveRemoveLeadsDirectlyFromClient(
  leadIds: string[],
  oppIdsByLead?: Record<string, string | null>
): Promise<{ removedLeadIds: string[] }> {
  const cleanIds = Array.from(new Set(leadIds.map((id) => String(id || '').trim()).filter(Boolean)));
  if (cleanIds.length === 0) return { removedLeadIds: [] };

  const userId = await resolveAuthenticatedRevOSUserId();
  const activeOrgId = getActiveRevOSOrganizationId();
  const removedLeadIds: string[] = [];

  for (const lid of cleanIds) {
    const [{ data: linkedOpps }, { data: sqlOppRows }] = await Promise.all([
      supabase.from('opportunities').select('id').eq('mql_reference_id', lid),
      supabase.from('sql_opportunity_promotions').select('opportunity_id').eq('lead_id', lid)
    ]);
    const oppIdsToRemove = Array.from(
      new Set(
        [
          ...(linkedOpps || []).map((o: any) => o?.id),
          ...(sqlOppRows || []).map((p: any) => p?.opportunity_id),
          ...(oppIdsByLead?.[lid] ? [oppIdsByLead[lid]] : [])
        ].filter(Boolean)
      )
    ) as string[];

    await supabase.from('sql_opportunity_promotions').delete().eq('lead_id', lid);
    await supabase.from('mql_sql_promotions').delete().eq('lead_id', lid);
    if (oppIdsToRemove.length > 0) {
      await supabase.from('sql_opportunity_promotions').delete().in('opportunity_id', oppIdsToRemove);
      await supabase.from('opportunities').delete().in('id', oppIdsToRemove);
    }
    const { error: delLeadErr } = await supabase.from('mql_leads').delete().eq('id', lid);
    if (delLeadErr) throw delLeadErr;
    removedLeadIds.push(lid);
  }

  if (userId) {
    removeScopedStorageItem('revos_cached_promoted_lead_ids', userId);
    removeScopedStorageItem('sql_opportunity_promoted_lead_ids', userId);
    removeScopedStorageItem('revos_cached_opp_revenue_map', userId);
    removeScopedStorageItem('revos_cached_opp_name_map', userId);
    for (const lid of cleanIds) {
      cleanupClientStorageForLead(lid, oppIdsByLead?.[lid] || null, userId);
    }
  }

  try {
    await supabase.rpc('refresh_revos_engine_quantities_used', {
      p_org_id: activeOrgId,
      p_user_id: userId
    });
  } catch {}

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('opportunity_form_updated'));
    window.dispatchEvent(new CustomEvent('opportunity_qualification_updated'));
  }

  return { removedLeadIds };
}

export async function archiveRemoveLeadsViaBackend(
  leadIds: string[],
  oppIdsByLead?: Record<string, string | null>
): Promise<{ removedLeadIds: string[] }> {
  const cleanIds = leadIds.map((id) => String(id || '').trim()).filter(Boolean);
  if (cleanIds.length === 0) return { removedLeadIds: [] };

  const organizationId = getActiveRevOSOrganizationId();
  try {
    const { data, error } = await supabase.functions.invoke('lead-qualification', {
      body: {
        action: 'archive-remove-lead-archive',
        ...(organizationId ? { organization_id: organizationId } : {}),
        lead_ids: cleanIds
      }
    });

    if (error) {
      let parsedErr: any = null;
      try {
        const ctx = (error as any)?.context;
        if (ctx && typeof ctx.json === 'function') parsedErr = await ctx.json();
      } catch {}
      const errMsg = String(parsedErr?.error || error.message || '');
      if (isEdgeFunctionMissingActionError(errMsg)) {
        return await archiveRemoveLeadsDirectlyFromClient(cleanIds, oppIdsByLead);
      }
      throw new Error(parsedErr?.error || error.message || 'Unable to archive and remove selected leads.');
    }
    if (data?.error) {
      const errMsg = String(data.error);
      if (isEdgeFunctionMissingActionError(errMsg)) {
        return await archiveRemoveLeadsDirectlyFromClient(cleanIds, oppIdsByLead);
      }
      throw new Error(errMsg);
    }

    const uid = getActiveRevOSUserId();
    if (uid) {
      removeScopedStorageItem('revos_cached_promoted_lead_ids', uid);
      removeScopedStorageItem('sql_opportunity_promoted_lead_ids', uid);
      removeScopedStorageItem('revos_cached_opp_revenue_map', uid);
      removeScopedStorageItem('revos_cached_opp_name_map', uid);
      for (const lid of cleanIds) {
        cleanupClientStorageForLead(lid, oppIdsByLead?.[lid] || null, uid);
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('opportunity_form_updated'));
      window.dispatchEvent(new CustomEvent('opportunity_qualification_updated'));
    }

    return {
      removedLeadIds: Array.isArray(data?.removed_lead_ids) ? data.removed_lead_ids : cleanIds
    };
  } catch (err: any) {
    if (isEdgeFunctionMissingActionError(err)) {
      return await archiveRemoveLeadsDirectlyFromClient(cleanIds, oppIdsByLead);
    }
    throw err;
  }
}

