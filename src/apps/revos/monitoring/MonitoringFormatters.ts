import type { MonitoringRiskBand } from '../services/entitlementMonitoringService';

export const formatCompactNumber = (value: number | null | undefined): string => {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString();
};

export const formatCredits = (value: number | null | undefined): string => {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString(undefined, {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
};

export const formatUsd = (value: number | null | undefined, maxDecimals = 4): string => {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDecimals
  }).format(n);
};

export const formatBytes = (bytes: number | null | undefined): string => {
  const b = Math.max(0, Number(bytes || 0));
  if (b === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  const val = b / Math.pow(1024, idx);
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
};

export const formatPtDateTime = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  try {
    return `${new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(dt)} PT`;
  } catch {
    return dt.toISOString();
  }
};

export const getRiskMeta = (
  band: MonitoringRiskBand
): { label: string; textClass: string; barClass: string; borderClass: string } => {
  switch (band) {
    case 'exhausted':
      return {
        label: 'At Cap (100%+)',
        textClass: 'text-rose-500',
        barClass: 'bg-rose-500',
        borderClass: 'border-rose-500/40'
      };
    case 'critical':
      return {
        label: 'Critical (>=90%)',
        textClass: 'text-orange-500',
        barClass: 'bg-orange-500',
        borderClass: 'border-orange-500/40'
      };
    case 'warning':
      return {
        label: 'Warning (>=80%)',
        textClass: 'text-amber-500',
        barClass: 'bg-amber-500',
        borderClass: 'border-amber-500/40'
      };
    case 'unlimited':
      return {
        label: 'Unbounded',
        textClass: 'text-text-secondary',
        barClass: 'bg-text-secondary',
        borderClass: 'border-border'
      };
    default:
      return {
        label: 'Nominal',
        textClass: 'text-emerald-500',
        barClass: 'bg-emerald-500',
        borderClass: 'border-emerald-500/40'
      };
  }
};

export const ENGINE_LABELS: Record<string, string> = {
  'gtmos-api': 'GTMOS Strategy Engine',
  'lead-qualification': 'Lead Qualification',
  'pipeline-assessment': 'Pipeline Assessment',
  'revenue-intelligence': 'Revenue Intelligence',
  'value-engineering': 'Value Engineering'
};

export const RESOURCE_LABELS: Record<string, string> = {
  gtmos_campaign: 'GTMOS Campaign',
  lead_record: 'Lead Record',
  pipeline_opportunity: 'Pipeline Opportunity',
  ve_business_case: 'VE Business Case'
};
