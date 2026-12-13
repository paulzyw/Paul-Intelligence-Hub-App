import { EMPTY_ONBOARDING_FIELDS } from '../initialState';
import type {
  ExecutiveDashboardRollup,
  GTMExecutionPlan,
  GTMOSActionTask,
  GTMOSProject,
  GTMOSRecommendation,
  GTMOSRisk,
  GTMOSSimulationState,
  OnboardingCategoryFields,
  RevenueDecompositionData,
  SimulationHeuristicModifiers,
  StrategyPillar
} from '../types';

export const GTMOS_ARCHIVE_FORMAT = 'revos-gtmos-campaign-archive' as const;
export const GTMOS_ARCHIVE_SCHEMA_VERSION = 1 as const;

export type GTMOSCompletedModuleKey =
  | 'onboarding'
  | 'aiReasoning'
  | 'strategyDraft'
  | 'canvas'
  | 'revenueDecomposition'
  | 'simulation'
  | 'executionPlan'
  | 'defenseAudit'
  | 'executiveDashboard';

export interface GTMOSArchiveSummary {
  title: string;
  marketSegment: string;
  strategicObjective: string;
  readinessScore: number;
  currentStep: number;
  completedModules: GTMOSCompletedModuleKey[];
}

export interface GTMOSArchiveCampaignPayload {
  title: string;
  market_segment: string;
  strategic_objective: string;
  currentStep: number;
  onboarding: OnboardingCategoryFields;
  aiReasoning: string | null;
  aiVulnerabilities: string[];
  readinessScore: number;
  pillars: Record<string, StrategyPillar> | null;
  tasks: GTMOSActionTask[];
  simulationData: any[] | null;
  simulationConfig: GTMOSSimulationState;
  risks: GTMOSRisk[];
  recommendations: GTMOSRecommendation[];
  riskReasoningLog: string | null;
  gtmStrategyDraft: Record<string, string[]> | null;
  gtmCanvas: Record<string, string> | null;
  gtmExecutionPlan: GTMExecutionPlan | null;
  archivedExecutionPlan: GTMExecutionPlan | null;
  revenueDecomposition: RevenueDecompositionData | null;
  simulationStrategicOptions?: Record<string, string[]>;
  simulationHeuristics?: Record<string, SimulationHeuristicModifiers[]>;
  executiveDashboardRollup?: ExecutiveDashboardRollup;
}

export interface GTMOSArchiveCampaignEntry {
  summary: GTMOSArchiveSummary;
  data: GTMOSArchiveCampaignPayload;
}

export interface GTMOSArchiveBundle {
  format: typeof GTMOS_ARCHIVE_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  checksumSha256: string;
  campaigns: GTMOSArchiveCampaignEntry[];
}

export interface GTMOSArchiveParseSuccess {
  ok: true;
  bundle: GTMOSArchiveBundle;
}

export interface GTMOSArchiveParseError {
  ok: false;
  error: string;
}

export type GTMOSArchiveParseResult = GTMOSArchiveParseSuccess | GTMOSArchiveParseError;

export const DEFAULT_SIMULATION_CONFIG: GTMOSSimulationState = {
  marketingBudget: 15000,
  pricingMultiplier: 1.0,
  salesCycleSpeed: 1.0,
  conversionRate: 2.2,
  primaryGTMPath: 'hybrid'
};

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

export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(stableSortValue(value));
}

export async function computeSha256Hex(input: string): Promise<string> {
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

function sanitizeOnboarding(raw: unknown): OnboardingCategoryFields {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result: Record<string, string> = {};
  for (const key of Object.keys(EMPTY_ONBOARDING_FIELDS) as Array<keyof OnboardingCategoryFields>) {
    const val = source[key];
    result[key] = typeof val === 'string' ? val : val !== undefined && val !== null ? String(val) : '';
  }
  return result as unknown as OnboardingCategoryFields;
}

function sanitizeSimulationConfig(raw: unknown): GTMOSSimulationState {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const toFinite = (v: unknown, fallback: number): number => {
    const num = Number(v);
    return Number.isFinite(num) ? num : fallback;
  };
  const base: GTMOSSimulationState = {
    marketingBudget: toFinite(source.marketingBudget, DEFAULT_SIMULATION_CONFIG.marketingBudget),
    pricingMultiplier: toFinite(source.pricingMultiplier, DEFAULT_SIMULATION_CONFIG.pricingMultiplier),
    salesCycleSpeed: toFinite(source.salesCycleSpeed, DEFAULT_SIMULATION_CONFIG.salesCycleSpeed),
    conversionRate: toFinite(source.conversionRate, DEFAULT_SIMULATION_CONFIG.conversionRate),
    primaryGTMPath:
      typeof source.primaryGTMPath === 'string' && source.primaryGTMPath.trim()
        ? source.primaryGTMPath
        : DEFAULT_SIMULATION_CONFIG.primaryGTMPath
  };
  if (source.acv !== undefined && Number.isFinite(Number(source.acv))) base.acv = Number(source.acv);
  if (source.salesCycle !== undefined && Number.isFinite(Number(source.salesCycle))) {
    base.salesCycle = Number(source.salesCycle);
  }
  if (source.opportunitiesBase !== undefined && Number.isFinite(Number(source.opportunitiesBase))) {
    base.opportunitiesBase = Number(source.opportunitiesBase);
  }
  if (source.winRate !== undefined && Number.isFinite(Number(source.winRate))) {
    base.winRate = Number(source.winRate);
  }
  return base;
}

export function extractCompletedModules(project: Pick<
  GTMOSProject,
  | 'onboarding'
  | 'aiReasoning'
  | 'pillars'
  | 'gtmStrategyDraft'
  | 'gtmCanvas'
  | 'revenueDecomposition'
  | 'simulationData'
  | 'simulationStrategicOptions'
  | 'simulationHeuristics'
  | 'gtmExecutionPlan'
  | 'archivedExecutionPlan'
  | 'risks'
  | 'recommendations'
  | 'executiveDashboardRollup'
>): GTMOSCompletedModuleKey[] {
  const modules: GTMOSCompletedModuleKey[] = [];
  const onboardingValues = Object.values(project.onboarding || {});
  if (onboardingValues.some((v) => typeof v === 'string' && v.trim().length > 0)) {
    modules.push('onboarding');
  }
  if (
    Boolean(project.aiReasoning && project.aiReasoning.trim()) ||
    Boolean(project.pillars && Object.keys(project.pillars).length > 0)
  ) {
    modules.push('aiReasoning');
  }
  if (project.gtmStrategyDraft && Object.keys(project.gtmStrategyDraft).length > 0) {
    modules.push('strategyDraft');
  }
  if (project.gtmCanvas && Object.keys(project.gtmCanvas).length > 0) {
    modules.push('canvas');
  }
  if (project.revenueDecomposition?.config || project.revenueDecomposition?.result) {
    modules.push('revenueDecomposition');
  }
  if (
    Boolean(project.simulationData && project.simulationData.length > 0) ||
    Boolean(project.simulationStrategicOptions && Object.keys(project.simulationStrategicOptions).length > 0) ||
    Boolean(project.simulationHeuristics && Object.keys(project.simulationHeuristics).length > 0)
  ) {
    modules.push('simulation');
  }
  if (project.archivedExecutionPlan || project.gtmExecutionPlan) {
    modules.push('executionPlan');
  }
  if (
    (Array.isArray(project.risks) && project.risks.length > 0) ||
    (Array.isArray(project.recommendations) && project.recommendations.length > 0)
  ) {
    modules.push('defenseAudit');
  }
  if (project.executiveDashboardRollup) {
    modules.push('executiveDashboard');
  }
  return modules;
}

export function sanitizeCampaignPayload(raw: unknown): GTMOSArchiveCampaignPayload {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const stepNum = Number(src.currentStep ?? 1);
  const clampedStep = Number.isFinite(stepNum) ? Math.min(Math.max(Math.round(stepNum), 1), 22) : 1;
  const scoreNum = Number(src.readinessScore ?? 60);
  const clampedScore = Number.isFinite(scoreNum) ? Math.min(Math.max(Math.round(scoreNum), 0), 100) : 60;

  const payload: GTMOSArchiveCampaignPayload = {
    title:
      typeof src.title === 'string' && src.title.trim()
        ? src.title.trim()
        : 'Untitled GTMOS Campaign',
    market_segment:
      typeof src.market_segment === 'string' && src.market_segment.trim()
        ? src.market_segment.trim()
        : 'General B2B',
    strategic_objective:
      typeof src.strategic_objective === 'string' && src.strategic_objective.trim()
        ? src.strategic_objective.trim()
        : 'Scale pipeline ARR',
    currentStep: clampedStep,
    onboarding: sanitizeOnboarding(src.onboarding),
    aiReasoning: typeof src.aiReasoning === 'string' ? src.aiReasoning : null,
    aiVulnerabilities: Array.isArray(src.aiVulnerabilities)
      ? src.aiVulnerabilities.map((item) => String(item))
      : [],
    readinessScore: clampedScore,
    pillars:
      src.pillars && typeof src.pillars === 'object' && !Array.isArray(src.pillars)
        ? (deepCloneJsonSafe(src.pillars) as Record<string, StrategyPillar>)
        : null,
    tasks: Array.isArray(src.tasks) ? (deepCloneJsonSafe(src.tasks) as GTMOSActionTask[]) : [],
    simulationData: Array.isArray(src.simulationData)
      ? (deepCloneJsonSafe(src.simulationData) as any[])
      : null,
    simulationConfig: sanitizeSimulationConfig(src.simulationConfig),
    risks: Array.isArray(src.risks) ? (deepCloneJsonSafe(src.risks) as GTMOSRisk[]) : [],
    recommendations: Array.isArray(src.recommendations)
      ? (deepCloneJsonSafe(src.recommendations) as GTMOSRecommendation[])
      : [],
    riskReasoningLog: typeof src.riskReasoningLog === 'string' ? src.riskReasoningLog : null,
    gtmStrategyDraft:
      src.gtmStrategyDraft && typeof src.gtmStrategyDraft === 'object' && !Array.isArray(src.gtmStrategyDraft)
        ? (deepCloneJsonSafe(src.gtmStrategyDraft) as Record<string, string[]>)
        : null,
    gtmCanvas:
      src.gtmCanvas && typeof src.gtmCanvas === 'object' && !Array.isArray(src.gtmCanvas)
        ? (deepCloneJsonSafe(src.gtmCanvas) as Record<string, string>)
        : null,
    gtmExecutionPlan:
      src.gtmExecutionPlan && typeof src.gtmExecutionPlan === 'object'
        ? (deepCloneJsonSafe(src.gtmExecutionPlan) as GTMExecutionPlan)
        : null,
    archivedExecutionPlan:
      src.archivedExecutionPlan && typeof src.archivedExecutionPlan === 'object'
        ? (deepCloneJsonSafe(src.archivedExecutionPlan) as GTMExecutionPlan)
        : null,
    revenueDecomposition:
      src.revenueDecomposition && typeof src.revenueDecomposition === 'object'
        ? (deepCloneJsonSafe(src.revenueDecomposition) as RevenueDecompositionData)
        : null
  };

  if (
    src.simulationStrategicOptions &&
    typeof src.simulationStrategicOptions === 'object' &&
    !Array.isArray(src.simulationStrategicOptions)
  ) {
    payload.simulationStrategicOptions = deepCloneJsonSafe(
      src.simulationStrategicOptions
    ) as Record<string, string[]>;
  }
  if (
    src.simulationHeuristics &&
    typeof src.simulationHeuristics === 'object' &&
    !Array.isArray(src.simulationHeuristics)
  ) {
    payload.simulationHeuristics = deepCloneJsonSafe(
      src.simulationHeuristics
    ) as Record<string, SimulationHeuristicModifiers[]>;
  }
  if (
    src.executiveDashboardRollup &&
    typeof src.executiveDashboardRollup === 'object' &&
    !Array.isArray(src.executiveDashboardRollup)
  ) {
    payload.executiveDashboardRollup = deepCloneJsonSafe(
      src.executiveDashboardRollup
    ) as ExecutiveDashboardRollup;
  }

  return payload;
}

export async function buildGTMOSArchiveBundle(
  projects: GTMOSProject[],
  now: Date = new Date()
): Promise<GTMOSArchiveBundle> {
  if (!Array.isArray(projects) || projects.length === 0) {
    throw new Error('Select at least one GTMOS campaign to export.');
  }

  const campaigns: GTMOSArchiveCampaignEntry[] = projects.map((project) => {
    const cleanData = sanitizeCampaignPayload(project);
    return {
      summary: {
        title: cleanData.title,
        marketSegment: cleanData.market_segment,
        strategicObjective: cleanData.strategic_objective,
        readinessScore: cleanData.readinessScore,
        currentStep: cleanData.currentStep,
        completedModules: extractCompletedModules(cleanData)
      },
      data: cleanData
    };
  });

  const checksumSha256 = await computeSha256Hex(canonicalJsonStringify(campaigns));

  return {
    format: GTMOS_ARCHIVE_FORMAT,
    schemaVersion: GTMOS_ARCHIVE_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    checksumSha256,
    campaigns
  };
}

export function serializeGTMOSArchive(bundle: GTMOSArchiveBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function buildGTMOSArchiveFilename(projects: GTMOSProject[], now: Date = new Date()): string {
  const datePart = now.toISOString().slice(0, 10);
  if (projects.length === 1) {
    const slug = (projects[0].title || 'campaign')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return `gtmos-archive-${slug || 'campaign'}-${datePart}.gtmos`;
  }
  return `gtmos-archive-${projects.length}-campaigns-${datePart}.gtmos`;
}

export function triggerGTMOSArchiveDownload(bundle: GTMOSArchiveBundle, filename: string): void {
  const content = serializeGTMOSArchive(bundle);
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

export async function parseAndVerifyGTMOSArchive(rawText: string): Promise<GTMOSArchiveParseResult> {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'The selected file is empty.' };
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

  if (parsed.format !== GTMOS_ARCHIVE_FORMAT) {
    return {
      ok: false,
      error: 'Unsupported file format. Please select a valid RevOS GTMOS (.gtmos) archive bundle.'
    };
  }

  if (Number(parsed.schemaVersion) !== GTMOS_ARCHIVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported archive schema version (${String(parsed.schemaVersion ?? 'unknown')}).`
    };
  }

  if (!Array.isArray(parsed.campaigns) || parsed.campaigns.length === 0) {
    return {
      ok: false,
      error: 'This archive file does not contain any GTMOS campaigns.'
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
    await computeSha256Hex(canonicalJsonStringify(parsed.campaigns))
  ).toLowerCase();

  if (providedChecksum !== expectedChecksum) {
    return {
      ok: false,
      error:
        'Archive integrity check failed: checksum mismatch. The file may be corrupted or modified.'
    };
  }

  const normalizedCampaigns: GTMOSArchiveCampaignEntry[] = parsed.campaigns.map((entry: any) => {
    const cleanData = sanitizeCampaignPayload(entry?.data ?? entry);
    return {
      summary: {
        title: cleanData.title,
        marketSegment: cleanData.market_segment,
        strategicObjective: cleanData.strategic_objective,
        readinessScore: cleanData.readinessScore,
        currentStep: cleanData.currentStep,
        completedModules: extractCompletedModules(cleanData)
      },
      data: cleanData
    };
  });

  return {
    ok: true,
    bundle: {
      format: GTMOS_ARCHIVE_FORMAT,
      schemaVersion: GTMOS_ARCHIVE_SCHEMA_VERSION,
      exportedAt:
        typeof parsed.exportedAt === 'string' && parsed.exportedAt
          ? parsed.exportedAt
          : new Date().toISOString(),
      checksumSha256: expectedChecksum,
      campaigns: normalizedCampaigns
    }
  };
}

export function resolveImportedCampaignTitle(
  desiredTitle: string,
  existingTitles: string[]
): string {
  const base = desiredTitle.trim() || 'Imported GTMOS Campaign';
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

export function materializeImportedGTMOSProjects(params: {
  entries: Array<{ entry: GTMOSArchiveCampaignEntry; titleOverride?: string }>;
  existingTitles: string[];
  importerUserId: string;
  activeOrgId: string | null;
  ownerMembershipId: string | null;
  organizationalUnitId: string | null;
  now?: Date;
}): GTMOSProject[] {
  const stamp = (params.now || new Date()).toISOString();
  const runningTitles = [...params.existingTitles];

  return params.entries.map(({ entry, titleOverride }) => {
    const cleanData = sanitizeCampaignPayload(entry.data);
    const resolvedTitle = resolveImportedCampaignTitle(
      titleOverride !== undefined ? titleOverride : cleanData.title,
      runningTitles
    );
    runningTitles.push(resolvedTitle);

    return {
      ...cleanData,
      id: generateFreshUuid(),
      title: resolvedTitle,
      org_id: params.activeOrgId,
      creator_id: params.importerUserId,
      owner_membership_id: params.ownerMembershipId,
      organizational_unit_id: params.organizationalUnitId,
      access_mode: 'edit',
      can_edit: true,
      can_delete: true,
      can_reassign: true,
      updated_at: stamp
    };
  });
}

export function buildGTMOSStrategyDbPayload(
  project: GTMOSProject,
  ownership: {
    org_id: string | null;
    creator_id: string;
    owner_membership_id?: string | null;
    organizational_unit_id?: string | null;
  }
) {
  return {
    id: project.id,
    org_id: ownership.org_id,
    creator_id: ownership.creator_id,
    ...(ownership.owner_membership_id ? { owner_membership_id: ownership.owner_membership_id } : {}),
    ...(ownership.organizational_unit_id !== undefined
      ? { organizational_unit_id: ownership.organizational_unit_id }
      : {}),
    title: project.title,
    market_segment: project.market_segment,
    strategic_objective: project.strategic_objective,
    updated_at: project.updated_at || new Date().toISOString(),
    raw_input: {
      currentStep: project.currentStep,
      onboarding: project.onboarding,
      tasks: project.tasks,
      simulationData: project.simulationData || null,
      simulationConfig: project.simulationConfig,
      gtmStrategyDraft: project.gtmStrategyDraft || null,
      gtmCanvas: project.gtmCanvas || null,
      gtmExecutionPlan: project.gtmExecutionPlan || null,
      archivedExecutionPlan: project.archivedExecutionPlan || null,
      revenueDecomposition: project.revenueDecomposition || null,
      simulationStrategicOptions: project.simulationStrategicOptions || null,
      simulationHeuristics: project.simulationHeuristics || null,
      executiveDashboardRollup: project.executiveDashboardRollup || null
    },
    structured_intelligence: {
      aiReasoning: project.aiReasoning,
      aiVulnerabilities: project.aiVulnerabilities,
      readinessScore: project.readinessScore,
      pillars: project.pillars,
      risks: project.risks,
      recommendations: project.recommendations,
      riskReasoningLog: project.riskReasoningLog || null
    }
  };
}

export function hydrateGTMOSProjectFromDbRow(
  row: any,
  fallbackSimulationConfig: GTMOSSimulationState = DEFAULT_SIMULATION_CONFIG,
  fallbackStep = 1
): GTMOSProject {
  const raw = row?.raw_input || {};
  const intel = row?.structured_intelligence || {};
  return {
    id: row.id,
    org_id: row.org_id ?? null,
    creator_id: row.creator_id ?? null,
    owner_membership_id: row.owner_membership_id ?? null,
    organizational_unit_id: row.organizational_unit_id ?? null,
    title: row.title || 'Untitled Sandbox GTM',
    market_segment: row.market_segment || 'General B2B',
    strategic_objective: row.strategic_objective || 'Scale pipeline ARR',
    currentStep: raw.currentStep || fallbackStep,
    onboarding: raw.onboarding || EMPTY_ONBOARDING_FIELDS,
    aiReasoning: intel.aiReasoning || null,
    aiVulnerabilities: intel.aiVulnerabilities || [],
    readinessScore: intel.readinessScore || 70,
    pillars: intel.pillars || null,
    tasks: raw.tasks || [],
    simulationData: raw.simulationData || null,
    simulationConfig: raw.simulationConfig || fallbackSimulationConfig,
    risks: intel.risks || [],
    recommendations: intel.recommendations || [],
    riskReasoningLog: intel.riskReasoningLog || null,
    gtmStrategyDraft: raw.gtmStrategyDraft || null,
    gtmCanvas: raw.gtmCanvas || null,
    gtmExecutionPlan: raw.gtmExecutionPlan || null,
    archivedExecutionPlan: raw.archivedExecutionPlan || null,
    revenueDecomposition: raw.revenueDecomposition || null,
    simulationStrategicOptions: raw.simulationStrategicOptions || undefined,
    simulationHeuristics: raw.simulationHeuristics || undefined,
    executiveDashboardRollup: raw.executiveDashboardRollup || undefined,
    updated_at: row.updated_at || new Date().toISOString()
  };
}
