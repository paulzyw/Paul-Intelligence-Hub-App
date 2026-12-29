import {
  CiProvenanceSummary,
  PaCiSourceAttribution,
  PipelineAssessment
} from '../../../types/pipeline';

export interface ResolvedAssessmentCiState {
  ciActive: boolean;
  isCombinedWithBci: boolean;
  badgeLabel: 'CI Enhanced' | 'BCI + CI Enhanced' | null;
  snapshotId: string | null;
  promptVersion: string | null;
  workspaceStatus: string | null;
  provenance: CiProvenanceSummary | null;
}

export function resolveAssessmentCiState(
  assessment?: PipelineAssessment | null
): ResolvedAssessmentCiState {
  if (!assessment) {
    return {
      ciActive: false,
      isCombinedWithBci: false,
      badgeLabel: null,
      snapshotId: null,
      promptVersion: null,
      workspaceStatus: null,
      provenance: null
    };
  }

  const rawProv =
    (assessment.ci_provenance ||
      (assessment.raw_reasoning_output?.ci_provenance as CiProvenanceSummary | undefined) ||
      null) as CiProvenanceSummary | null;

  const mode = assessment.reasoning_mode;
  const ciActive = Boolean(
    assessment.ci_used ||
      assessment.competitive_intelligence_used ||
      rawProv?.ci_used ||
      mode === 'competitive_enhanced' ||
      mode === 'bci_and_competitive_enhanced'
  );

  const isCombinedWithBci = Boolean(
    ciActive && (mode === 'bci_and_competitive_enhanced' || assessment.business_case_used)
  );

  return {
    ciActive,
    isCombinedWithBci,
    badgeLabel: !ciActive
      ? null
      : isCombinedWithBci
        ? 'BCI + CI Enhanced'
        : 'CI Enhanced',
    snapshotId: assessment.ci_snapshot_id || rawProv?.snapshot_id || null,
    promptVersion: rawProv?.prompt_module_version || null,
    workspaceStatus: rawProv?.workspace_status ? String(rawProv.workspace_status) : null,
    provenance: rawProv
  };
}

export function resolveRecordCiAttribution(
  item: unknown,
  ciActive: boolean
): string | null {
  if (!item || typeof item !== 'object') return null;

  const rec = item as {
    source_attribution?: PaCiSourceAttribution;
    source_provenance?: string;
    ci_reference_ids?: string[];
    completion_notes?: string;
  };
  const raw = String(rec.source_attribution || rec.source_provenance || '').trim();
  const hasCiTag =
    raw.toLowerCase().includes('competitive') ||
    raw.toLowerCase().includes('combined') ||
    (Array.isArray(rec.ci_reference_ids) && rec.ci_reference_ids.length > 0) ||
    String(rec.completion_notes || '').includes('Competitive Intelligence');

  if (!ciActive && !hasCiTag) {
    return null;
  }

  if (raw) return raw;
  if (hasCiTag) return 'Competitive Intelligence';
  return null;
}
