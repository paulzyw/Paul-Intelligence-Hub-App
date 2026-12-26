import React from 'react';
import {
  CheckCircle2,
  Clock,
  FileEdit,
  AlertTriangle,
  XCircle,
  Globe,
  Archive,
  History,
  Ban,
  ShieldCheck
} from 'lucide-react';
import type {
  PmsReconciliationStatus,
  PmsValidationStatus,
  PmsVersionStatus
} from '../../services/pmsAdminService';

const VERSION_STATUS_META: Record<
  PmsVersionStatus,
  { label: string; className: string; Icon: React.FC<{ size?: number; className?: string }> }
> = {
  DRAFT: {
    label: 'Draft',
    className: 'border-slate-500/30 bg-slate-500/10 text-text-secondary',
    Icon: FileEdit
  },
  VALIDATED: {
    label: 'Validated',
    className: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400',
    Icon: ShieldCheck
  },
  APPROVED: {
    label: 'Approved',
    className: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    Icon: CheckCircle2
  },
  SCHEDULED: {
    label: 'Scheduled',
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
    Icon: Clock
  },
  PUBLISHED: {
    label: 'Published Live',
    className: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    Icon: Globe
  },
  SUPERSEDED: {
    label: 'Superseded',
    className: 'border-border bg-bg-primary text-text-secondary',
    Icon: History
  },
  WITHDRAWN: {
    label: 'Withdrawn',
    className: 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400',
    Icon: Ban
  },
  ARCHIVED: {
    label: 'Archived',
    className: 'border-border bg-bg-primary text-text-secondary opacity-80',
    Icon: Archive
  }
};

export const PmsVersionStatusBadge: React.FC<{ status: PmsVersionStatus | string }> = ({ status }) => {
  const meta = VERSION_STATUS_META[status as PmsVersionStatus] || {
    label: String(status),
    className: 'border-border bg-bg-primary text-text-secondary',
    Icon: FileEdit
  };
  const { Icon } = meta;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${meta.className}`}
    >
      <Icon size={12} className="shrink-0" />
      <span>{meta.label}</span>
    </span>
  );
};

export const PmsValidationStatusBadge: React.FC<{ status: PmsValidationStatus | string }> = ({ status }) => {
  if (status === 'PASSED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold whitespace-nowrap">
        <CheckCircle2 size={12} />
        <span>Validation Passed</span>
      </span>
    );
  }
  if (status === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold whitespace-nowrap">
        <XCircle size={12} />
        <span>Validation Failed</span>
      </span>
    );
  }
  if (status === 'STALE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] font-semibold whitespace-nowrap">
        <AlertTriangle size={12} />
        <span>Stale — Revalidate</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-border bg-bg-primary text-text-secondary text-[11px] font-semibold whitespace-nowrap">
      <Clock size={12} />
      <span>Not Validated</span>
    </span>
  );
};

export const PmsReconciliationStatusBadge: React.FC<{ status: PmsReconciliationStatus | string }> = ({
  status
}) => {
  if (status === 'RECONCILED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold whitespace-nowrap">
        <CheckCircle2 size={12} />
        <span>Synchronized</span>
      </span>
    );
  }
  if (status === 'DISCREPANCIES') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] font-semibold whitespace-nowrap">
        <AlertTriangle size={12} />
        <span>Discrepancies Found</span>
      </span>
    );
  }
  if (status === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold whitespace-nowrap">
        <XCircle size={12} />
        <span>Sync Failed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-border bg-bg-primary text-text-secondary text-[11px] font-semibold whitespace-nowrap">
      <Clock size={12} />
      <span>Sync Pending</span>
    </span>
  );
};

export const formatPmsTimestamp = (iso?: string | null): string => {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(iso));
  } catch {
    return String(iso);
  }
};
