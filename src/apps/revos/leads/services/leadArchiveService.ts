import { supabase } from '../../../../lib/supabase';
import { MQLCampaign } from '../../types/mql';
import {
  getActiveRevOSOrganizationId,
  getActiveRevOSUserId,
  getScopedStorageItem,
  removeScopedStorageItem,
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

export async function exportLeadsViaBackend(leadIds: string[]): Promise<{
  entries: ExportedBackendLeadDescriptor[];
  campaigns: Record<string, LeadArchiveCampaignSnapshot>;
}> {
  const organizationId = getActiveRevOSOrganizationId();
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
    throw new Error(parsedErr?.error || error.message || 'Unable to export selected leads.');
  }
  if (data?.error) {
    throw new Error(String(data.error));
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
    throw new Error(parsedErr?.error || error.message || 'Unable to import selected leads.');
  }

  if (data?.error) {
    const errObj: any = new Error(String(data.error));
    if (data.code) errObj.code = data.code;
    if (data.stage) errObj.stage = data.stage;
    if (data.used !== undefined) errObj.used = data.used;
    if (data.limit !== undefined) errObj.limit = data.limit;
    if (data.active_deals_count !== undefined) errObj.active_deals_count = data.active_deals_count;
    if (data.pipeline_limit !== undefined) errObj.pipeline_limit = data.pipeline_limit;
    throw errObj;
  }

  // Rehydrate client scoped storage & invalidate stale promotion caches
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
}

export async function archiveRemoveLeadsViaBackend(
  leadIds: string[],
  oppIdsByLead?: Record<string, string | null>
): Promise<{ removedLeadIds: string[] }> {
  const cleanIds = leadIds.map((id) => String(id || '').trim()).filter(Boolean);
  if (cleanIds.length === 0) return { removedLeadIds: [] };

  const organizationId = getActiveRevOSOrganizationId();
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
    throw new Error(parsedErr?.error || error.message || 'Unable to archive and remove selected leads.');
  }
  if (data?.error) {
    throw new Error(String(data.error));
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
}
