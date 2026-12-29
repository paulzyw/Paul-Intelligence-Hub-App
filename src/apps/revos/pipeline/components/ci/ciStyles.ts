import {
  CiCompetitorType,
  CiOverallWorkspaceStatus,
  CiReviewStatus,
  CiStalenessStatus,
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

export function getReviewStatusBadgeClass(status?: CiReviewStatus | string | null): string {
  switch (status) {
    case 'User Approved':
      return 'bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
    case 'User Reviewed':
      return 'bg-sky-500/12 text-sky-500 border border-sky-500/30';
    case 'Requires Review':
      return 'bg-amber-500/12 text-amber-500 border border-amber-500/30';
    default:
      return 'bg-bg-primary text-text-secondary border border-border';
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
