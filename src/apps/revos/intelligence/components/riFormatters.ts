import type {
  RIAnalyticalReadinessStatus,
  RIConfidenceLevel,
  RICurrencyTotal,
  RIDomainId,
  RIMaturityLevel,
  RIPriority,
  RIRecommendationDecisionStatus,
  RIActionStatus
} from '../types/revenueIntelligence.types';

export const DOMAIN_LABELS: Record<RIDomainId | 'summary', string> = {
  summary: 'Executive',
  strategic: 'Strategic (GTMOS)',
  qualification: 'Qualification (MQL / SQL / OQ)',
  pipeline: 'Pipeline Assessment',
  outcomes: 'Win / Loss Outcomes',
  cross_engine: 'Cross-Engine Lineage'
};

export function formatCurrencyAmount(value: number, currency: string): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  const code = currency && currency !== 'UNSPECIFIED' ? currency : 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0
    }).format(safeVal);
  } catch {
    return `${code} ${Math.round(safeVal).toLocaleString('en-US')}`;
  }
}

export function formatCurrencyTotalsList(
  totals: RICurrencyTotal[] | undefined,
  mode: 'open' | 'won' | 'lost'
): string {
  if (!totals || totals.length === 0) return 'No value data';
  const filtered = totals.filter((item) =>
    mode === 'open'
      ? item.open_count > 0 || item.open_value > 0
      : mode === 'won'
        ? item.closed_won_count > 0 || item.closed_won_value > 0
        : item.closed_lost_count > 0 || item.closed_lost_value > 0
  );
  if (filtered.length === 0) return mode === 'open' ? '$0' : 'None';
  return filtered
    .map((item) => {
      const amount =
        mode === 'open'
          ? item.open_value
          : mode === 'won'
            ? item.closed_won_value
            : item.closed_lost_value;
      return formatCurrencyAmount(amount, item.currency);
    })
    .join(' + ');
}

export function formatPct(value: number | null | undefined, fallback = 'N/A'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return `${Math.round(value)}%`;
}

export function formatDays(value: number | null | undefined, fallback = 'N/A'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return `${Math.round(value)}d`;
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function getMaturityToneClass(level?: RIMaturityLevel): string {
  switch (level) {
    case 'Mature':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'Established':
      return 'text-sky-600 dark:text-sky-400';
    case 'Developing':
      return 'text-amber-600 dark:text-amber-400';
    default:
      return 'text-rose-600 dark:text-rose-400';
  }
}

export function getReadinessLabel(status: RIAnalyticalReadinessStatus): string {
  switch (status) {
    case 'ready':
      return 'Ready';
    case 'ready_with_limitations':
      return 'Ready (With Limitations)';
    case 'limited':
      return 'Limited';
    case 'insufficient_data':
      return 'Insufficient Data';
    case 'not_applicable':
      return 'Not Selected';
  }
}

export function getReadinessToneClass(status: RIAnalyticalReadinessStatus): string {
  switch (status) {
    case 'ready':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'ready_with_limitations':
      return 'text-sky-600 dark:text-sky-400';
    case 'limited':
      return 'text-amber-600 dark:text-amber-400';
    case 'insufficient_data':
      return 'text-rose-600 dark:text-rose-400';
    case 'not_applicable':
      return 'text-text-secondary';
  }
}

export function getConfidenceToneClass(confidence: RIConfidenceLevel): string {
  switch (confidence) {
    case 'High':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'Moderate':
      return 'text-amber-600 dark:text-amber-400';
    case 'Low':
      return 'text-rose-600 dark:text-rose-400';
    default:
      return 'text-text-secondary';
  }
}

export function getPriorityToneClass(priority: RIPriority): string {
  switch (priority) {
    case 'Critical':
      return 'text-rose-600 dark:text-rose-400';
    case 'High':
      return 'text-amber-600 dark:text-amber-400';
    case 'Medium':
      return 'text-sky-600 dark:text-sky-400';
    case 'Low':
      return 'text-text-secondary';
  }
}

export function getDecisionToneClass(status: RIRecommendationDecisionStatus): string {
  switch (status) {
    case 'Accepted':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'Modified':
      return 'text-sky-600 dark:text-sky-400';
    case 'Rejected':
      return 'text-rose-600 dark:text-rose-400';
    default:
      return 'text-amber-600 dark:text-amber-400';
  }
}

export function getActionStatusToneClass(status: RIActionStatus): string {
  switch (status) {
    case 'Completed':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'In Progress':
      return 'text-sky-600 dark:text-sky-400';
    case 'Blocked':
      return 'text-rose-600 dark:text-rose-400';
    case 'Cancelled':
      return 'text-text-secondary';
    default:
      return 'text-amber-600 dark:text-amber-400';
  }
}
