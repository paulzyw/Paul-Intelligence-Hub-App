import { supabase } from '../../../../lib/supabase';
import type { PipelineCardItem } from '../components/PipelineCard';
import {
  invalidatePipelinePortfolioCache
} from './pipelinePortfolioLoader';
import {
  getActiveRevOSOrganizationId,
  getActiveRevOSUserId,
  removeScopedStorageItem
} from '../../utils/userIsolation';

export const PIPELINE_ARCHIVE_FORMAT = 'revos-pipeline-opportunity-archive' as const;
export const PIPELINE_ARCHIVE_SCHEMA_VERSION = 1 as const;
export const PIPELINE_ARCHIVE_SOURCE_SYSTEM = 'RevOS_Pipeline_Archive_Import' as const;

export interface PipelineArchiveSummary {
  companyName: string;
  opportunityName: string;
  source: 'Inherited' | 'Created';
  pipelineStage: string;
  opportunityStage: string;
  lifecycleStatus: string;
  dealValue: number;
  currency: string;
  industry: string;
  revenueMotion: string;
  businessSegment?: string | null;
  isClosed: boolean;
  consumesActiveSlot: boolean;
  materializedInPipelineDb: boolean;
  evidenceCount: number;
  assessmentCount: number;
  snapshotCount: number;
  latestWinability: number | null;
  latestHealth: string | null;
}

export interface PipelineArchiveGraph {
  opportunity: Record<string, any>;
  form_record: Record<string, any> | null;
  handover_detail: Record<string, any> | null;
  inheritance: Array<Record<string, any>>;
  evidence: Array<Record<string, any>>;
  evidence_relationships: Array<Record<string, any>>;
  assessments: Array<Record<string, any>>;
  padf_results: Array<Record<string, any>>;
  swot_results: Array<Record<string, any>>;
  risks: Array<Record<string, any>>;
  strategies: Array<Record<string, any>>;
  actions: Array<Record<string, any>>;
  snapshots: Array<Record<string, any>>;
}

export interface PipelineArchiveEntry {
  summary: PipelineArchiveSummary;
  data: PipelineArchiveGraph;
}

export interface PipelineArchiveBundle {
  format: typeof PIPELINE_ARCHIVE_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  checksumSha256: string;
  opportunities: PipelineArchiveEntry[];
}

export interface PipelineArchiveParseSuccess {
  ok: true;
  bundle: PipelineArchiveBundle;
}

export interface PipelineArchiveParseError {
  ok: false;
  error: string;
}

export type PipelineArchiveParseResult = PipelineArchiveParseSuccess | PipelineArchiveParseError;

export interface ExportedBackendItemDescriptor {
  pipeline_id: string | null;
  can_archive_remove: boolean;
  summary: PipelineArchiveSummary;
  data: PipelineArchiveGraph;
}

const IDENTITY_AND_LINK_KEYS = new Set([
  'id',
  'created_by',
  'owner_email',
  'org_id',
  'owner_membership_id',
  'organizational_unit_id',
  'lead_id',
  'opportunity_id',
  'tenant_id',
  'source_session_id',
  'source_result_id',
  'source_qualification_id',
  'initial_intelligence_source_id'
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

export function canonicalPipelineJsonStringify(value: unknown): string {
  return JSON.stringify(stableSortValue(value));
}

export async function computePipelineSha256Hex(input: string): Promise<string> {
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

export function isPipelineArchiveClosed(input: {
  lifecycle_status?: string | null;
  lifecycleStatus?: string | null;
  pipeline_stage?: string | null;
  pipelineStage?: string | null;
}): boolean {
  const life = String(input?.lifecycle_status ?? input?.lifecycleStatus ?? '')
    .trim()
    .toUpperCase();
  const stage = String(input?.pipeline_stage ?? input?.pipelineStage ?? '').trim();
  return (
    life === 'CLOSED_WON' ||
    life === 'CLOSED_LOST' ||
    stage === 'Closed Won' ||
    stage === 'Closed Lost'
  );
}

export function countActivePipelineSlotsRequired(entries: PipelineArchiveEntry[]): number {
  if (!Array.isArray(entries)) return 0;
  return entries.filter((entry) => {
    const opp = entry?.data?.opportunity || {};
    return !isPipelineArchiveClosed({
      lifecycle_status: opp.lifecycle_status ?? entry?.summary?.lifecycleStatus,
      pipeline_stage: opp.pipeline_stage ?? entry?.summary?.pipelineStage
    });
  }).length;
}

export function canArchiveRemovePipelineCard(
  item: PipelineCardItem,
  hasDeletePermission = true
): boolean {
  if (!hasDeletePermission) return false;
  const opp = item.pipeline_opp;
  if (!opp?.pipeline_id) return false;
  if (opp.lead_id || opp.opportunity_id) return false;

  const isImportedArchive =
    opp.source_system === PIPELINE_ARCHIVE_SOURCE_SYSTEM ||
    Boolean((opp.metadata as any)?.imported_archive);
  const isCreated =
    item.source === 'Created' ||
    String(opp.source || '').trim().toLowerCase() === 'created' ||
    opp.source_system === 'RevOS_Pipeline_Direct_Creation';

  return isCreated || isImportedArchive;
}

function scrubRecordObject(
  raw: unknown,
  extraDropKeys: string[] = []
): Record<string, any> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const dropSet = new Set([...IDENTITY_AND_LINK_KEYS, ...extraDropKeys]);
  const out: Record<string, any> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!dropSet.has(key) && val !== undefined) {
      out[key] = deepCloneJsonSafe(val);
    }
  }
  return out;
}

export function scrubPipelineOpportunityGraph(
  rawGraph: Partial<PipelineArchiveGraph>
): PipelineArchiveGraph {
  const opp = scrubRecordObject(rawGraph.opportunity);
  const normalizedSource: 'Created' | 'Inherited' =
    String(opp.source || '').trim().toLowerCase() === 'created' ||
    opp.source_system === 'RevOS_Pipeline_Direct_Creation' ||
    opp.metadata?.original_source === 'Created' ||
    opp.metadata?.creation_origin === 'RevOS_Pipeline_Direct_Creation'
      ? 'Created'
      : 'Inherited';

  opp.source = normalizedSource;
  opp.source_system = PIPELINE_ARCHIVE_SOURCE_SYSTEM;
  opp.metadata = {
    ...(opp.metadata && typeof opp.metadata === 'object' ? opp.metadata : {}),
    imported_archive: true,
    original_source: normalizedSource
  };

  const formRec = rawGraph.form_record ? scrubRecordObject(rawGraph.form_record) : null;
  if (formRec && Object.keys(formRec).length > 0) {
    formRec.source = normalizedSource;
  }

  const hoRec = rawGraph.handover_detail ? scrubRecordObject(rawGraph.handover_detail) : null;
  if (hoRec && Object.keys(hoRec).length > 0) {
    hoRec.source = normalizedSource;
  }

  return {
    opportunity: opp,
    form_record: formRec && Object.keys(formRec).length > 0 ? formRec : null,
    handover_detail: hoRec && Object.keys(hoRec).length > 0 ? hoRec : null,
    inheritance: Array.isArray(rawGraph.inheritance)
      ? rawGraph.inheritance.map((r) => scrubRecordObject(r))
      : [],
    evidence: Array.isArray(rawGraph.evidence)
      ? rawGraph.evidence.map((r) => scrubRecordObject(r))
      : [],
    evidence_relationships: Array.isArray(rawGraph.evidence_relationships)
      ? rawGraph.evidence_relationships.map((r) => scrubRecordObject(r))
      : [],
    assessments: Array.isArray(rawGraph.assessments)
      ? rawGraph.assessments.map((r) => scrubRecordObject(r))
      : [],
    padf_results: Array.isArray(rawGraph.padf_results)
      ? rawGraph.padf_results.map((r) => scrubRecordObject(r))
      : [],
    swot_results: Array.isArray(rawGraph.swot_results)
      ? rawGraph.swot_results.map((r) => scrubRecordObject(r))
      : [],
    risks: Array.isArray(rawGraph.risks)
      ? rawGraph.risks.map((r) => scrubRecordObject(r))
      : [],
    strategies: Array.isArray(rawGraph.strategies)
      ? rawGraph.strategies.map((r) => scrubRecordObject(r))
      : [],
    actions: Array.isArray(rawGraph.actions)
      ? rawGraph.actions.map((r) => scrubRecordObject(r))
      : [],
    snapshots: Array.isArray(rawGraph.snapshots)
      ? rawGraph.snapshots.map((r) => {
          const cleanSnap = scrubRecordObject(r);
          if (cleanSnap.full_snapshot_payload && typeof cleanSnap.full_snapshot_payload === 'object') {
            const payload = scrubRecordObject(cleanSnap.full_snapshot_payload);
            if (payload.assessment && typeof payload.assessment === 'object') {
              payload.assessment = scrubRecordObject(payload.assessment);
            }
            if (Array.isArray(payload.padf_results)) {
              payload.padf_results = payload.padf_results.map((pr: unknown) => scrubRecordObject(pr));
            }
            if (Array.isArray(payload.swot_results)) {
              payload.swot_results = payload.swot_results.map((sr: unknown) => scrubRecordObject(sr));
            }
            if (Array.isArray(payload.risks)) {
              payload.risks = payload.risks.map((rk: unknown) => scrubRecordObject(rk));
            }
            if (Array.isArray(payload.strategies)) {
              payload.strategies = payload.strategies.map((st: unknown) => scrubRecordObject(st));
            }
            cleanSnap.full_snapshot_payload = payload;
          }
          return cleanSnap;
        })
      : []
  };
}

function deriveSummaryFromGraph(
  graph: PipelineArchiveGraph,
  hintSummary?: Partial<PipelineArchiveSummary>
): PipelineArchiveSummary {
  const opp = graph.opportunity || {};
  const form = graph.form_record || {};
  const latestAsmt =
    graph.assessments.length > 0
      ? graph.assessments[graph.assessments.length - 1]
      : null;
  const source: 'Created' | 'Inherited' =
    String(opp.source || hintSummary?.source || '')
      .trim()
      .toLowerCase() === 'created'
      ? 'Created'
      : 'Inherited';
  const pipelineStage = String(
    opp.pipeline_stage || form.pipeline_stage || hintSummary?.pipelineStage || 'Qualification'
  );
  const lifecycleStatus = String(
    opp.lifecycle_status ||
      hintSummary?.lifecycleStatus ||
      (pipelineStage === 'Closed Won'
        ? 'CLOSED_WON'
        : pipelineStage === 'Closed Lost'
          ? 'CLOSED_LOST'
          : 'ACTIVE')
  );
  const closed = isPipelineArchiveClosed({
    lifecycle_status: lifecycleStatus,
    pipeline_stage: pipelineStage
  });

  return {
    companyName: String(
      opp.customer_name || form.company_name || hintSummary?.companyName || 'Enterprise Customer'
    ),
    opportunityName: String(
      opp.opportunity_name ||
        form.opportunity_name ||
        hintSummary?.opportunityName ||
        'Pipeline Opportunity'
    ),
    source,
    pipelineStage,
    opportunityStage: String(
      opp.sales_stage ||
        form.opportunity_stage ||
        hintSummary?.opportunityStage ||
        'Emerging Opportunity'
    ),
    lifecycleStatus,
    dealValue: Number(opp.deal_value ?? form.deal_value ?? hintSummary?.dealValue ?? 0) || 0,
    currency: String(opp.currency || hintSummary?.currency || 'USD'),
    industry: String(
      opp.industry_name || form.industry || hintSummary?.industry || 'Enterprise Software & Cloud Platforms'
    ),
    revenueMotion: String(
      opp.revenue_motion_name || form.revenue_motion || hintSummary?.revenueMotion || 'Digital Solution Selling'
    ),
    businessSegment:
      opp.business_segment || form.business_segment || hintSummary?.businessSegment || null,
    isClosed: closed,
    consumesActiveSlot: !closed,
    materializedInPipelineDb: Boolean(
      hintSummary?.materializedInPipelineDb ?? graph.assessments.length > 0
    ),
    evidenceCount: graph.evidence.length,
    assessmentCount: graph.assessments.length,
    snapshotCount: graph.snapshots.length,
    latestWinability:
      latestAsmt?.risk_adjusted_winability !== undefined
        ? Number(latestAsmt.risk_adjusted_winability)
        : hintSummary?.latestWinability ?? null,
    latestHealth: latestAsmt?.pipeline_health || hintSummary?.latestHealth || null
  };
}

export async function buildPipelineArchiveBundle(
  items: Array<{ summary?: Partial<PipelineArchiveSummary>; data: Partial<PipelineArchiveGraph> }>,
  now: Date = new Date()
): Promise<PipelineArchiveBundle> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Select at least one pipeline opportunity to export.');
  }

  const opportunities: PipelineArchiveEntry[] = items.map((item) => {
    const cleanGraph = scrubPipelineOpportunityGraph(item.data);
    return {
      summary: deriveSummaryFromGraph(cleanGraph, item.summary),
      data: cleanGraph
    };
  });

  const checksumSha256 = await computePipelineSha256Hex(
    canonicalPipelineJsonStringify(opportunities)
  );

  return {
    format: PIPELINE_ARCHIVE_FORMAT,
    schemaVersion: PIPELINE_ARCHIVE_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    checksumSha256,
    opportunities
  };
}

export function serializePipelineArchive(bundle: PipelineArchiveBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function buildPipelineArchiveFilename(
  entries: Array<{ opportunityName?: string; companyName?: string }>,
  now: Date = new Date()
): string {
  const datePart = now.toISOString().slice(0, 10);
  if (entries.length === 1) {
    const raw = entries[0]?.opportunityName || entries[0]?.companyName || 'opportunity';
    const slug = raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return `revos-pipeline-${slug || 'opportunity'}-${datePart}.revos-pipeline`;
  }
  return `revos-pipeline-${entries.length}-opportunities-${datePart}.revos-pipeline`;
}

export function triggerPipelineArchiveDownload(
  bundle: PipelineArchiveBundle,
  filename: string
): void {
  const content = serializePipelineArchive(bundle);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function parseAndVerifyPipelineArchive(
  rawText: string
): Promise<PipelineArchiveParseResult> {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'The selected archive file is empty.' };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Invalid archive file: unable to parse JSON structure.'
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid archive file structure.' };
  }

  if (parsed.format !== PIPELINE_ARCHIVE_FORMAT) {
    return {
      ok: false,
      error:
        'Unsupported file format. Please select a valid RevOS Pipeline (.revos-pipeline) archive bundle.'
    };
  }

  if (Number(parsed.schemaVersion) !== PIPELINE_ARCHIVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported archive schema version (${String(parsed.schemaVersion ?? 'unknown')}).`
    };
  }

  if (!Array.isArray(parsed.opportunities) || parsed.opportunities.length === 0) {
    return {
      ok: false,
      error: 'This archive file does not contain any pipeline opportunities.'
    };
  }

  const providedChecksum = String(parsed.checksumSha256 || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(providedChecksum)) {
    return {
      ok: false,
      error: 'Missing or invalid SHA-256 integrity checksum in archive file.'
    };
  }

  const expectedChecksum = (
    await computePipelineSha256Hex(canonicalPipelineJsonStringify(parsed.opportunities))
  ).toLowerCase();

  if (providedChecksum !== expectedChecksum) {
    return {
      ok: false,
      error:
        'Archive integrity check failed: checksum mismatch. The file may be corrupted or modified.'
    };
  }

  const normalizedOpportunities: PipelineArchiveEntry[] = parsed.opportunities.map((entry: any) => {
    const cleanGraph = scrubPipelineOpportunityGraph(entry?.data ?? entry);
    return {
      summary: deriveSummaryFromGraph(cleanGraph, entry?.summary),
      data: cleanGraph
    };
  });

  return {
    ok: true,
    bundle: {
      format: PIPELINE_ARCHIVE_FORMAT,
      schemaVersion: PIPELINE_ARCHIVE_SCHEMA_VERSION,
      exportedAt:
        typeof parsed.exportedAt === 'string' && parsed.exportedAt
          ? parsed.exportedAt
          : new Date().toISOString(),
      checksumSha256: expectedChecksum,
      opportunities: normalizedOpportunities
    }
  };
}

export function resolveImportedOpportunityTitle(
  desiredTitle: string,
  existingTitles: string[]
): string {
  const base = desiredTitle.trim() || 'Imported Pipeline Opportunity';
  const normalizedSet = new Set(
    existingTitles.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean)
  );
  if (!normalizedSet.has(base.toLowerCase())) {
    return base;
  }
  const importedBase = `${base} (Imported)`;
  if (!normalizedSet.has(importedBase.toLowerCase())) {
    return importedBase;
  }
  let counter = 2;
  while (normalizedSet.has(`${base} (Imported ${counter})`.toLowerCase())) {
    counter += 1;
  }
  return `${base} (Imported ${counter})`;
}

/**
 * Pure reference/ID remapper mirroring server-side `import-pipeline-archive` transformation
 * for unit verification and deterministic multi-table FK remapping.
 */
export function remapPipelineOpportunityGraphForImport(params: {
  graph: PipelineArchiveGraph;
  existingTitles: string[];
  titleOverride?: string;
  importerUserId: string;
  importerEmail?: string | null;
  activeOrgId: string | null;
  ownerMembershipId: string | null;
  organizationalUnitId: string | null;
  idSeed?: string;
}): {
  newPipelineId: string;
  resolvedOpportunityName: string;
  isClosed: boolean;
  opportunity: Record<string, any>;
  form_record: Record<string, any> | null;
  handover_detail: Record<string, any> | null;
  inheritance: Array<Record<string, any>>;
  evidence: Array<Record<string, any>>;
  evidence_relationships: Array<Record<string, any>>;
  assessments: Array<Record<string, any>>;
  padf_results: Array<Record<string, any>>;
  swot_results: Array<Record<string, any>>;
  risks: Array<Record<string, any>>;
  strategies: Array<Record<string, any>>;
  actions: Array<Record<string, any>>;
  snapshots: Array<Record<string, any>>;
} {
  const seed = (
    params.idSeed ||
    globalThis.crypto?.randomUUID?.().replace(/-/g, '').toUpperCase() ||
    `${Date.now().toString(36).toUpperCase()}ABCDEF`
  ).slice(0, 12);

  const clean = scrubPipelineOpportunityGraph(params.graph);
  const isCreated = clean.opportunity.source === 'Created';
  const newPipelineId = isCreated
    ? `PIPE_DIRECT_${seed}`
    : `PIPE_ARCHIVE_${seed}`;

  const resolvedOpportunityName = resolveImportedOpportunityTitle(
    params.titleOverride !== undefined
      ? params.titleOverride
      : String(clean.opportunity.opportunity_name || ''),
    params.existingTitles
  );

  const evidenceIdMap = new Map<string, string>();
  const assessmentIdMap = new Map<string, string>();
  const riskIdMap = new Map<string, string>();
  const strategyIdMap = new Map<string, string>();

  clean.evidence.forEach((ev, idx) => {
    const oldId = String(ev.evidence_instance_id || `EV_OLD_${idx}`);
    evidenceIdMap.set(oldId, `EV_${seed.slice(0, 8)}_${idx + 1}`);
  });
  clean.assessments.forEach((asmt, idx) => {
    const oldId = String(asmt.assessment_id || `ASMT_OLD_${idx}`);
    assessmentIdMap.set(oldId, `ASMT_${seed.slice(0, 8)}_${idx + 1}`);
  });
  clean.risks.forEach((r, idx) => {
    const oldId = String(r.risk_instance_id || `RSK_OLD_${idx}`);
    riskIdMap.set(oldId, `RSK_${seed.slice(0, 8)}_${idx + 1}`);
  });
  clean.strategies.forEach((s, idx) => {
    const oldId = String(s.strategy_instance_id || `STRAT_OLD_${idx}`);
    strategyIdMap.set(oldId, `STRAT_${seed.slice(0, 8)}_${idx + 1}`);
  });

  const remapArr = (arr: unknown, map: Map<string, string>): any[] => {
    if (!Array.isArray(arr)) return [];
    return arr.map((item) => {
      if (typeof item === 'string') return map.get(item) || item;
      if (item && typeof item === 'object' && typeof (item as any).evidence_instance_id === 'string') {
        const obj = { ...(item as Record<string, any>) };
        obj.evidence_instance_id = map.get(obj.evidence_instance_id) || obj.evidence_instance_id;
        return obj;
      }
      return deepCloneJsonSafe(item);
    });
  };

  const resolveAsmt = (oldId: unknown): string | null => {
    const mapped = assessmentIdMap.get(String(oldId || ''));
    if (mapped) return mapped;
    const first = assessmentIdMap.values().next();
    return first && !first.done ? first.value : null;
  };

  const closed = isPipelineArchiveClosed({
    lifecycle_status: clean.opportunity.lifecycle_status,
    pipeline_stage: clean.opportunity.pipeline_stage
  });

  const opportunity = {
    ...clean.opportunity,
    pipeline_id: newPipelineId,
    lead_id: null,
    opportunity_id: null,
    tenant_id: null,
    opportunity_name: resolvedOpportunityName,
    source_system: PIPELINE_ARCHIVE_SOURCE_SYSTEM,
    created_by: params.importerUserId,
    owner_email: params.importerEmail ?? null,
    org_id: params.activeOrgId,
    owner_membership_id: params.ownerMembershipId,
    organizational_unit_id: params.organizationalUnitId
  };

  const form_record = clean.form_record
    ? {
        ...clean.form_record,
        pipeline_id: newPipelineId,
        lead_id: null,
        opportunity_id: null,
        opportunity_name: resolvedOpportunityName,
        created_by: params.importerUserId,
        org_id: params.activeOrgId,
        owner_membership_id: params.ownerMembershipId,
        organizational_unit_id: params.organizationalUnitId
      }
    : null;

  const handover_detail = clean.handover_detail
    ? {
        ...clean.handover_detail,
        pipeline_id: newPipelineId,
        lead_id: null,
        opportunity_id: null,
        source_session_id: null,
        source_result_id: null,
        created_by: params.importerUserId,
        org_id: params.activeOrgId,
        owner_membership_id: params.ownerMembershipId,
        organizational_unit_id: params.organizationalUnitId
      }
    : null;

  const inheritance = clean.inheritance.map((r, idx) => ({
    ...r,
    inheritance_id: `INH_${seed.slice(0, 8)}_${idx + 1}`,
    pipeline_id: newPipelineId,
    lead_id: null,
    opportunity_id: null,
    source_qualification_id: null
  }));

  const evidence = clean.evidence.map((r, idx) => ({
    ...r,
    evidence_instance_id:
      evidenceIdMap.get(String(r.evidence_instance_id || `EV_OLD_${idx}`)) ||
      `EV_${seed.slice(0, 8)}_${idx + 1}`,
    pipeline_id: newPipelineId
  }));

  const evidence_relationships = clean.evidence_relationships
    .map((r, idx) => {
      const remappedEv = evidenceIdMap.get(String(r.evidence_instance_id || ''));
      if (!remappedEv) return null;
      return {
        ...r,
        relationship_id: `REL_${seed.slice(0, 8)}_${idx + 1}`,
        evidence_instance_id: remappedEv,
        pipeline_id: newPipelineId
      };
    })
    .filter(Boolean) as Array<Record<string, any>>;

  const assessments = clean.assessments.map((r, idx) => {
    const rawOut =
      r.raw_reasoning_output && typeof r.raw_reasoning_output === 'object'
        ? {
            ...r.raw_reasoning_output,
            ...(Array.isArray(r.raw_reasoning_output.evidence_assessments)
              ? {
                  evidence_assessments: remapArr(
                    r.raw_reasoning_output.evidence_assessments,
                    evidenceIdMap
                  )
                }
              : {})
          }
        : {};
    return {
      ...r,
      assessment_id:
        assessmentIdMap.get(String(r.assessment_id || `ASMT_OLD_${idx}`)) ||
        `ASMT_${seed.slice(0, 8)}_${idx + 1}`,
      pipeline_id: newPipelineId,
      initial_intelligence_source_id: null,
      raw_reasoning_output: rawOut,
      created_by: params.importerEmail || params.importerUserId
    };
  });

  const padf_results = clean.padf_results
    .map((r) => {
      const asmtFk = resolveAsmt(r.assessment_id);
      if (!asmtFk) return null;
      return {
        ...r,
        assessment_id: asmtFk,
        pipeline_id: newPipelineId,
        evidence_references: remapArr(r.evidence_references, evidenceIdMap)
      };
    })
    .filter(Boolean) as Array<Record<string, any>>;

  const swot_results = clean.swot_results
    .map((r) => {
      const asmtFk = resolveAsmt(r.assessment_id);
      if (!asmtFk) return null;
      return {
        ...r,
        assessment_id: asmtFk,
        pipeline_id: newPipelineId,
        supporting_evidence_ids: remapArr(r.supporting_evidence_ids, evidenceIdMap),
        contradicting_evidence_ids: remapArr(r.contradicting_evidence_ids, evidenceIdMap)
      };
    })
    .filter(Boolean) as Array<Record<string, any>>;

  const risks = clean.risks
    .map((r, idx) => {
      const asmtFk = resolveAsmt(r.assessment_id);
      if (!asmtFk) return null;
      return {
        ...r,
        risk_instance_id:
          riskIdMap.get(String(r.risk_instance_id || `RSK_OLD_${idx}`)) ||
          `RSK_${seed.slice(0, 8)}_${idx + 1}`,
        assessment_id: asmtFk,
        pipeline_id: newPipelineId,
        triggering_evidence: remapArr(r.triggering_evidence, evidenceIdMap)
      };
    })
    .filter(Boolean) as Array<Record<string, any>>;

  const strategies = clean.strategies
    .map((r, idx) => {
      const asmtFk = resolveAsmt(r.assessment_id);
      if (!asmtFk) return null;
      return {
        ...r,
        strategy_instance_id:
          strategyIdMap.get(String(r.strategy_instance_id || `STRAT_OLD_${idx}`)) ||
          `STRAT_${seed.slice(0, 8)}_${idx + 1}`,
        assessment_id: asmtFk,
        pipeline_id: newPipelineId,
        supporting_evidence_ids: remapArr(r.supporting_evidence_ids, evidenceIdMap),
        related_risk_ids: remapArr(r.related_risk_ids, riskIdMap)
      };
    })
    .filter(Boolean) as Array<Record<string, any>>;

  const actions = clean.actions.map((r, idx) => ({
    ...r,
    action_id: `ACT_${seed.slice(0, 8)}_${idx + 1}`,
    strategy_instance_id: r.strategy_instance_id
      ? strategyIdMap.get(String(r.strategy_instance_id)) || null
      : null,
    pipeline_id: newPipelineId
  }));

  const snapshots = clean.snapshots
    .map((r, idx) => {
      const asmtFk = resolveAsmt(r.assessment_id);
      if (!asmtFk) return null;
      const payload = deepCloneJsonSafe(r.full_snapshot_payload || {});
      if (payload.assessment && typeof payload.assessment === 'object') {
        payload.assessment.assessment_id = asmtFk;
        payload.assessment.pipeline_id = newPipelineId;
        payload.assessment.initial_intelligence_source_id = null;
      }
      if (Array.isArray(payload.padf_results)) {
        payload.padf_results = payload.padf_results.map((pr: any) => ({
          ...pr,
          assessment_id: asmtFk,
          pipeline_id: newPipelineId,
          evidence_references: remapArr(pr?.evidence_references, evidenceIdMap)
        }));
      }
      return {
        ...r,
        snapshot_id: `SNAP_${seed.slice(0, 8)}_${idx + 1}`,
        assessment_id: asmtFk,
        pipeline_id: newPipelineId,
        full_snapshot_payload: payload
      };
    })
    .filter(Boolean) as Array<Record<string, any>>;

  return {
    newPipelineId,
    resolvedOpportunityName,
    isClosed: closed,
    opportunity,
    form_record,
    handover_detail,
    inheritance,
    evidence,
    evidence_relationships,
    assessments,
    padf_results,
    swot_results,
    risks,
    strategies,
    actions,
    snapshots
  };
}

export async function exportPipelineOpportunitiesViaBackend(
  items: PipelineCardItem[]
): Promise<ExportedBackendItemDescriptor[]> {
  const organizationId = getActiveRevOSOrganizationId();
  const payloadItems = items.map((item) => ({
    pipeline_id: item.pipeline_opp?.pipeline_id || null,
    item_id: item.id,
    source: item.source || 'Inherited',
    fallback_summary: {
      companyName: item.company_name,
      opportunityName: item.opportunity_name,
      pipelineStage: item.pipeline_stage,
      opportunityStage: item.opportunity_stage,
      dealValue: item.estimated_value,
      industry: item.industry,
      revenueMotion: item.revenue_motion,
      businessSegment: item.business_segment || null,
      expectedCloseDate: item.expected_close_date || null,
      opportunityOwner: item.opportunity_owner || null
    }
  }));

  const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
    body: {
      action: 'export-pipeline-archive',
      ...(organizationId ? { organization_id: organizationId } : {}),
      items: payloadItems
    }
  });

  if (error) {
    throw new Error(error.message || 'Unable to export selected pipeline opportunities.');
  }
  if (data?.error) {
    throw new Error(String(data.error));
  }

  return Array.isArray(data?.entries) ? data.entries : [];
}

export async function importPipelineOpportunitiesViaBackend(params: {
  entries: Array<{ entry: PipelineArchiveEntry; titleOverride?: string }>;
}): Promise<{
  importedCount: number;
  activeSlotsConsumed: number;
  opportunities: any[];
}> {
  const organizationId = getActiveRevOSOrganizationId();
  const payloadEntries = params.entries.map(({ entry, titleOverride }) => ({
    title_override: titleOverride !== undefined ? titleOverride : entry.summary.opportunityName,
    data: entry.data
  }));

  const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
    body: {
      action: 'import-pipeline-archive',
      ...(organizationId ? { organization_id: organizationId } : {}),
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
      const quotaErr: any = new Error(parsedErr.message || parsedErr.error || 'Pipeline deal quota reached.');
      quotaErr.code = parsedErr.code;
      quotaErr.http_status = 429;
      quotaErr.used = parsedErr.used;
      quotaErr.limit = parsedErr.limit;
      throw quotaErr;
    }
    throw new Error(parsedErr?.error || error.message || 'Unable to import selected opportunities.');
  }

  if (data?.error) {
    const errObj: any = new Error(String(data.error));
    if (data.code) errObj.code = data.code;
    if (data.used !== undefined) errObj.used = data.used;
    if (data.limit !== undefined) errObj.limit = data.limit;
    throw errObj;
  }

  invalidatePipelinePortfolioCache();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pipeline_portfolio_updated'));
  }

  return {
    importedCount: Number(data?.imported_count || 0),
    activeSlotsConsumed: Number(data?.active_slots_consumed || 0),
    opportunities: Array.isArray(data?.opportunities) ? data.opportunities : []
  };
}

export async function archiveRemovePipelineOpportunitiesViaBackend(
  pipelineIds: string[]
): Promise<{ removedPipelineIds: string[] }> {
  const cleanIds = pipelineIds.map((id) => String(id || '').trim()).filter(Boolean);
  if (cleanIds.length === 0) return { removedPipelineIds: [] };

  const organizationId = getActiveRevOSOrganizationId();
  const { data, error } = await supabase.functions.invoke('pipeline-assessment', {
    body: {
      action: 'archive-remove-pipeline-opportunities',
      ...(organizationId ? { organization_id: organizationId } : {}),
      pipeline_ids: cleanIds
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
    throw new Error(parsedErr?.error || error.message || 'Unable to archive and remove opportunities.');
  }

  if (data?.error) {
    throw new Error(String(data.error));
  }

  // Purge strictly Pipeline-Engine-only scoped localStorage entries (never touch Lead Canvas caches)
  const uid = getActiveRevOSUserId();
  if (uid) {
    for (const pid of cleanIds) {
      removeScopedStorageItem(`pipeline_handover_detail_${pid}`, uid);
      removeScopedStorageItem(`pipeline_isolated_card_edits_${pid}`, uid);
    }
  }

  invalidatePipelinePortfolioCache();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pipeline_portfolio_updated'));
  }

  return {
    removedPipelineIds: Array.isArray(data?.removed_pipeline_ids) ? data.removed_pipeline_ids : cleanIds
  };
}
