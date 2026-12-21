import { supabase } from '../../../../lib/supabase';
import { checkRevosQuantityQuotaBackend } from '../../services/authAdminService';
import {
  getActiveRevOSOrganizationId,
  resolveAuthenticatedRevOSUserId
} from '../../utils/userIsolation';
import { getVEConfigurationService } from '../config';
import {
  VE_EVIDENCE_ALLOWED_MIME_TYPES,
  VEClientError,
  valueEngineeringService
} from './valueEngineeringService';
import type { VEProjectRecord } from '../types';

export const VE_ARCHIVE_FORMAT = 'revos-value-engineering-archive' as const;
export const VE_ARCHIVE_SCHEMA_VERSION = 1 as const;
export const VE_ARCHIVE_EXTENSION = '.revos-value' as const;

export interface VEArchiveProjectSummary {
  projectName: string;
  customerOrganizationName: string;
  segmentId: string;
  solutionCategoryId: string;
  currentPhase: string;
  workflowStatus: string;
  projectHealth: string;
  completedSteps: number;
  evidenceCount: number;
  businessCaseCount: number;
  reportingCurrency: string;
  latestRoi: number | null;
  latestNpv: number | null;
}

export interface VEArchiveProjectGraph {
  project: Record<string, any>;
  context_snapshots: Array<Record<string, any>>;
  solution_profile: Record<string, any> | null;
  solution_capabilities: Array<Record<string, any>>;
  workflow_steps: Array<Record<string, any>>;
  workshops: Array<Record<string, any>>;
  workshop_questions: Array<Record<string, any>>;
  workshop_responses: Array<Record<string, any>>;
  workshop_reports: Array<Record<string, any>>;
  evidence: Array<Record<string, any>>;
  evidence_links: Array<Record<string, any>>;
  dimension_assessments: Array<Record<string, any>>;
  business_problems: Array<Record<string, any>>;
  root_causes: Array<Record<string, any>>;
  business_impacts: Array<Record<string, any>>;
  value_drivers: Array<Record<string, any>>;
  solution_mappings: Array<Record<string, any>>;
  value_driver_relationships: Array<Record<string, any>>;
  value_hypotheses: Array<Record<string, any>>;
  baselines_kpis: Array<Record<string, any>>;
  assumptions: Array<Record<string, any>>;
  financial_model: Record<string, any> | null;
  benefit_streams: Array<Record<string, any>>;
  cost_streams: Array<Record<string, any>>;
  financial_scenarios: Array<Record<string, any>>;
  financial_calculation_runs: Array<Record<string, any>>;
  financial_sensitivities: Array<Record<string, any>>;
  business_cases: Array<Record<string, any>>;
  business_case_versions: Array<Record<string, any>>;
  executive_communications: Array<Record<string, any>>;
  realization_plans: Array<Record<string, any>>;
  realization_activities: Array<Record<string, any>>;
  realization_measurements: Array<Record<string, any>>;
  ai_reasoning_runs: Array<Record<string, any>>;
  impact_flags: Array<Record<string, any>>;
}

export interface VEArchiveEntry {
  summary: VEArchiveProjectSummary;
  data: VEArchiveProjectGraph;
}

export interface VEArchiveBundle {
  format: typeof VE_ARCHIVE_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  checksumSha256: string;
  projects: VEArchiveEntry[];
}

export interface VEArchiveParseSuccess {
  ok: true;
  bundle: VEArchiveBundle;
}

export interface VEArchiveParseError {
  ok: false;
  error: string;
}

export type VEArchiveParseResult = VEArchiveParseSuccess | VEArchiveParseError;

const IDENTITY_AND_TENANT_DROP_KEYS = new Set([
  'org_id',
  'owner_membership_id',
  'organizational_unit_id',
  'created_by',
  'updated_by',
  'archived_by',
  'deleted_at',
  'deleted_by',
  'entered_by',
  'validated_by',
  'reviewed_by',
  'user_confirmed_by',
  'calculated_by',
  'approved_by',
  'owner_user_id',
  'recorded_by',
  'initiated_by',
  'resolved_by',
  'primary_opportunity_id',
  'primary_opportunity_source',
  'storage_path'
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

export function canonicalVeJsonStringify(value: unknown): string {
  return JSON.stringify(stableSortValue(value));
}

export async function computeVeSha256Hex(input: string): Promise<string> {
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

function scrubRecordObject(raw: unknown): Record<string, any> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, any> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!IDENTITY_AND_TENANT_DROP_KEYS.has(key) && val !== undefined) {
      out[key] = deepCloneJsonSafe(val);
    }
  }
  return out;
}

function scrubOpportunityContext(rawCtx: unknown): Record<string, any> {
  if (!rawCtx || typeof rawCtx !== 'object' || Array.isArray(rawCtx)) return {};
  const clone = deepCloneJsonSafe(rawCtx) as Record<string, any>;
  delete clone.__ve_trash;
  delete clone.org_id;
  delete clone.owner_membership_id;
  delete clone.organizational_unit_id;
  delete clone.created_by;
  return clone;
}

function scrubRowList(list: unknown): Array<Record<string, any>> {
  return Array.isArray(list) ? list.map((item) => scrubRecordObject(item)) : [];
}

export function scrubVeProjectGraph(rawGraph: Partial<VEArchiveProjectGraph>): VEArchiveProjectGraph {
  const proj = scrubRecordObject(rawGraph.project);
  proj.opportunity_context = scrubOpportunityContext(proj.opportunity_context);

  const solProfile = rawGraph.solution_profile ? scrubRecordObject(rawGraph.solution_profile) : null;
  const finModel = rawGraph.financial_model ? scrubRecordObject(rawGraph.financial_model) : null;

  return {
    project: proj,
    context_snapshots: scrubRowList(rawGraph.context_snapshots),
    solution_profile: solProfile && Object.keys(solProfile).length > 0 ? solProfile : null,
    solution_capabilities: scrubRowList(rawGraph.solution_capabilities),
    workflow_steps: scrubRowList(rawGraph.workflow_steps),
    workshops: scrubRowList(rawGraph.workshops),
    workshop_questions: scrubRowList(rawGraph.workshop_questions),
    workshop_responses: scrubRowList(rawGraph.workshop_responses),
    workshop_reports: scrubRowList(rawGraph.workshop_reports),
    evidence: scrubRowList(rawGraph.evidence),
    evidence_links: scrubRowList(rawGraph.evidence_links),
    dimension_assessments: scrubRowList(rawGraph.dimension_assessments),
    business_problems: scrubRowList(rawGraph.business_problems),
    root_causes: scrubRowList(rawGraph.root_causes),
    business_impacts: scrubRowList(rawGraph.business_impacts),
    value_drivers: scrubRowList(rawGraph.value_drivers),
    solution_mappings: scrubRowList(rawGraph.solution_mappings),
    value_driver_relationships: scrubRowList(rawGraph.value_driver_relationships),
    value_hypotheses: scrubRowList(rawGraph.value_hypotheses),
    baselines_kpis: scrubRowList(rawGraph.baselines_kpis),
    assumptions: scrubRowList(rawGraph.assumptions),
    financial_model: finModel && Object.keys(finModel).length > 0 ? finModel : null,
    benefit_streams: scrubRowList(rawGraph.benefit_streams),
    cost_streams: scrubRowList(rawGraph.cost_streams),
    financial_scenarios: scrubRowList(rawGraph.financial_scenarios),
    financial_calculation_runs: scrubRowList(rawGraph.financial_calculation_runs),
    financial_sensitivities: scrubRowList(rawGraph.financial_sensitivities),
    business_cases: scrubRowList(rawGraph.business_cases),
    business_case_versions: scrubRowList(rawGraph.business_case_versions),
    executive_communications: scrubRowList(rawGraph.executive_communications),
    realization_plans: scrubRowList(rawGraph.realization_plans),
    realization_activities: scrubRowList(rawGraph.realization_activities),
    realization_measurements: scrubRowList(rawGraph.realization_measurements),
    ai_reasoning_runs: scrubRowList(rawGraph.ai_reasoning_runs),
    impact_flags: scrubRowList(rawGraph.impact_flags)
  };
}

function deriveSummaryFromGraph(
  graph: VEArchiveProjectGraph,
  hintSummary?: Partial<VEArchiveProjectSummary>
): VEArchiveProjectSummary {
  const proj = graph.project || {};
  const runs = graph.financial_calculation_runs || [];
  const latestRun = runs.length > 0 ? runs[runs.length - 1] : null;
  const completedSteps = (graph.workflow_steps || []).filter(
    (s) => s?.workflow_status === 'completed'
  ).length;

  return {
    projectName: String(proj.project_name || hintSummary?.projectName || 'Value Engineering Project'),
    customerOrganizationName: String(
      proj.customer_organization_name ||
        hintSummary?.customerOrganizationName ||
        'Enterprise Customer'
    ),
    segmentId: String(
      proj.customer_business_segment_id || hintSummary?.segmentId || 'not_yet_determined'
    ),
    solutionCategoryId: String(
      proj.primary_solution_category_id || hintSummary?.solutionCategoryId || 'not_yet_determined'
    ),
    currentPhase: String(proj.current_phase || hintSummary?.currentPhase || 'PHASE_1'),
    workflowStatus: String(proj.workflow_status || hintSummary?.workflowStatus || 'in_progress'),
    projectHealth: String(proj.project_health || hintSummary?.projectHealth || 'on_track'),
    completedSteps:
      graph.workflow_steps.length > 0 ? completedSteps : Number(hintSummary?.completedSteps || 0),
    evidenceCount: graph.evidence.length,
    businessCaseCount: graph.business_cases.length,
    reportingCurrency: String(
      graph.financial_model?.reporting_currency || hintSummary?.reportingCurrency || 'USD'
    ),
    latestRoi:
      latestRun?.metric_results?.roi_pct !== undefined && latestRun?.metric_results?.roi_pct !== null
        ? Number(latestRun.metric_results.roi_pct)
        : hintSummary?.latestRoi ?? null,
    latestNpv:
      latestRun?.metric_results?.npv !== undefined && latestRun?.metric_results?.npv !== null
        ? Number(latestRun.metric_results.npv)
        : hintSummary?.latestNpv ?? null
  };
}

export async function buildVeArchiveBundle(
  items: Array<{ summary?: Partial<VEArchiveProjectSummary>; data: Partial<VEArchiveProjectGraph> }>,
  now: Date = new Date()
): Promise<VEArchiveBundle> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Select at least one Value Engineering project to export.');
  }

  const projects: VEArchiveEntry[] = items.map((item) => {
    const cleanGraph = scrubVeProjectGraph(item.data);
    return {
      summary: deriveSummaryFromGraph(cleanGraph, item.summary),
      data: cleanGraph
    };
  });

  const checksumSha256 = await computeVeSha256Hex(canonicalVeJsonStringify(projects));

  return {
    format: VE_ARCHIVE_FORMAT,
    schemaVersion: VE_ARCHIVE_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    checksumSha256,
    projects
  };
}

export function serializeVeArchive(bundle: VEArchiveBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function buildVeArchiveFilename(
  entries: Array<{ projectName?: string; customerOrganizationName?: string }>,
  now: Date = new Date()
): string {
  const datePart = now.toISOString().slice(0, 10);
  if (entries.length === 1) {
    const raw = entries[0]?.projectName || entries[0]?.customerOrganizationName || 'project';
    const slug = raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return `revos-value-${slug || 'project'}-${datePart}${VE_ARCHIVE_EXTENSION}`;
  }
  return `revos-value-${entries.length}-projects-${datePart}${VE_ARCHIVE_EXTENSION}`;
}

export function triggerVeArchiveDownload(bundle: VEArchiveBundle, filename: string): void {
  const content = serializeVeArchive(bundle);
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

export async function parseAndVerifyVeArchive(rawText: string): Promise<VEArchiveParseResult> {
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

  if (parsed.format !== VE_ARCHIVE_FORMAT) {
    return {
      ok: false,
      error: `Unsupported file format. Please select a valid RevOS Value Engineering (${VE_ARCHIVE_EXTENSION}) archive bundle.`
    };
  }

  if (Number(parsed.schemaVersion) !== VE_ARCHIVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported archive schema version (${String(parsed.schemaVersion ?? 'unknown')}).`
    };
  }

  if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
    return {
      ok: false,
      error: 'This archive file does not contain any Value Engineering projects.'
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
    await computeVeSha256Hex(canonicalVeJsonStringify(parsed.projects))
  ).toLowerCase();

  if (providedChecksum !== expectedChecksum) {
    return {
      ok: false,
      error:
        'Archive integrity check failed: checksum mismatch. The file may be corrupted or modified.'
    };
  }

  const normalizedProjects: VEArchiveEntry[] = parsed.projects.map((entry: any) => {
    const cleanGraph = scrubVeProjectGraph(entry?.data ?? entry);
    return {
      summary: deriveSummaryFromGraph(cleanGraph, entry?.summary),
      data: cleanGraph
    };
  });

  return {
    ok: true,
    bundle: {
      format: VE_ARCHIVE_FORMAT,
      schemaVersion: VE_ARCHIVE_SCHEMA_VERSION,
      exportedAt:
        typeof parsed.exportedAt === 'string' && parsed.exportedAt
          ? parsed.exportedAt
          : new Date().toISOString(),
      checksumSha256: expectedChecksum,
      projects: normalizedProjects
    }
  };
}

export function resolveImportedVeProjectName(
  desiredTitle: string,
  existingTitles: string[]
): string {
  const base = desiredTitle.trim() || 'Imported VE Project';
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

export function countBusinessCasesRequiredForImport(entries: VEArchiveEntry[]): number {
  if (!Array.isArray(entries)) return 0;
  return entries.reduce((sum, entry) => {
    const cases = entry?.data?.business_cases;
    return sum + (Array.isArray(cases) ? cases.length : Number(entry?.summary?.businessCaseCount || 0));
  }, 0);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NYD_SET = new Set(['not_yet_determined', 'not_yet_classified', '']);
const MAX_INLINE_EVIDENCE_BYTES_PER_FILE = 2 * 1024 * 1024;
const MAX_INLINE_EVIDENCE_BYTES_TOTAL = 8 * 1024 * 1024;

const CANONICAL_WORKFLOW_STEPS: ReadonlyArray<{
  step_number: number;
  workflow_step_id: string;
  workflow_phase_id: 'PHASE_1' | 'PHASE_2' | 'PHASE_3' | 'PHASE_4';
  step_name: string;
}> = [
  { step_number: 1, workflow_step_id: 'VE-STEP-01', workflow_phase_id: 'PHASE_1', step_name: 'Customer & Opportunity Context / Initial Configuration' },
  { step_number: 2, workflow_step_id: 'VE-STEP-02', workflow_phase_id: 'PHASE_1', step_name: 'Solution Definition & Capability Mapping' },
  { step_number: 3, workflow_step_id: 'VE-STEP-03', workflow_phase_id: 'PHASE_2', step_name: 'Business Context Discovery' },
  { step_number: 4, workflow_step_id: 'VE-STEP-04', workflow_phase_id: 'PHASE_2', step_name: 'Business Problem Discovery' },
  { step_number: 5, workflow_step_id: 'VE-STEP-05', workflow_phase_id: 'PHASE_2', step_name: 'Root Cause Investigation' },
  { step_number: 6, workflow_step_id: 'VE-STEP-06', workflow_phase_id: 'PHASE_2', step_name: 'Business Impact Assessment' },
  { step_number: 7, workflow_step_id: 'VE-STEP-07', workflow_phase_id: 'PHASE_2', step_name: 'Value Driver Identification' },
  { step_number: 8, workflow_step_id: 'VE-STEP-08', workflow_phase_id: 'PHASE_2', step_name: 'Value Hypothesis Development' },
  { step_number: 9, workflow_step_id: 'VE-STEP-09', workflow_phase_id: 'PHASE_3', step_name: 'Baseline & Assumptions' },
  { step_number: 10, workflow_step_id: 'VE-STEP-10', workflow_phase_id: 'PHASE_3', step_name: 'Economic Impact Quantification' },
  { step_number: 11, workflow_step_id: 'VE-STEP-11', workflow_phase_id: 'PHASE_3', step_name: 'Investment & Financial Analysis' },
  { step_number: 12, workflow_step_id: 'VE-STEP-12', workflow_phase_id: 'PHASE_4', step_name: 'Business Case Development' },
  { step_number: 13, workflow_step_id: 'VE-STEP-13', workflow_phase_id: 'PHASE_4', step_name: 'Executive Value Communication' },
  { step_number: 14, workflow_step_id: 'VE-STEP-14', workflow_phase_id: 'PHASE_4', step_name: 'Value Realization Planning' }
];

const CANONICAL_WORKSHOPS: ReadonlyArray<{
  workshop_type: 'WS-01' | 'WS-02' | 'WS-03' | 'WS-04' | 'WS-05' | 'WS-06';
  workshop_name: string;
  description: string;
}> = [
  { workshop_type: 'WS-01', workshop_name: 'Business Context Discovery', description: 'Understand strategic priorities, operational environment, and key workflows.' },
  { workshop_type: 'WS-02', workshop_name: 'Business Problem Discovery', description: 'Identify and prioritize verified customer business problems and operational bottlenecks.' },
  { workshop_type: 'WS-03', workshop_name: 'Root Cause Investigation', description: 'Trace underlying operational, architectural, and workflow causes of prioritized problems.' },
  { workshop_type: 'WS-04', workshop_name: 'Business Impact Assessment', description: 'Evaluate operational, financial, risk, and customer consequences of unaddressed problems.' },
  { workshop_type: 'WS-05', workshop_name: 'Value Driver Discovery', description: 'Align customer improvement levers, solution capabilities, and canonical value drivers.' },
  { workshop_type: 'WS-06', workshop_name: 'Baseline and KPI Discovery', description: 'Establish measurable current-state KPI baselines, targets, and empirical assumptions.' }
];

function isUuid(val: unknown): val is string {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

function cleanString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val.trim() : fallback;
}

function cleanStringArray(arr: unknown, maxLen = 25): string[] {
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
        if (out.length >= maxLen) break;
      }
    }
  }
  return out;
}

function generateFreshUuid(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function scrubRowWithExtraDrop(raw: unknown, extraDrop: string[] = []): Record<string, any> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const drop = new Set([...IDENTITY_AND_TENANT_DROP_KEYS, ...extraDrop]);
  const out: Record<string, any> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!drop.has(key) && val !== undefined) {
      out[key] = deepCloneJsonSafe(val);
    }
  }
  return out;
}

function sanitizeStorageFilename(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || 'evidence-file';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '').slice(0, 120);
  if (!cleaned || cleaned.includes('..')) {
    throw new VEClientError('VE_VALIDATION_ERROR', 'Invalid evidence filename.');
  }
  return cleaned;
}

function assertSafeEvidenceStoragePath(
  storagePath: string,
  expectedOrgId: string,
  expectedProjectId: string
): void {
  if (!storagePath || storagePath.includes('..') || storagePath.startsWith('/')) {
    throw new VEClientError('VE_VALIDATION_ERROR', 'Invalid evidence storage_path.');
  }
  const parts = storagePath.split('/');
  if (
    parts.length < 4 ||
    parts[0] !== expectedOrgId ||
    parts[1] !== expectedProjectId ||
    !isUuid(parts[2])
  ) {
    throw new VEClientError(
      'VE_VALIDATION_ERROR',
      "Evidence storage_path must follow '{org_id}/{ve_project_id}/{evidence_id}/{filename}'."
    );
  }
}

function remapIdList(arr: unknown, idMap: Map<string, string>): any[] {
  if (!Array.isArray(arr)) return [];
  return arr.map((item) => {
    if (typeof item === 'string') {
      return idMap.get(item) || item;
    }
    return item;
  });
}

function isVeProjectTrashed(projectRow: Record<string, any> | null | undefined): boolean {
  if (!projectRow) return false;
  if (projectRow.deleted_at) return true;
  const trashMeta = projectRow.opportunity_context?.__ve_trash;
  return Boolean(trashMeta && typeof trashMeta === 'object' && trashMeta.deleted_at);
}

function normalizeVeProjectRow(projectRow: Record<string, any>): VEProjectRecord {
  const trashMeta = projectRow.opportunity_context?.__ve_trash;
  return {
    ...projectRow,
    deleted_at: projectRow.deleted_at ?? trashMeta?.deleted_at ?? null,
    deleted_by: projectRow.deleted_by ?? trashMeta?.deleted_by ?? null
  } as VEProjectRecord;
}

function computeClientClassificationStatus(project: {
  customer_business_segment_id?: string | null;
  solution_engagement_motion_id?: string | null;
  customer_growth_motion_id?: string | null;
  primary_solution_category_id?: string | null;
}): 'incomplete' | 'partial' | 'confirmed' {
  const core = [
    project.customer_business_segment_id,
    project.solution_engagement_motion_id,
    project.customer_growth_motion_id,
    project.primary_solution_category_id
  ];
  const determinedCount = core.filter((v) => v && !NYD_SET.has(v)).length;
  if (determinedCount === 0) return 'incomplete';
  if (determinedCount < 4) return 'partial';
  return 'confirmed';
}

function getClientVeConfigSets() {
  const veConfig = getVEConfigurationService();
  const segmentIds = new Set<string>(['not_yet_determined', 'not_yet_classified']);
  for (const sector of veConfig.listBusinessSectors()) {
    for (const seg of sector.segments || []) {
      segmentIds.add(seg.id);
    }
  }

  const motions = veConfig.listRevenueMotions();
  const semIds = new Set<string>(['not_yet_determined', 'not_yet_classified']);
  for (const item of motions.solution_engagement_motions || []) semIds.add(item.id);
  const cgmIds = new Set<string>(['not_yet_determined', 'not_yet_classified']);
  for (const item of motions.customer_growth_motions || []) cgmIds.add(item.id);

  const categoryIds = new Set<string>(['not_yet_determined', 'not_yet_classified']);
  for (const dom of veConfig.listSolutionDomains()) {
    for (const cat of dom.categories || []) {
      categoryIds.add(cat.id);
    }
  }

  return { veConfig, segmentIds, semIds, cgmIds, categoryIds };
}

function buildDefaultContextSnapshotPayload(projectRow: Record<string, any>) {
  const veConfig = getVEConfigurationService();
  const classificationInput = {
    customer_business_segment_id: String(projectRow.customer_business_segment_id || 'not_yet_determined'),
    secondary_segment_ids: Array.isArray(projectRow.secondary_segment_ids)
      ? projectRow.secondary_segment_ids
      : [],
    solution_engagement_motion_id: String(
      projectRow.solution_engagement_motion_id || 'not_yet_determined'
    ),
    customer_growth_motion_id: String(projectRow.customer_growth_motion_id || 'not_yet_determined'),
    solution_category_id: String(projectRow.primary_solution_category_id || 'not_yet_determined'),
    secondary_solution_category_ids: Array.isArray(projectRow.secondary_solution_category_ids)
      ? projectRow.secondary_solution_category_ids
      : []
  };

  const resolved = veConfig.resolveClassification(classificationInput);
  const manifest = veConfig.getManifest();
  const determinedCount = [
    classificationInput.customer_business_segment_id,
    classificationInput.solution_engagement_motion_id,
    classificationInput.customer_growth_motion_id,
    classificationInput.solution_category_id
  ].filter((v) => !NYD_SET.has(v)).length;

  const completenessStatus =
    determinedCount === 0 ? 'incomplete' : determinedCount < 4 ? 'partial' : 'complete';

  return {
    completeness_status: completenessStatus,
    context_profile: {
      project_id: projectRow.id,
      project_name: projectRow.project_name,
      customer_organization_name: projectRow.customer_organization_name,
      customer_organization_reference: projectRow.customer_organization_reference,
      project_description: projectRow.project_description,
      project_objective: projectRow.project_objective,
      customer_background: projectRow.customer_background,
      primary_opportunity_id: null,
      primary_opportunity_source: null,
      opportunity_context: projectRow.opportunity_context || {},
      classification: classificationInput,
      classification_status: projectRow.classification_status,
      classification_source: projectRow.classification_source,
      resolved_classification: {
        segment: resolved.customer_business_segment.segment?.name ?? null,
        sector: resolved.customer_business_segment.sector?.name ?? null,
        solution_engagement_motion: resolved.revenue_motion.solution_engagement_motion?.name ?? null,
        customer_growth_motion: resolved.revenue_motion.customer_growth_motion?.name ?? null,
        solution_category: resolved.solution_category.category?.name ?? null,
        solution_domain: resolved.solution_category.domain?.name ?? null,
        missing_classifications: resolved.missing_classifications,
        ready_for_discovery: resolved.ready_for_discovery
      },
      solution_profile_summary: null
    },
    classification_config_versions: {
      manifest_version: manifest.manifest_version,
      customer_business_segment:
        manifest.configurations.find((c) => c.canonical_key === 'customer_business_segment')?.version ??
        '1.0',
      revenue_motion:
        manifest.configurations.find((c) => c.canonical_key === 'revenue_motion')?.version ?? '1.0',
      solution_category:
        manifest.configurations.find((c) => c.canonical_key === 'solution_category')?.version ?? '1.0'
    },
    intelligence_config_versions: {
      segment_intelligence:
        manifest.configurations.find((c) => c.canonical_key === 'segment_intelligence')?.version ??
        '1.0',
      revenue_motion_intelligence:
        manifest.configurations.find((c) => c.canonical_key === 'revenue_motion_intelligence')
          ?.version ?? '1.0',
      solution_category_intelligence:
        manifest.configurations.find((c) => c.canonical_key === 'solution_category_intelligence')
          ?.version ?? '1.0',
      cross_dimensional_intelligence:
        manifest.configurations.find((c) => c.canonical_key === 'cross_dimensional_intelligence')
          ?.version ?? '1.0'
    }
  };
}

export function isUnsupportedVeArchiveActionError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    msg.includes('unsupported value engineering action') ||
    msg.includes('unsupported action')
  );
}

export interface VEArchiveClientFallbackOptions {
  expectedUserId?: string | null;
  organizationId?: string | null;
  membershipId?: string | null;
  organizationalUnitId?: string | null;
  supabaseClient?: any;
  quotaChecker?: typeof checkRevosQuantityQuotaBackend;
}

async function resolveFallbackUserAndOrg(
  client: any,
  options?: VEArchiveClientFallbackOptions,
  requireOrg = false
): Promise<{
  userId: string;
  orgId: string | null;
  membershipId: string | null;
  organizationalUnitId: string | null;
}> {
  let userId = await resolveAuthenticatedRevOSUserId(options?.expectedUserId);
  if (!userId && client?.auth?.getUser) {
    try {
      const { data } = await client.auth.getUser();
      const candidate = data?.user?.id || null;
      if (candidate && (!options?.expectedUserId || candidate === options.expectedUserId)) {
        userId = candidate;
      }
    } catch {
      // Ignore auth fallback error
    }
  }

  if (!userId) {
    throw new VEClientError(
      'VE_AUTHENTICATION_REQUIRED',
      'Authentication required: sign in to access Value Engineering.'
    );
  }

  let orgId = options?.organizationId ?? getActiveRevOSOrganizationId() ?? null;
  let membershipId = options?.membershipId ?? null;
  let organizationalUnitId = options?.organizationalUnitId ?? null;

  if (!orgId) {
    const { data: revosProfile } = await client
      .from('revos_profiles')
      .select('org_id')
      .eq('id', userId)
      .maybeSingle();
    if (isUuid(revosProfile?.org_id)) {
      orgId = revosProfile.org_id;
    }
  }

  if (!orgId) {
    const { data: memRow } = await client
      .from('organization_memberships')
      .select('id, organization_id, organizational_unit_id')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (isUuid(memRow?.organization_id)) {
      orgId = memRow.organization_id;
      if (!membershipId && isUuid(memRow?.id)) membershipId = memRow.id;
      if (!organizationalUnitId && isUuid(memRow?.organizational_unit_id)) {
        organizationalUnitId = memRow.organizational_unit_id;
      }
    }
  } else if (!membershipId) {
    const { data: memRow } = await client
      .from('organization_memberships')
      .select('id, organizational_unit_id')
      .eq('organization_id', orgId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (isUuid(memRow?.id)) membershipId = memRow.id;
    if (!organizationalUnitId && isUuid(memRow?.organizational_unit_id)) {
      organizationalUnitId = memRow.organizational_unit_id;
    }
  }

  if (requireOrg && !isUuid(orgId)) {
    throw new VEClientError(
      'VE_ACCESS_DENIED',
      'Active workspace organization is required to import Value Engineering projects.'
    );
  }

  return {
    userId,
    orgId: isUuid(orgId) ? orgId : null,
    membershipId: isUuid(membershipId) ? membershipId : null,
    organizationalUnitId: isUuid(organizationalUnitId) ? organizationalUnitId : null
  };
}

async function purgeProjectCascadeViaClient(
  client: any,
  userId: string,
  orgId: string,
  projectId: string
): Promise<void> {
  const expectedPrefix = `${orgId}/${projectId}/`;
  let evidenceStoragePaths: string[] = [];
  try {
    const { data: evidenceRows } = await client
      .from('ve_evidence')
      .select('storage_path')
      .eq('ve_project_id', projectId);
    evidenceStoragePaths = (evidenceRows || [])
      .map((row: any) => (typeof row?.storage_path === 'string' ? row.storage_path : ''))
      .filter((p: string) => p.length > 0 && p.startsWith(expectedPrefix) && !p.includes('..'));
  } catch {
    // Best effort cleanup
  }

  await client
    .from('ve_projects')
    .update({
      current_context_version_id: null,
      updated_by: userId,
      updated_at: new Date().toISOString()
    })
    .eq('id', projectId)
    .eq('org_id', orgId);

  await client.from('ve_business_case_versions').delete().eq('ve_project_id', projectId);
  await client.from('ve_business_cases').delete().eq('ve_project_id', projectId);
  await client
    .from('ve_financial_models')
    .update({ latest_calculation_run_id: null })
    .eq('ve_project_id', projectId);
  await client.from('ve_projects').delete().eq('id', projectId).eq('org_id', orgId);

  if (evidenceStoragePaths.length > 0 && client?.storage?.from) {
    try {
      await client.storage.from('ve-evidence').remove(evidenceStoragePaths);
    } catch {
      // Ignore storage cleanup errors on rollback
    }
  }
}

export async function exportVeProjectsViaAuthenticatedClient(
  rawProjectIds: string[],
  options?: VEArchiveClientFallbackOptions
): Promise<Array<{ summary: Partial<VEArchiveProjectSummary>; data: Partial<VEArchiveProjectGraph> }>> {
  const client = options?.supabaseClient || supabase;
  const projectIds = cleanStringArray(rawProjectIds, 25);
  if (projectIds.length === 0) {
    throw new VEClientError(
      'VE_VALIDATION_ERROR',
      'Select at least one Value Engineering project to export.'
    );
  }

  const { orgId } = await resolveFallbackUserAndOrg(client, options, false);

  let inlineEvidenceBudgetRemaining = MAX_INLINE_EVIDENCE_BYTES_TOTAL;
  const entries: Array<{ summary: Partial<VEArchiveProjectSummary>; data: Partial<VEArchiveProjectGraph> }> = [];

  for (const projectId of projectIds) {
    if (!isUuid(projectId)) {
      throw new VEClientError('VE_VALIDATION_ERROR', 'Invalid ve_project_id UUID.');
    }

    const { data: project, error: projErr } = await client
      .from('ve_projects')
      .select('*')
      .eq('id', projectId)
      .maybeSingle();

    if (projErr) {
      throw new VEClientError('VE_INTERNAL_ERROR', `Failed to load VE project: ${projErr.message}`);
    }
    if (!project || (orgId && project.org_id && project.org_id !== orgId)) {
      throw new VEClientError(
        'VE_PROJECT_NOT_FOUND',
        'Value Engineering project was not found or access is denied.'
      );
    }
    if (isVeProjectTrashed(project)) {
      throw new VEClientError(
        'VE_VALIDATION_ERROR',
        `Cannot export trashed project "${project.project_name}". Restore it from Trash first.`
      );
    }

    const childQueries = await Promise.all([
      client.from('ve_project_context_snapshots').select('*').eq('ve_project_id', projectId).order('version_number', { ascending: true }),
      client.from('ve_solution_profiles').select('*').eq('ve_project_id', projectId).maybeSingle(),
      client.from('ve_solution_capabilities').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_workflow_steps').select('*').eq('ve_project_id', projectId).order('step_number', { ascending: true }),
      client.from('ve_workshops').select('*').eq('ve_project_id', projectId).order('workshop_type', { ascending: true }),
      client.from('ve_workshop_questions').select('*').eq('ve_project_id', projectId).order('display_order', { ascending: true }),
      client.from('ve_workshop_responses').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_workshop_reports').select('*').eq('ve_project_id', projectId).order('report_version', { ascending: true }),
      client.from('ve_evidence').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_evidence_links').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_dimension_assessments').select('*').eq('ve_project_id', projectId).order('dimension_id', { ascending: true }),
      client.from('ve_business_problems').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_root_causes').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_business_impacts').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_value_drivers').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_solution_mappings').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_value_driver_relationships').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_value_hypotheses').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_baselines_kpis').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_assumptions').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_financial_models').select('*').eq('ve_project_id', projectId).maybeSingle(),
      client.from('ve_benefit_streams').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_cost_streams').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_financial_scenarios').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_financial_calculation_runs').select('*').eq('ve_project_id', projectId).order('run_number', { ascending: true }),
      client.from('ve_financial_sensitivities').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_business_cases').select('*').eq('ve_project_id', projectId).order('current_version', { ascending: true }),
      client.from('ve_business_case_versions').select('*').eq('ve_project_id', projectId).order('version_number', { ascending: true }),
      client.from('ve_executive_communications').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_realization_plans').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true }),
      client.from('ve_realization_activities').select('*').eq('ve_project_id', projectId).order('start_date', { ascending: true }),
      client.from('ve_realization_measurements').select('*').eq('ve_project_id', projectId).order('measurement_date', { ascending: true }),
      client.from('ve_ai_reasoning_runs').select('*').eq('ve_project_id', projectId).order('started_at', { ascending: true }),
      client.from('ve_impact_flags').select('*').eq('ve_project_id', projectId).order('created_at', { ascending: true })
    ]);

    const firstChildError = childQueries.find((q) => q?.error)?.error;
    if (firstChildError) {
      throw new VEClientError(
        'VE_INTERNAL_ERROR',
        `Failed to export VE project components: ${firstChildError.message}`
      );
    }

    const [
      { data: snapshots },
      { data: solutionProfile },
      { data: capabilities },
      { data: workflowSteps },
      { data: workshops },
      { data: workshopQuestions },
      { data: workshopResponses },
      { data: workshopReports },
      { data: evidenceRows },
      { data: evidenceLinks },
      { data: dimensionAssessments },
      { data: businessProblems },
      { data: rootCauses },
      { data: businessImpacts },
      { data: valueDrivers },
      { data: solutionMappings },
      { data: valueDriverRelationships },
      { data: valueHypotheses },
      { data: baselinesKPIs },
      { data: assumptions },
      { data: financialModel },
      { data: benefitStreams },
      { data: costStreams },
      { data: financialScenarios },
      { data: calculationRuns },
      { data: financialSensitivities },
      { data: businessCases },
      { data: businessCaseVersions },
      { data: executiveCommunications },
      { data: realizationPlans },
      { data: realizationActivities },
      { data: realizationMeasurements },
      { data: aiReasoningRuns },
      { data: impactFlags }
    ] = childQueries;

    const serializedEvidence: Array<Record<string, any>> = [];
    for (const ev of evidenceRows || []) {
      const cleanEv = scrubRecordObject(ev);
      const rawStoragePath = typeof ev?.storage_path === 'string' ? ev.storage_path : '';
      if (
        rawStoragePath &&
        ev?.mime_type &&
        VE_EVIDENCE_ALLOWED_MIME_TYPES.has(String(ev.mime_type)) &&
        client?.storage?.from &&
        inlineEvidenceBudgetRemaining > 0
      ) {
        try {
          assertSafeEvidenceStoragePath(rawStoragePath, project.org_id, project.id);
          const { data: blobData, error: dlErr } = await client.storage
            .from('ve-evidence')
            .download(rawStoragePath);
          if (!dlErr && blobData) {
            const buf = new Uint8Array(await blobData.arrayBuffer());
            if (
              buf.byteLength > 0 &&
              buf.byteLength <= MAX_INLINE_EVIDENCE_BYTES_PER_FILE &&
              buf.byteLength <= inlineEvidenceBudgetRemaining
            ) {
              cleanEv.file_base64 = uint8ToBase64(buf);
              cleanEv.file_size_bytes = buf.byteLength;
              inlineEvidenceBudgetRemaining -= buf.byteLength;
            }
          }
        } catch {
          // Non-fatal: metadata still exports cleanly if file cannot be read
        }
      }
      serializedEvidence.push(cleanEv);
    }

    const cleanProject = scrubRecordObject(project);
    cleanProject.opportunity_context = scrubOpportunityContext(project.opportunity_context);

    const calcList = calculationRuns || [];
    const stepList = workflowSteps || [];
    const bcList = businessCases || [];

    const data: VEArchiveProjectGraph = scrubVeProjectGraph({
      project: cleanProject,
      context_snapshots: snapshots || [],
      solution_profile: solutionProfile || null,
      solution_capabilities: capabilities || [],
      workflow_steps: stepList,
      workshops: workshops || [],
      workshop_questions: workshopQuestions || [],
      workshop_responses: workshopResponses || [],
      workshop_reports: workshopReports || [],
      evidence: serializedEvidence,
      evidence_links: evidenceLinks || [],
      dimension_assessments: dimensionAssessments || [],
      business_problems: businessProblems || [],
      root_causes: rootCauses || [],
      business_impacts: businessImpacts || [],
      value_drivers: valueDrivers || [],
      solution_mappings: solutionMappings || [],
      value_driver_relationships: valueDriverRelationships || [],
      value_hypotheses: valueHypotheses || [],
      baselines_kpis: baselinesKPIs || [],
      assumptions: assumptions || [],
      financial_model: financialModel || null,
      benefit_streams: benefitStreams || [],
      cost_streams: costStreams || [],
      financial_scenarios: financialScenarios || [],
      financial_calculation_runs: calcList,
      financial_sensitivities: financialSensitivities || [],
      business_cases: bcList,
      business_case_versions: businessCaseVersions || [],
      executive_communications: executiveCommunications || [],
      realization_plans: realizationPlans || [],
      realization_activities: realizationActivities || [],
      realization_measurements: realizationMeasurements || [],
      ai_reasoning_runs: aiReasoningRuns || [],
      impact_flags: impactFlags || []
    });
    // Preserve inline base64 attachments that scrubRowList already keeps since file_base64 is not in drop keys
    data.evidence = serializedEvidence;

    entries.push({
      summary: deriveSummaryFromGraph(data),
      data
    });
  }

  return entries;
}

export async function importVeProjectsViaAuthenticatedClient(
  params: {
    entries: Array<{ entry: VEArchiveEntry; titleOverride?: string }>;
  } & VEArchiveClientFallbackOptions
): Promise<{
  importedCount: number;
  importedBusinessCasesCount: number;
  projects: VEProjectRecord[];
}> {
  const client = params.supabaseClient || supabase;
  const entries = Array.isArray(params.entries) ? params.entries : [];
  if (entries.length === 0) {
    throw new VEClientError(
      'VE_VALIDATION_ERROR',
      'Select at least one Value Engineering project from the archive to import.'
    );
  }
  if (entries.length > 25) {
    throw new VEClientError(
      'VE_VALIDATION_ERROR',
      'Cannot import more than 25 Value Engineering projects per batch.'
    );
  }

  const { userId, orgId, membershipId, organizationalUnitId } = await resolveFallbackUserAndOrg(
    client,
    params,
    true
  );
  const targetOrgId = orgId!;

  if (typeof client.rpc === 'function') {
    try {
      const { data: canInsert, error: canInsertErr } = await client.rpc('uoam_can_insert_in_org', {
        p_organization_id: targetOrgId,
        p_user_id: userId
      });
      if (!canInsertErr && canInsert === false) {
        throw new VEClientError(
          'VE_ACCESS_DENIED',
          'Forbidden: your organization role does not hold create permission in this workspace.'
        );
      }
    } catch (rpcErr) {
      if (rpcErr instanceof VEClientError) throw rpcErr;
    }
  }

  const totalBusinessCasesToImport = countBusinessCasesRequiredForImport(
    entries.map((item) => item.entry)
  );

  if (totalBusinessCasesToImport > 0) {
    const quotaChecker = params.quotaChecker || checkRevosQuantityQuotaBackend;
    let quotaRes: any;
    try {
      quotaRes = await quotaChecker('ve_business_case_quantity', targetOrgId, totalBusinessCasesToImport);
    } catch (quotaErr: any) {
      if (
        quotaErr?.http_status === 429 ||
        String(quotaErr?.code || '').includes('QUOTA') ||
        String(quotaErr?.message || '').toLowerCase().includes('quota')
      ) {
        throw new VEClientError(
          'VE_QUOTA_EXCEEDED',
          quotaErr?.message ||
            `Importing requires ${totalBusinessCasesToImport} Business Case slot(s) under ENT-005.`,
          {
            used: quotaErr?.used ?? 0,
            limit: quotaErr?.limit ?? null,
            remaining: quotaErr?.remaining ?? 0
          }
        );
      }
      throw new VEClientError(
        'VE_INTERNAL_ERROR',
        `Business case quota check failed: ${quotaErr?.message || 'unknown error'}`
      );
    }

    if (quotaRes && quotaRes.allowed === false) {
      throw new VEClientError(
        'VE_QUOTA_EXCEEDED',
        quotaRes.message ||
          `Importing requires ${totalBusinessCasesToImport} Business Case slot(s) under ENT-005, but only ${quotaRes.remaining ?? 0} remain.`,
        {
          used: quotaRes.used ?? 0,
          limit: quotaRes.limit ?? null,
          remaining: quotaRes.remaining ?? 0,
          needed: totalBusinessCasesToImport
        }
      );
    }
  }

  const { data: existingProjRows } = await client
    .from('ve_projects')
    .select('*')
    .eq('org_id', targetOrgId);

  const usedTitles = (existingProjRows || [])
    .filter((r: any) => !isVeProjectTrashed(r))
    .map((r: any) => cleanString(r?.project_name))
    .filter(Boolean);

  const { veConfig, segmentIds, semIds, cgmIds, categoryIds } = getClientVeConfigSets();
  const createdProjectIdsForRollback: string[] = [];
  const uploadedStorageKeysForRollback: string[] = [];
  const importedProjects: VEProjectRecord[] = [];
  const nowIso = new Date().toISOString();

  const rollbackImported = async () => {
    for (const pid of createdProjectIdsForRollback) {
      try {
        await purgeProjectCascadeViaClient(client, userId, targetOrgId, pid);
      } catch {
        // Best-effort rollback
      }
    }
    if (uploadedStorageKeysForRollback.length > 0 && client?.storage?.from) {
      try {
        await client.storage.from('ve-evidence').remove(uploadedStorageKeysForRollback);
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  try {
    for (const item of entries) {
      const graph = (item?.entry?.data || {}) as Partial<VEArchiveProjectGraph>;
      const srcProject = scrubRowWithExtraDrop(graph.project);
      if (!srcProject || Object.keys(srcProject).length === 0) {
        throw new VEClientError('VE_VALIDATION_ERROR', 'Invalid archive entry: missing project metadata.');
      }

      const desiredTitle = cleanString(
        item.titleOverride !== undefined ? item.titleOverride : item.entry?.summary?.projectName || srcProject.project_name
      );
      const resolvedName = resolveImportedVeProjectName(desiredTitle || 'Imported VE Project', usedTitles);
      usedTitles.push(resolvedName);
      const customerOrgName = cleanString(srcProject.customer_organization_name, 'Enterprise Customer');

      const segId = segmentIds.has(cleanString(srcProject.customer_business_segment_id))
        ? cleanString(srcProject.customer_business_segment_id)
        : 'not_yet_determined';
      const secSegs = cleanStringArray(srcProject.secondary_segment_ids, 10).filter((id) =>
        segmentIds.has(id)
      );
      const semId = semIds.has(cleanString(srcProject.solution_engagement_motion_id))
        ? cleanString(srcProject.solution_engagement_motion_id)
        : 'not_yet_determined';
      const cgmId = cgmIds.has(cleanString(srcProject.customer_growth_motion_id))
        ? cleanString(srcProject.customer_growth_motion_id)
        : 'not_yet_determined';
      const solCatId = categoryIds.has(cleanString(srcProject.primary_solution_category_id))
        ? cleanString(srcProject.primary_solution_category_id)
        : 'not_yet_determined';
      const secSolCats = cleanStringArray(srcProject.secondary_solution_category_ids, 10).filter((id) =>
        categoryIds.has(id)
      );

      const newProjectId = generateFreshUuid();
      const mapCollection = (arr: any): { rows: any[]; idMap: Map<string, string> } => {
        const list = Array.isArray(arr) ? arr : [];
        const idMap = new Map<string, string>();
        for (const row of list) {
          const oldId = cleanString(row?.id);
          if (oldId && !idMap.has(oldId)) {
            idMap.set(oldId, generateFreshUuid());
          }
        }
        return { rows: list, idMap };
      };

      const snapshotsCol = mapCollection(graph.context_snapshots);
      const workshopsCol = mapCollection(graph.workshops);
      const questionsCol = mapCollection(graph.workshop_questions);
      const responsesCol = mapCollection(graph.workshop_responses);
      const reportsCol = mapCollection(graph.workshop_reports);
      const evidenceCol = mapCollection(graph.evidence);
      const capsCol = mapCollection(graph.solution_capabilities);
      const problemsCol = mapCollection(graph.business_problems);
      const causesCol = mapCollection(graph.root_causes);
      const impactsCol = mapCollection(graph.business_impacts);
      const driversCol = mapCollection(graph.value_drivers);
      const mappingsCol = mapCollection(graph.solution_mappings);
      const hypothesesCol = mapCollection(graph.value_hypotheses);
      const kpisCol = mapCollection(graph.baselines_kpis);
      const assumptionsCol = mapCollection(graph.assumptions);
      const benefitStreamsCol = mapCollection(graph.benefit_streams);
      const costStreamsCol = mapCollection(graph.cost_streams);
      const calcRunsCol = mapCollection(graph.financial_calculation_runs);
      const casesCol = mapCollection(graph.business_cases);
      const communicationsCol = mapCollection(graph.executive_communications);
      const plansCol = mapCollection(graph.realization_plans);
      const activitiesCol = mapCollection(graph.realization_activities);
      const measurementsCol = mapCollection(graph.realization_measurements);
      const aiRunsCol = mapCollection(graph.ai_reasoning_runs);
      const solProfileId = graph.solution_profile ? generateFreshUuid() : null;
      const oldSolProfileId = cleanString(graph.solution_profile?.id);
      const finModelId = graph.financial_model ? generateFreshUuid() : null;

      const allObjectIdMap = new Map<string, string>([[cleanString(srcProject.id), newProjectId]]);
      if (oldSolProfileId && solProfileId) allObjectIdMap.set(oldSolProfileId, solProfileId);
      for (const m of [
        snapshotsCol.idMap,
        workshopsCol.idMap,
        questionsCol.idMap,
        responsesCol.idMap,
        reportsCol.idMap,
        evidenceCol.idMap,
        capsCol.idMap,
        problemsCol.idMap,
        causesCol.idMap,
        impactsCol.idMap,
        driversCol.idMap,
        mappingsCol.idMap,
        hypothesesCol.idMap,
        kpisCol.idMap,
        assumptionsCol.idMap,
        benefitStreamsCol.idMap,
        costStreamsCol.idMap,
        calcRunsCol.idMap,
        casesCol.idMap,
        communicationsCol.idMap,
        plansCol.idMap,
        activitiesCol.idMap,
        measurementsCol.idMap,
        aiRunsCol.idMap
      ]) {
        for (const [k, v] of m.entries()) {
          allObjectIdMap.set(k, v);
        }
      }

      const oppContext = scrubOpportunityContext(srcProject.opportunity_context);
      const archivedAt =
        srcProject.workflow_status === 'archived' && srcProject.archived_at ? srcProject.archived_at : null;

      const projectInsertPayload: Record<string, any> = {
        id: newProjectId,
        org_id: targetOrgId,
        ...(membershipId ? { owner_membership_id: membershipId } : {}),
        ...(organizationalUnitId ? { organizational_unit_id: organizationalUnitId } : {}),
        created_by: userId,
        updated_by: userId,
        project_name: resolvedName,
        customer_organization_name: customerOrgName,
        customer_organization_reference: cleanString(srcProject.customer_organization_reference) || null,
        project_description: cleanString(srcProject.project_description),
        project_objective: cleanString(srcProject.project_objective),
        customer_background: cleanString(srcProject.customer_background),
        primary_opportunity_id: null,
        primary_opportunity_source: null,
        opportunity_context: oppContext,
        customer_business_segment_id: segId,
        secondary_segment_ids: secSegs,
        solution_engagement_motion_id: semId,
        customer_growth_motion_id: cgmId,
        primary_solution_category_id: solCatId,
        secondary_solution_category_ids: secSolCats,
        classification_status: ['incomplete', 'partial', 'ai_suggested', 'confirmed'].includes(
          String(srcProject.classification_status)
        )
          ? srcProject.classification_status
          : computeClientClassificationStatus({
              customer_business_segment_id: segId,
              solution_engagement_motion_id: semId,
              customer_growth_motion_id: cgmId,
              primary_solution_category_id: solCatId
            }),
        classification_source: ['manual', 'opportunity_prefill', 'ai_suggested', 'hybrid'].includes(
          String(srcProject.classification_source)
        )
          ? srcProject.classification_source
          : 'manual',
        configuration_version: cleanString(
          srcProject.configuration_version,
          veConfig.getManifest().manifest_version
        ),
        current_phase: ['PHASE_1', 'PHASE_2', 'PHASE_3', 'PHASE_4'].includes(
          String(srcProject.current_phase)
        )
          ? srcProject.current_phase
          : 'PHASE_1',
        workflow_status: ['draft', 'in_progress', 'ready_for_review', 'completed', 'archived'].includes(
          String(srcProject.workflow_status)
        )
          ? srcProject.workflow_status
          : 'in_progress',
        project_health: ['on_track', 'attention_required', 'blocked', 'completed'].includes(
          String(srcProject.project_health)
        )
          ? srcProject.project_health
          : 'on_track',
        current_context_version_id: null,
        archived_at: archivedAt,
        archived_by: archivedAt ? userId : null,
        updated_at: nowIso
      };

      // 1. Root project row
      const { data: insertedProj, error: projErr } = await client
        .from('ve_projects')
        .insert(projectInsertPayload)
        .select('*')
        .single();
      if (projErr || !insertedProj) {
        throw new Error(projErr?.message || 'Failed to insert imported project.');
      }
      createdProjectIdsForRollback.push(newProjectId);

      // 2. Context snapshots
      let targetCurrentSnapId: string | null = null;
      if (snapshotsCol.rows.length > 0) {
        const snapRows = snapshotsCol.rows.map((s: any, idx: number) => {
          const cleanSnap = scrubRowWithExtraDrop(s, ['id', 've_project_id']);
          const newSnapId = snapshotsCol.idMap.get(cleanString(s?.id)) || generateFreshUuid();
          const ctxProfile =
            cleanSnap.context_profile && typeof cleanSnap.context_profile === 'object'
              ? {
                  ...cleanSnap.context_profile,
                  project_id: newProjectId,
                  project_name: resolvedName,
                  primary_opportunity_id: null,
                  primary_opportunity_source: null,
                  ...(cleanSnap.context_profile.solution_profile_summary &&
                  typeof cleanSnap.context_profile.solution_profile_summary === 'object' &&
                  solProfileId
                    ? {
                        solution_profile_summary: {
                          ...cleanSnap.context_profile.solution_profile_summary,
                          id: solProfileId
                        }
                      }
                    : {})
                }
              : {};
          if (cleanString(s?.id) && cleanString(s?.id) === cleanString(srcProject.current_context_version_id)) {
            targetCurrentSnapId = newSnapId;
          }
          if (idx === snapshotsCol.rows.length - 1 && !targetCurrentSnapId) {
            targetCurrentSnapId = newSnapId;
          }
          return {
            ...cleanSnap,
            id: newSnapId,
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            version_number: Number(cleanSnap.version_number) || idx + 1,
            context_profile: ctxProfile,
            created_by: userId
          };
        });
        const { error } = await client.from('ve_project_context_snapshots').insert(snapRows);
        if (error) throw error;
      } else {
        const snapPayload = buildDefaultContextSnapshotPayload(insertedProj);
        const defaultSnapId = generateFreshUuid();
        const { error } = await client.from('ve_project_context_snapshots').insert({
          id: defaultSnapId,
          org_id: targetOrgId,
          ve_project_id: newProjectId,
          version_number: 1,
          context_profile: snapPayload.context_profile,
          classification_config_versions: snapPayload.classification_config_versions,
          intelligence_config_versions: snapPayload.intelligence_config_versions,
          completeness_status: snapPayload.completeness_status,
          changed_fields: ['imported_archive'],
          change_summary: 'Imported Value Engineering project context snapshot.',
          created_by: userId
        });
        if (error) throw error;
        targetCurrentSnapId = defaultSnapId;
      }

      if (targetCurrentSnapId) {
        const { error: snapLinkErr } = await client
          .from('ve_projects')
          .update({ current_context_version_id: targetCurrentSnapId })
          .eq('id', newProjectId);
        if (snapLinkErr) throw snapLinkErr;
        insertedProj.current_context_version_id = targetCurrentSnapId;
      }

      // 3. Solution profile
      if (graph.solution_profile && solProfileId) {
        const sp = scrubRowWithExtraDrop(graph.solution_profile, ['id', 've_project_id']);
        const { error } = await client.from('ve_solution_profiles').insert({
          ...sp,
          id: solProfileId,
          org_id: targetOrgId,
          ve_project_id: newProjectId,
          solution_name: cleanString(sp.solution_name, `${resolvedName} Solution`),
          created_by: userId,
          updated_by: userId,
          updated_at: nowIso
        });
        if (error) throw error;
      }

      // 4. Workshops
      const insertedWorkshopTypes = new Set<string>();
      const workshopInsertRows: Array<Record<string, any>> = workshopsCol.rows.map((w: any) => {
        const cleanW = scrubRowWithExtraDrop(w, ['id', 've_project_id']);
        const wType = cleanString(cleanW.workshop_type);
        if (wType) insertedWorkshopTypes.add(wType);
        return {
          ...cleanW,
          id: workshopsCol.idMap.get(cleanString(w?.id)) || generateFreshUuid(),
          org_id: targetOrgId,
          ve_project_id: newProjectId,
          created_by: userId,
          updated_by: userId,
          updated_at: nowIso
        };
      });
      for (const cw of CANONICAL_WORKSHOPS) {
        if (!insertedWorkshopTypes.has(cw.workshop_type)) {
          workshopInsertRows.push({
            id: generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            workshop_type: cw.workshop_type,
            workshop_name: cw.workshop_name,
            description: cw.description,
            status: 'not_started',
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          });
        }
      }
      if (workshopInsertRows.length > 0) {
        const { error } = await client.from('ve_workshops').insert(workshopInsertRows);
        if (error) throw error;
      }

      // 5. AI reasoning runs
      if (aiRunsCol.rows.length > 0) {
        const runRows = aiRunsCol.rows.map((r: any) => {
          const cleanR = scrubRowWithExtraDrop(r, ['id', 've_project_id']);
          const snapshotClone =
            cleanR.input_snapshot && typeof cleanR.input_snapshot === 'object'
              ? deepCloneJsonSafe(cleanR.input_snapshot)
              : {};
          if (snapshotClone?.task_payload?.workshop_id) {
            const oldWsId = cleanString(snapshotClone.task_payload.workshop_id);
            snapshotClone.task_payload.workshop_id = workshopsCol.idMap.get(oldWsId) || oldWsId;
          }
          if (snapshotClone?.project_id) {
            snapshotClone.project_id = newProjectId;
          }
          return {
            ...cleanR,
            id: aiRunsCol.idMap.get(cleanString(r?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            context_version_id: r?.context_version_id
              ? snapshotsCol.idMap.get(cleanString(r.context_version_id)) || null
              : null,
            evidence_reference_ids: remapIdList(cleanR.evidence_reference_ids, evidenceCol.idMap),
            input_snapshot: snapshotClone,
            initiated_by: userId,
            reviewed_by: cleanR.reviewed_at ? userId : null,
            created_by: userId
          };
        });
        const { error } = await client.from('ve_ai_reasoning_runs').insert(runRows);
        if (error) throw error;
      }

      // 6. Evidence records + inline attachments
      if (evidenceCol.rows.length > 0) {
        const evRows: Array<Record<string, any>> = [];
        for (const ev of evidenceCol.rows) {
          const newEvId = evidenceCol.idMap.get(cleanString(ev?.id)) || generateFreshUuid();
          const inlineB64 = typeof ev?.file_base64 === 'string' ? ev.file_base64 : '';
          const cleanEv = scrubRowWithExtraDrop(ev, ['id', 've_project_id', 'file_base64']);
          let newStoragePath: string | null = null;
          let restoredSize = cleanEv.file_size_bytes ?? null;

          if (
            inlineB64 &&
            cleanEv.mime_type &&
            VE_EVIDENCE_ALLOWED_MIME_TYPES.has(String(cleanEv.mime_type)) &&
            client?.storage?.from
          ) {
            try {
              const decoded = base64ToUint8(inlineB64);
              if (decoded.byteLength > 0 && decoded.byteLength <= MAX_INLINE_EVIDENCE_BYTES_PER_FILE) {
                const safeFileName = sanitizeStorageFilename(
                  cleanString(cleanEv.original_file_name, 'evidence-file')
                );
                const targetPath = `${targetOrgId}/${newProjectId}/${newEvId}/${safeFileName}`;
                assertSafeEvidenceStoragePath(targetPath, targetOrgId, newProjectId);
                const { error: upErr } = await client.storage
                  .from('ve-evidence')
                  .upload(targetPath, decoded, {
                    contentType: String(cleanEv.mime_type),
                    upsert: true
                  });
                if (!upErr) {
                  newStoragePath = targetPath;
                  restoredSize = decoded.byteLength;
                  uploadedStorageKeysForRollback.push(targetPath);
                }
              }
            } catch {
              newStoragePath = null;
            }
          }

          evRows.push({
            ...cleanEv,
            id: newEvId,
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            storage_path: newStoragePath,
            file_size_bytes: newStoragePath ? restoredSize : cleanEv.file_size_bytes ?? null,
            workshop_id: ev?.workshop_id
              ? workshopsCol.idMap.get(cleanString(ev.workshop_id)) || null
              : null,
            entered_by: userId,
            validated_by: cleanEv.validated_at ? userId : null,
            created_by: userId,
            updated_at: nowIso
          });
        }
        const { error } = await client.from('ve_evidence').insert(evRows);
        if (error) throw error;
      }

      // 7. Solution capabilities
      if (capsCol.rows.length > 0 && solProfileId) {
        const capRows = capsCol.rows.map((c: any) => {
          const cleanC = scrubRowWithExtraDrop(c, ['id', 've_project_id']);
          return {
            ...cleanC,
            id: capsCol.idMap.get(cleanString(c?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            solution_profile_id: solProfileId,
            evidence_record_id: c?.evidence_record_id
              ? evidenceCol.idMap.get(cleanString(c.evidence_record_id)) || null
              : null,
            reasoning_run_id: c?.reasoning_run_id
              ? aiRunsCol.idMap.get(cleanString(c.reasoning_run_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error } = await client.from('ve_solution_capabilities').insert(capRows);
        if (error) throw error;
      }

      // 8. Workflow steps
      const rawSteps = Array.isArray(graph.workflow_steps) ? graph.workflow_steps : [];
      const existingStepIds = new Set<string>();
      const stepInsertRows: Array<Record<string, any>> = rawSteps.map((s: any) => {
        const cleanS = scrubRowWithExtraDrop(s, ['id', 've_project_id']);
        existingStepIds.add(cleanString(cleanS.workflow_step_id));
        return {
          ...cleanS,
          id: generateFreshUuid(),
          org_id: targetOrgId,
          ve_project_id: newProjectId,
          updated_by: userId,
          updated_at: nowIso
        };
      });
      for (const cs of CANONICAL_WORKFLOW_STEPS) {
        if (!existingStepIds.has(cs.workflow_step_id)) {
          stepInsertRows.push({
            id: generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            step_number: cs.step_number,
            workflow_step_id: cs.workflow_step_id,
            workflow_phase_id: cs.workflow_phase_id,
            step_name: cs.step_name,
            workflow_status: 'not_started',
            updated_by: userId,
            updated_at: nowIso
          });
        }
      }
      if (stepInsertRows.length > 0) {
        const { error } = await client.from('ve_workflow_steps').insert(stepInsertRows);
        if (error) throw error;
      }

      // 9. Workshop questions, responses & reports
      if (questionsCol.rows.length > 0) {
        const qRows = questionsCol.rows
          .map((q: any) => {
            const wsId = workshopsCol.idMap.get(cleanString(q?.workshop_id));
            if (!wsId) return null;
            const cleanQ = scrubRowWithExtraDrop(q, ['id', 've_project_id']);
            return {
              ...cleanQ,
              id: questionsCol.idMap.get(cleanString(q?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              workshop_id: wsId,
              generated_by_reasoning_run_id: q?.generated_by_reasoning_run_id
                ? aiRunsCol.idMap.get(cleanString(q.generated_by_reasoning_run_id)) || null
                : null,
              created_by: userId
            };
          })
          .filter(Boolean);
        if (qRows.length > 0) {
          const { error } = await client.from('ve_workshop_questions').insert(qRows);
          if (error) throw error;
        }
      }

      if (responsesCol.rows.length > 0) {
        const respRows = responsesCol.rows
          .map((resp: any) => {
            const wsId = workshopsCol.idMap.get(cleanString(resp?.workshop_id));
            const qId = questionsCol.idMap.get(cleanString(resp?.question_id));
            if (!wsId || !qId) return null;
            const cleanResp = scrubRowWithExtraDrop(resp, ['id', 've_project_id']);
            return {
              ...cleanResp,
              id: responsesCol.idMap.get(cleanString(resp?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              workshop_id: wsId,
              question_id: qId,
              entered_by: userId,
              updated_at: nowIso
            };
          })
          .filter(Boolean);
        if (respRows.length > 0) {
          const { error } = await client.from('ve_workshop_responses').insert(respRows);
          if (error) throw error;
        }
      }

      if (reportsCol.rows.length > 0) {
        const repRows = reportsCol.rows
          .map((rep: any) => {
            const wsId = workshopsCol.idMap.get(cleanString(rep?.workshop_id));
            if (!wsId) return null;
            const cleanRep = scrubRowWithExtraDrop(rep, ['id', 've_project_id']);
            return {
              ...cleanRep,
              id: reportsCol.idMap.get(cleanString(rep?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              workshop_id: wsId,
              reasoning_run_id: rep?.reasoning_run_id
                ? aiRunsCol.idMap.get(cleanString(rep.reasoning_run_id)) || null
                : null,
              reviewed_by: cleanRep.reviewed_at ? userId : null,
              created_by: userId
            };
          })
          .filter(Boolean);
        if (repRows.length > 0) {
          const { error } = await client.from('ve_workshop_reports').insert(repRows);
          if (error) throw error;
        }
      }

      // 10. Dimension assessments
      const rawDims = Array.isArray(graph.dimension_assessments) ? graph.dimension_assessments : [];
      if (rawDims.length > 0) {
        const dimRows = rawDims.map((d: any) => {
          const cleanD = scrubRowWithExtraDrop(d, ['id', 've_project_id']);
          return {
            ...cleanD,
            id: generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            reasoning_run_id: d?.reasoning_run_id
              ? aiRunsCol.idMap.get(cleanString(d.reasoning_run_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error } = await client.from('ve_dimension_assessments').insert(dimRows);
        if (error) throw error;
      }

      // 11. Business problems
      if (problemsCol.rows.length > 0) {
        const probRows = problemsCol.rows.map((p: any) => {
          const cleanP = scrubRowWithExtraDrop(p, ['id', 've_project_id']);
          return {
            ...cleanP,
            id: problemsCol.idMap.get(cleanString(p?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            source_workshop_id: p?.source_workshop_id
              ? workshopsCol.idMap.get(cleanString(p.source_workshop_id)) || null
              : null,
            reasoning_run_id: p?.reasoning_run_id
              ? aiRunsCol.idMap.get(cleanString(p.reasoning_run_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error } = await client.from('ve_business_problems').insert(probRows);
        if (error) throw error;
      }

      // 12. Root causes
      if (causesCol.rows.length > 0) {
        const rcRows = causesCol.rows
          .map((rc: any) => {
            const bpId = problemsCol.idMap.get(cleanString(rc?.business_problem_id));
            if (!bpId) return null;
            const cleanRc = scrubRowWithExtraDrop(rc, ['id', 've_project_id']);
            return {
              ...cleanRc,
              id: causesCol.idMap.get(cleanString(rc?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              business_problem_id: bpId,
              reasoning_run_id: rc?.reasoning_run_id
                ? aiRunsCol.idMap.get(cleanString(rc.reasoning_run_id)) || null
                : null,
              created_by: userId,
              updated_by: userId,
              updated_at: nowIso
            };
          })
          .filter(Boolean);
        if (rcRows.length > 0) {
          const { error } = await client.from('ve_root_causes').insert(rcRows);
          if (error) throw error;
        }
      }

      // 13. Business impacts
      if (impactsCol.rows.length > 0) {
        const impRows = impactsCol.rows
          .map((imp: any) => {
            const bpId = problemsCol.idMap.get(cleanString(imp?.business_problem_id));
            if (!bpId) return null;
            const cleanImp = scrubRowWithExtraDrop(imp, ['id', 've_project_id']);
            return {
              ...cleanImp,
              id: impactsCol.idMap.get(cleanString(imp?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              business_problem_id: bpId,
              root_cause_id: imp?.root_cause_id
                ? causesCol.idMap.get(cleanString(imp.root_cause_id)) || null
                : null,
              related_kpi_id: cleanImp.related_kpi_id
                ? kpisCol.idMap.get(cleanString(cleanImp.related_kpi_id)) || cleanImp.related_kpi_id
                : null,
              reasoning_run_id: imp?.reasoning_run_id
                ? aiRunsCol.idMap.get(cleanString(imp.reasoning_run_id)) || null
                : null,
              created_by: userId,
              updated_by: userId,
              updated_at: nowIso
            };
          })
          .filter(Boolean);
        if (impRows.length > 0) {
          const { error } = await client.from('ve_business_impacts').insert(impRows);
          if (error) throw error;
        }
      }

      // 14. Value drivers (self-FK updated after insert)
      if (driversCol.rows.length > 0) {
        const vdParentPairs: Array<{ id: string; parentId: string }> = [];
        const vdRows = driversCol.rows.map((vd: any) => {
          const newVdId = driversCol.idMap.get(cleanString(vd?.id)) || generateFreshUuid();
          const mappedParent = vd?.parent_value_driver_id
            ? driversCol.idMap.get(cleanString(vd.parent_value_driver_id)) || null
            : null;
          if (mappedParent && mappedParent !== newVdId) {
            vdParentPairs.push({ id: newVdId, parentId: mappedParent });
          }
          const cleanVd = scrubRowWithExtraDrop(vd, ['id', 've_project_id']);
          return {
            ...cleanVd,
            id: newVdId,
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            parent_value_driver_id: null,
            reasoning_run_id: vd?.reasoning_run_id
              ? aiRunsCol.idMap.get(cleanString(vd.reasoning_run_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error } = await client.from('ve_value_drivers').insert(vdRows);
        if (error) throw error;

        for (const pair of vdParentPairs) {
          const { error: pairErr } = await client
            .from('ve_value_drivers')
            .update({ parent_value_driver_id: pair.parentId })
            .eq('id', pair.id)
            .eq('ve_project_id', newProjectId);
          if (pairErr) throw pairErr;
        }
      }

      // 15. Solution mappings
      if (mappingsCol.rows.length > 0) {
        const mapRows = mappingsCol.rows
          .map((m: any) => {
            const capId = capsCol.idMap.get(cleanString(m?.solution_capability_id));
            if (!capId) return null;
            const cleanM = scrubRowWithExtraDrop(m, ['id', 've_project_id']);
            return {
              ...cleanM,
              id: mappingsCol.idMap.get(cleanString(m?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              business_problem_id: m?.business_problem_id
                ? problemsCol.idMap.get(cleanString(m.business_problem_id)) || null
                : null,
              root_cause_id: m?.root_cause_id
                ? causesCol.idMap.get(cleanString(m.root_cause_id)) || null
                : null,
              solution_capability_id: capId,
              value_driver_id: m?.value_driver_id
                ? driversCol.idMap.get(cleanString(m.value_driver_id)) || null
                : null,
              reasoning_run_id: m?.reasoning_run_id
                ? aiRunsCol.idMap.get(cleanString(m.reasoning_run_id)) || null
                : null,
              user_confirmed_by: cleanM.confirmed_at ? userId : null,
              created_by: userId,
              updated_by: userId,
              updated_at: nowIso
            };
          })
          .filter(Boolean);
        if (mapRows.length > 0) {
          const { error } = await client.from('ve_solution_mappings').insert(mapRows);
          if (error) throw error;
        }
      }

      // 16. Value hypotheses
      if (hypothesesCol.rows.length > 0) {
        const hypRows = hypothesesCol.rows.map((h: any) => {
          const cleanH = scrubRowWithExtraDrop(h, ['id', 've_project_id']);
          return {
            ...cleanH,
            id: hypothesesCol.idMap.get(cleanString(h?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            business_problem_id: h?.business_problem_id
              ? problemsCol.idMap.get(cleanString(h.business_problem_id)) || null
              : null,
            root_cause_id: h?.root_cause_id
              ? causesCol.idMap.get(cleanString(h.root_cause_id)) || null
              : null,
            solution_capability_id: h?.solution_capability_id
              ? capsCol.idMap.get(cleanString(h.solution_capability_id)) || null
              : null,
            value_driver_id: h?.value_driver_id
              ? driversCol.idMap.get(cleanString(h.value_driver_id)) || null
              : null,
            related_kpi_id: cleanH.related_kpi_id
              ? kpisCol.idMap.get(cleanString(cleanH.related_kpi_id)) || cleanH.related_kpi_id
              : null,
            reviewed_by: cleanH.reviewed_at ? userId : null,
            reasoning_run_id: h?.reasoning_run_id
              ? aiRunsCol.idMap.get(cleanString(h.reasoning_run_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error } = await client.from('ve_value_hypotheses').insert(hypRows);
        if (error) throw error;
      }

      // 17. Baselines KPIs & Assumptions
      if (kpisCol.rows.length > 0) {
        const kpiRows = kpisCol.rows.map((k: any) => {
          const cleanK = scrubRowWithExtraDrop(k, ['id', 've_project_id']);
          return {
            ...cleanK,
            id: kpisCol.idMap.get(cleanString(k?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            evidence_record_id: k?.evidence_record_id
              ? evidenceCol.idMap.get(cleanString(k.evidence_record_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error } = await client.from('ve_baselines_kpis').insert(kpiRows);
        if (error) throw error;
      }

      if (assumptionsCol.rows.length > 0) {
        const asRows = assumptionsCol.rows.map((a: any) => {
          const cleanA = scrubRowWithExtraDrop(a, ['id', 've_project_id']);
          return {
            ...cleanA,
            id: assumptionsCol.idMap.get(cleanString(a?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            evidence_record_id: a?.evidence_record_id
              ? evidenceCol.idMap.get(cleanString(a.evidence_record_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error } = await client.from('ve_assumptions').insert(asRows);
        if (error) throw error;
      }

      // 18. Financial model & streams & runs & sensitivities
      let targetLatestRunId: string | null = null;
      if (finModelId && graph.financial_model) {
        const fm = scrubRowWithExtraDrop(graph.financial_model, ['id', 've_project_id']);
        const oldLatestRunId = cleanString(fm.latest_calculation_run_id);
        if (oldLatestRunId && calcRunsCol.idMap.has(oldLatestRunId)) {
          targetLatestRunId = calcRunsCol.idMap.get(oldLatestRunId) || null;
        }
        const { error: fmErr } = await client.from('ve_financial_models').insert({
          ...fm,
          id: finModelId,
          org_id: targetOrgId,
          ve_project_id: newProjectId,
          model_name: cleanString(fm.model_name, `${resolvedName} Financial Model`),
          latest_calculation_run_id: null,
          created_by: userId,
          updated_by: userId,
          updated_at: nowIso
        });
        if (fmErr) throw fmErr;

        if (benefitStreamsCol.rows.length > 0) {
          const bsRows = benefitStreamsCol.rows.map((b: any) => {
            const cleanB = scrubRowWithExtraDrop(b, ['id', 've_project_id', 'financial_model_id']);
            return {
              ...cleanB,
              id: benefitStreamsCol.idMap.get(cleanString(b?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              financial_model_id: finModelId,
              value_driver_id: b?.value_driver_id
                ? driversCol.idMap.get(cleanString(b.value_driver_id)) || null
                : null,
              hypothesis_id: b?.hypothesis_id
                ? hypothesesCol.idMap.get(cleanString(b.hypothesis_id)) || null
                : null,
              dependency_ids: remapIdList(cleanB.dependency_ids, benefitStreamsCol.idMap),
              assumption_ids: remapIdList(cleanB.assumption_ids, assumptionsCol.idMap),
              evidence_ids: remapIdList(cleanB.evidence_ids, evidenceCol.idMap),
              created_by: userId,
              updated_by: userId,
              updated_at: nowIso
            };
          });
          const { error: bsErr } = await client.from('ve_benefit_streams').insert(bsRows);
          if (bsErr) throw bsErr;
        }

        if (costStreamsCol.rows.length > 0) {
          const csRows = costStreamsCol.rows.map((c: any) => {
            const cleanC = scrubRowWithExtraDrop(c, ['id', 've_project_id', 'financial_model_id']);
            return {
              ...cleanC,
              id: costStreamsCol.idMap.get(cleanString(c?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              financial_model_id: finModelId,
              assumption_ids: remapIdList(cleanC.assumption_ids, assumptionsCol.idMap),
              evidence_ids: remapIdList(cleanC.evidence_ids, evidenceCol.idMap),
              created_by: userId,
              updated_by: userId,
              updated_at: nowIso
            };
          });
          const { error: csErr } = await client.from('ve_cost_streams').insert(csRows);
          if (csErr) throw csErr;
        }

        const rawScenarios = Array.isArray(graph.financial_scenarios) ? graph.financial_scenarios : [];
        if (rawScenarios.length > 0) {
          const scRows = rawScenarios.map((sc: any) => {
            const cleanSc = scrubRowWithExtraDrop(sc, ['id', 've_project_id', 'financial_model_id']);
            return {
              ...cleanSc,
              id: generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              financial_model_id: finModelId,
              created_by: userId,
              updated_by: userId,
              updated_at: nowIso
            };
          });
          const { error: scErr } = await client.from('ve_financial_scenarios').insert(scRows);
          if (scErr) throw scErr;
        }

        if (calcRunsCol.rows.length > 0) {
          const runRows = calcRunsCol.rows.map((cr: any, idx: number) => {
            const newRunId = calcRunsCol.idMap.get(cleanString(cr?.id)) || generateFreshUuid();
            if (idx === calcRunsCol.rows.length - 1 && !targetLatestRunId) {
              targetLatestRunId = newRunId;
            }
            const cleanCr = scrubRowWithExtraDrop(cr, ['id', 've_project_id', 'financial_model_id']);
            return {
              ...cleanCr,
              id: newRunId,
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              financial_model_id: finModelId,
              calculated_by: userId,
              created_by: userId
            };
          });
          const { error: crErr } = await client.from('ve_financial_calculation_runs').insert(runRows);
          if (crErr) throw crErr;
        }

        if (targetLatestRunId) {
          const { error: fmRunErr } = await client
            .from('ve_financial_models')
            .update({ latest_calculation_run_id: targetLatestRunId })
            .eq('id', finModelId);
          if (fmRunErr) throw fmRunErr;
        }

        const rawSens = Array.isArray(graph.financial_sensitivities)
          ? graph.financial_sensitivities
          : [];
        if (rawSens.length > 0) {
          const sensRows = rawSens
            .map((fsRow: any) => {
              const runId = calcRunsCol.idMap.get(cleanString(fsRow?.calculation_run_id));
              if (!runId) return null;
              const cleanFs = scrubRowWithExtraDrop(fsRow, ['id', 've_project_id', 'financial_model_id']);
              return {
                ...cleanFs,
                id: generateFreshUuid(),
                org_id: targetOrgId,
                ve_project_id: newProjectId,
                financial_model_id: finModelId,
                calculation_run_id: runId,
                created_by: userId
              };
            })
            .filter(Boolean);
          if (sensRows.length > 0) {
            const { error: fsErr } = await client.from('ve_financial_sensitivities').insert(sensRows);
            if (fsErr) throw fsErr;
          }
        }
      }

      // 19. Business cases & versions (ENT-005 triggers execute here)
      if (casesCol.rows.length > 0) {
        const bcRows = casesCol.rows.map((bc: any) => {
          const cleanBc = scrubRowWithExtraDrop(bc, ['id', 've_project_id']);
          return {
            ...cleanBc,
            id: casesCol.idMap.get(cleanString(bc?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            selected_calculation_run_id: bc?.selected_calculation_run_id
              ? calcRunsCol.idMap.get(cleanString(bc.selected_calculation_run_id)) || targetLatestRunId
              : targetLatestRunId,
            generated_by_reasoning_run_id: bc?.generated_by_reasoning_run_id
              ? aiRunsCol.idMap.get(cleanString(bc.generated_by_reasoning_run_id)) || null
              : null,
            approved_by: cleanBc.approved_at ? userId : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error: bcErr } = await client.from('ve_business_cases').insert(bcRows);
        if (bcErr) throw bcErr;
      }

      const rawVersions = Array.isArray(graph.business_case_versions)
        ? graph.business_case_versions
        : [];
      if (rawVersions.length > 0) {
        const verRows = rawVersions
          .map((v: any) => {
            const bcId = casesCol.idMap.get(cleanString(v?.business_case_id));
            if (!bcId) return null;
            const cleanV = scrubRowWithExtraDrop(v, ['id', 've_project_id']);
            return {
              ...cleanV,
              id: generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              business_case_id: bcId,
              selected_calculation_run_id: v?.selected_calculation_run_id
                ? calcRunsCol.idMap.get(cleanString(v.selected_calculation_run_id)) || targetLatestRunId
                : targetLatestRunId,
              created_by: userId
            };
          })
          .filter(Boolean);
        if (verRows.length > 0) {
          const { error: vErr } = await client.from('ve_business_case_versions').insert(verRows);
          if (vErr) throw vErr;
        }
      }

      // 20. Executive communications
      if (communicationsCol.rows.length > 0) {
        const commRows = communicationsCol.rows.map((ec: any) => {
          const cleanEc = scrubRowWithExtraDrop(ec, ['id', 've_project_id']);
          return {
            ...cleanEc,
            id: communicationsCol.idMap.get(cleanString(ec?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            business_case_id: ec?.business_case_id
              ? casesCol.idMap.get(cleanString(ec.business_case_id)) || null
              : null,
            calculation_run_id: ec?.calculation_run_id
              ? calcRunsCol.idMap.get(cleanString(ec.calculation_run_id)) || null
              : null,
            reasoning_run_id: ec?.reasoning_run_id
              ? aiRunsCol.idMap.get(cleanString(ec.reasoning_run_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error: ecErr } = await client.from('ve_executive_communications').insert(commRows);
        if (ecErr) throw ecErr;
      }

      // 21. Value driver relationships
      const rawRels = Array.isArray(graph.value_driver_relationships)
        ? graph.value_driver_relationships
        : [];
      if (rawRels.length > 0) {
        const seenRelKeys = new Set<string>();
        const relRows = rawRels
          .map((rel: any) => {
            const srcId = allObjectIdMap.get(cleanString(rel?.source_object_id));
            const tgtId = allObjectIdMap.get(cleanString(rel?.target_object_id));
            if (!srcId || !tgtId) return null;
            const key = `${rel?.source_object_type}:${srcId}->${rel?.target_object_type}:${tgtId}`;
            if (seenRelKeys.has(key)) return null;
            seenRelKeys.add(key);
            const cleanRel = scrubRowWithExtraDrop(rel, ['id', 've_project_id']);
            return {
              ...cleanRel,
              id: generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              source_object_id: srcId,
              target_object_id: tgtId,
              created_by: userId
            };
          })
          .filter(Boolean);
        if (relRows.length > 0) {
          const { error: relErr } = await client.from('ve_value_driver_relationships').insert(relRows);
          if (relErr) throw relErr;
        }
      }

      // 22. Realization plans, activities, measurements
      if (plansCol.rows.length > 0) {
        const rpRows = plansCol.rows.map((rp: any) => {
          const cleanRp = scrubRowWithExtraDrop(rp, ['id', 've_project_id']);
          return {
            ...cleanRp,
            id: plansCol.idMap.get(cleanString(rp?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            business_case_id: rp?.business_case_id
              ? casesCol.idMap.get(cleanString(rp.business_case_id)) || null
              : null,
            created_by: userId,
            updated_by: userId,
            updated_at: nowIso
          };
        });
        const { error: rpErr } = await client.from('ve_realization_plans').insert(rpRows);
        if (rpErr) throw rpErr;
      }

      if (activitiesCol.rows.length > 0) {
        const actRows = activitiesCol.rows
          .map((act: any) => {
            const planId = plansCol.idMap.get(cleanString(act?.realization_plan_id));
            if (!planId) return null;
            const cleanAct = scrubRowWithExtraDrop(act, ['id', 've_project_id']);
            return {
              ...cleanAct,
              id: activitiesCol.idMap.get(cleanString(act?.id)) || generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              realization_plan_id: planId,
              related_value_driver_id: act?.related_value_driver_id
                ? driversCol.idMap.get(cleanString(act.related_value_driver_id)) || null
                : null,
              related_benefit_stream_id: act?.related_benefit_stream_id
                ? benefitStreamsCol.idMap.get(cleanString(act.related_benefit_stream_id)) || null
                : null,
              related_solution_capability_id: act?.related_solution_capability_id
                ? capsCol.idMap.get(cleanString(act.related_solution_capability_id)) || null
                : null,
              owner_user_id: null,
              dependencies: remapIdList(cleanAct.dependencies, activitiesCol.idMap),
              created_by: userId,
              updated_by: userId,
              updated_at: nowIso
            };
          })
          .filter(Boolean);
        if (actRows.length > 0) {
          const { error: actErr } = await client.from('ve_realization_activities').insert(actRows);
          if (actErr) throw actErr;
        }
      }

      if (measurementsCol.rows.length > 0) {
        const measRows = measurementsCol.rows.map((m: any) => {
          const cleanMeas = scrubRowWithExtraDrop(m, ['id', 've_project_id']);
          return {
            ...cleanMeas,
            id: measurementsCol.idMap.get(cleanString(m?.id)) || generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            realization_activity_id: m?.realization_activity_id
              ? activitiesCol.idMap.get(cleanString(m.realization_activity_id)) || null
              : null,
            benefit_stream_id: m?.benefit_stream_id
              ? benefitStreamsCol.idMap.get(cleanString(m.benefit_stream_id)) || null
              : null,
            kpi_baseline_id: m?.kpi_baseline_id
              ? kpisCol.idMap.get(cleanString(m.kpi_baseline_id)) || null
              : null,
            measurement_evidence_id: m?.measurement_evidence_id
              ? evidenceCol.idMap.get(cleanString(m.measurement_evidence_id)) || null
              : null,
            recorded_by: userId,
            created_by: userId
          };
        });
        const { error: measErr } = await client.from('ve_realization_measurements').insert(measRows);
        if (measErr) throw measErr;
      }

      // 23. Evidence links
      const rawEvLinks = Array.isArray(graph.evidence_links) ? graph.evidence_links : [];
      if (rawEvLinks.length > 0) {
        const seenLinkKeys = new Set<string>();
        const evLinkRows = rawEvLinks
          .map((lnk: any) => {
            const evId = evidenceCol.idMap.get(cleanString(lnk?.evidence_id));
            const objId = allObjectIdMap.get(cleanString(lnk?.related_object_id));
            if (!evId || !objId) return null;
            const key = `${evId}:${lnk?.related_object_type}:${objId}:${lnk?.relationship_type || 'supports'}`;
            if (seenLinkKeys.has(key)) return null;
            seenLinkKeys.add(key);
            const cleanLnk = scrubRowWithExtraDrop(lnk, ['id', 've_project_id']);
            return {
              ...cleanLnk,
              id: generateFreshUuid(),
              org_id: targetOrgId,
              ve_project_id: newProjectId,
              evidence_id: evId,
              related_object_id: objId,
              created_by: userId
            };
          })
          .filter(Boolean);
        if (evLinkRows.length > 0) {
          const { error: lnkErr } = await client.from('ve_evidence_links').insert(evLinkRows);
          if (lnkErr) throw lnkErr;
        }
      }

      // 24. Impact flags
      const rawFlags = Array.isArray(graph.impact_flags) ? graph.impact_flags : [];
      if (rawFlags.length > 0) {
        const flagRows = rawFlags.map((fl: any) => {
          const cleanFl = scrubRowWithExtraDrop(fl, ['id', 've_project_id']);
          const mappedSrc = allObjectIdMap.get(cleanString(fl?.source_object_id)) || newProjectId;
          const mappedAff = fl?.affected_object_id
            ? allObjectIdMap.get(cleanString(fl.affected_object_id)) || null
            : null;
          return {
            ...cleanFl,
            id: generateFreshUuid(),
            org_id: targetOrgId,
            ve_project_id: newProjectId,
            source_object_id: mappedSrc,
            affected_object_id: mappedAff,
            resolved_by: cleanFl.resolved_at ? userId : null,
            created_by: userId
          };
        });
        const { error: flErr } = await client.from('ve_impact_flags').insert(flagRows);
        if (flErr) throw flErr;
      }

      importedProjects.push(normalizeVeProjectRow(insertedProj));
    }
  } catch (importErr: any) {
    await rollbackImported();
    if (importErr instanceof VEClientError) {
      throw importErr;
    }
    const msg = String(importErr?.message || importErr || 'Import failed.');
    if (msg.includes('QUANTITY_QUOTA_EXCEEDED')) {
      throw new VEClientError('VE_QUOTA_EXCEEDED', msg);
    }
    if (msg.toLowerCase().includes('row-level security') || importErr?.code === '42501') {
      throw new VEClientError(
        'VE_ACCESS_DENIED',
        'Forbidden: your workspace role or membership does not permit importing projects here.'
      );
    }
    throw new VEClientError('VE_INTERNAL_ERROR', `Failed to import Value Engineering archive: ${msg}`);
  }

  return {
    importedCount: importedProjects.length,
    importedBusinessCasesCount: totalBusinessCasesToImport,
    projects: importedProjects
  };
}

export async function exportVeProjectsViaBackend(
  projectIds: string[],
  options?: VEArchiveClientFallbackOptions
): Promise<Array<{ summary: Partial<VEArchiveProjectSummary>; data: Partial<VEArchiveProjectGraph> }>> {
  try {
    const res = await valueEngineeringService.exportProjectsArchive(projectIds, {
      expectedUserId: options?.expectedUserId,
      organizationId: options?.organizationId
    });
    return Array.isArray(res?.entries) ? (res.entries as any) : [];
  } catch (err) {
    if (isUnsupportedVeArchiveActionError(err)) {
      return exportVeProjectsViaAuthenticatedClient(projectIds, options);
    }
    throw err;
  }
}

export async function importVeProjectsViaBackend(
  params: {
    entries: Array<{ entry: VEArchiveEntry; titleOverride?: string }>;
  } & VEArchiveClientFallbackOptions
): Promise<{
  importedCount: number;
  importedBusinessCasesCount: number;
  projects: VEProjectRecord[];
}> {
  const payloadEntries = params.entries.map(({ entry, titleOverride }) => ({
    title_override: titleOverride !== undefined ? titleOverride : entry.summary.projectName,
    data: entry.data
  }));

  try {
    const res = await valueEngineeringService.importProjectsArchive(payloadEntries, {
      expectedUserId: params.expectedUserId,
      organizationId: params.organizationId
    });

    return {
      importedCount: Number(res?.imported_count || 0),
      importedBusinessCasesCount: Number(res?.imported_business_cases_count || 0),
      projects: Array.isArray(res?.projects) ? res.projects : []
    };
  } catch (err) {
    if (isUnsupportedVeArchiveActionError(err)) {
      return importVeProjectsViaAuthenticatedClient(params);
    }
    throw err;
  }
}

