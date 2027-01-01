import {
  CiCompetitorType,
  CiEvidenceSubjectType,
  CiOverallWorkspaceStatus,
  CiProfileReviewStatus,
  CiReviewStatus,
  CiStalenessStatus,
  CiSwotAssessmentLevel,
  CiThreatTier,
  CiValidationStatus
} from '../../../types/pipeline';

export function getOverallStatusBadgeClass(status?: CiOverallWorkspaceStatus | string | null): string {
  switch (status) {
    case 'Ready':
      return 'bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
    case 'Requires Update':
      return 'bg-amber-500/12 text-amber-500 border border-amber-500/30';
    case 'In Progress':
      return 'bg-sky-500/12 text-sky-500 border border-sky-500/30';
    case 'Failed':
      return 'bg-rose-500/12 text-rose-500 border border-rose-500/30';
    default:
      return 'bg-bg-primary text-text-secondary border border-border';
  }
}

export function getThreatTierBadgeClass(tier?: CiThreatTier | string | null): string {
  switch (tier) {
    case 'Primary':
      return 'bg-rose-500/12 text-rose-500 border border-rose-500/30';
    case 'Secondary':
      return 'bg-amber-500/12 text-amber-500 border border-amber-500/30';
    case 'Emerging':
      return 'bg-sky-500/12 text-sky-500 border border-sky-500/30';
    default:
      return 'bg-bg-primary text-text-secondary border border-border';
  }
}

export function getReviewStatusBadgeClass(
  status?: CiReviewStatus | CiProfileReviewStatus | string | null
): string {
  switch (status) {
    case 'User Approved':
      return 'bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
    case 'User Reviewed':
      return 'bg-sky-500/12 text-sky-500 border border-sky-500/30';
    case 'Initial Information Entered':
      return 'bg-accent/12 text-accent border border-accent/30';
    case 'Requires Review':
      return 'bg-amber-500/12 text-amber-500 border border-amber-500/30';
    default:
      return 'bg-bg-primary text-text-secondary border border-border';
  }
}

export function getEvidenceSubjectLabel(subject?: CiEvidenceSubjectType | string | null): string {
  switch (subject) {
    case 'our_company':
      return 'Our Company';
    case 'our_solution':
      return 'Our Solution';
    case 'comparison':
      return 'Comparison';
    case 'swot':
      return 'Competitive SWOT';
    case 'general':
      return 'General';
    default:
      return 'Competitor';
  }
}

export function getEvidenceSubjectBadgeClass(subject?: CiEvidenceSubjectType | string | null): string {
  switch (subject) {
    case 'our_company':
    case 'our_solution':
      return 'bg-accent/12 text-accent border border-accent/30';
    case 'swot':
      return 'bg-sky-500/12 text-sky-500 border border-sky-500/30';
    case 'comparison':
      return 'bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
    default:
      return 'bg-bg-surface text-text-secondary border border-border';
  }
}

export function getSwotAssessmentLevelBadgeClass(
  level?: CiSwotAssessmentLevel | string | null
): string {
  switch (level) {
    case 'Company-Level':
      return 'bg-sky-500/12 text-sky-500 border border-sky-500/30';
    case 'Solution-Level':
      return 'bg-accent/12 text-accent border border-accent/30';
    case 'Combined Company and Solution':
      return 'bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
    default:
      return 'bg-amber-500/12 text-amber-500 border border-amber-500/30';
  }
}

export function getStalenessBadgeClass(status?: CiStalenessStatus | string | null): string {
  if (status === 'Requires Update') {
    return 'bg-amber-500/12 text-amber-500 border border-amber-500/30';
  }
  return 'bg-bg-primary text-text-secondary border border-border';
}

export function getValidationBadgeClass(status?: CiValidationStatus | string | null): string {
  switch (status) {
    case 'Verified':
      return 'bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
    case 'Contradicted':
      return 'bg-rose-500/12 text-rose-500 border border-rose-500/30';
    default:
      return 'bg-amber-500/12 text-amber-500 border border-amber-500/30';
  }
}

export function getCompetitorTypeShortLabel(type: CiCompetitorType | string): string {
  switch (type) {
    case 'Direct Competitor':
      return 'Direct';
    case 'Indirect / Substitute Solution':
      return 'Indirect';
    case 'Incumbent Vendor':
      return 'Incumbent';
    case 'Status Quo / No Decision':
      return 'Status Quo';
    case 'Internal / Build-in-House Alternative':
      return 'Build In-House';
    case 'Emerging / Disruptive Entrant':
      return 'Emerging';
    default:
      return type;
  }
}

export function formatCiDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function formatFramingBlock(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => {
        const label = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        const text = Array.isArray(v) ? v.join('; ') : String(v ?? '');
        return text ? `${label}: ${text}` : '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return String(value);
}

export function formatCiConfidenceLabel(confidence?: number | null): string | null {
  if (typeof confidence !== 'number' || !Number.isFinite(confidence)) return null;
  if (confidence > 0 && confidence < 1) {
    return `${Math.round(confidence * 100)}%`;
  }
  const clamped = Math.min(5, Math.max(1, Math.round(confidence)));
  return `${clamped}/5`;
}

export function resolveCiProfileDimension(
  dimensionsProfile: Record<string, unknown> | null | undefined,
  dimKey: string
): {
  summary: string;
  supportedFindings: string[];
  strengths: string[];
  weaknesses: string[];
  informationGaps: string[];
  evidenceClassification: string | null;
  evidenceReferences: string[];
  confidenceLabel: string | null;
} {
  const nestedMap =
    dimensionsProfile?.profile_dimensions &&
    typeof dimensionsProfile.profile_dimensions === 'object'
      ? (dimensionsProfile.profile_dimensions as Record<string, unknown>)
      : null;
  const raw = nestedMap?.[dimKey] ?? dimensionsProfile?.[dimKey];
  if (typeof raw === 'string') {
    return {
      summary: raw,
      supportedFindings: [],
      strengths: [],
      weaknesses: [],
      informationGaps: [],
      evidenceClassification: null,
      evidenceReferences: [],
      confidenceLabel: null
    };
  }
  const entry = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const toStringList = (val: unknown): string[] =>
    Array.isArray(val) ? val.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [];

  const evidenceRefs = toStringList(entry?.evidence_references);
  const legacyEvidenceIds = toStringList(entry?.evidence_ids);
  const gaps = toStringList(entry?.information_gaps);
  const legacyGaps = toStringList(entry?.unknown_gaps);

  return {
    summary: typeof entry?.summary === 'string' ? entry.summary.trim() : '',
    supportedFindings: toStringList(entry?.supported_findings),
    strengths: toStringList(entry?.strengths),
    weaknesses: toStringList(entry?.weaknesses),
    informationGaps: gaps.length > 0 ? gaps : legacyGaps,
    evidenceClassification:
      typeof entry?.evidence_classification === 'string' && entry.evidence_classification.trim()
        ? entry.evidence_classification.trim()
        : null,
    evidenceReferences: evidenceRefs.length > 0 ? evidenceRefs : legacyEvidenceIds,
    confidenceLabel: formatCiConfidenceLabel(
      typeof entry?.confidence === 'number' ? entry.confidence : null
    )
  };
}

export function extractCiEvidenceHygieneAudit(
  metadata: Record<string, unknown> | null | undefined
): {
  recommended_tier: string | null;
  credibility_assessment: number | null;
  contradiction_risk: string | null;
  validation_next_step: string | null;
  evaluated_at: string | null;
} | null {
  const raw =
    metadata?.ai_hygiene_audit && typeof metadata.ai_hygiene_audit === 'object'
      ? (metadata.ai_hygiene_audit as Record<string, unknown>)
      : null;
  if (!raw) return null;
  return {
    recommended_tier:
      typeof raw.recommended_tier === 'string' && raw.recommended_tier.trim()
        ? raw.recommended_tier.trim()
        : null,
    credibility_assessment:
      typeof raw.credibility_assessment === 'number' && Number.isFinite(raw.credibility_assessment)
        ? Math.min(5, Math.max(1, Math.round(raw.credibility_assessment)))
        : null,
    contradiction_risk:
      typeof raw.contradiction_risk === 'string' && raw.contradiction_risk.trim()
        ? raw.contradiction_risk.trim()
        : null,
    validation_next_step:
      typeof raw.validation_next_step === 'string' && raw.validation_next_step.trim()
        ? raw.validation_next_step.trim()
        : null,
    evaluated_at:
      typeof raw.evaluated_at === 'string' && raw.evaluated_at.trim()
        ? raw.evaluated_at.trim()
        : null
  };
}

