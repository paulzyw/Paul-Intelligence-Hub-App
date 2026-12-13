import React from 'react';
import { AlertCircle, ArrowRight, Layers, Lock, Sparkles, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getRevOSRoleDisplayLabel } from '@/src/lib/roleLabels';

export type LeadQuotaStageType = 'lead' | 'mql' | 'sql' | 'opportunity' | 'pipeline';

export interface LeadQuotaExceededModalProps {
  isOpen: boolean;
  onClose: () => void;
  stage: LeadQuotaStageType;
  currentRole?: string | null;
  used: number;
  limit: number;
  pipelineUsed?: number;
  pipelineLimit?: number;
}

interface TierUpgradeInfo {
  currentTierLabel: string;
  nextTierLabel: string;
  nextTierLeadLimit: number;
  nextTierPipeLimit: number;
  canSelfUpgrade: boolean;
}

function resolveTierUpgradeInfo(role?: string | null): TierUpgradeInfo {
  const norm = String(role || '').toLowerCase();
  if (norm === 'paid_user') {
    return {
      currentTierLabel: 'Professional',
      nextTierLabel: 'Elite',
      nextTierLeadLimit: 100,
      nextTierPipeLimit: 50,
      canSelfUpgrade: true
    };
  }
  if (norm === 'super_paid_user') {
    return {
      currentTierLabel: 'Elite',
      nextTierLabel: 'Enterprise',
      nextTierLeadLimit: 200,
      nextTierPipeLimit: 100,
      canSelfUpgrade: true
    };
  }
  if (norm === 'enterprise_user') {
    return {
      currentTierLabel: 'Enterprise',
      nextTierLabel: 'Custom Enterprise Quota',
      nextTierLeadLimit: 500,
      nextTierPipeLimit: 250,
      canSelfUpgrade: false
    };
  }
  if (norm === 'strategic_partner' || norm === 'revos_admin' || norm === 'super_admin') {
    return {
      currentTierLabel: getRevOSRoleDisplayLabel(role),
      nextTierLabel: 'Custom Quota in RevOS Console',
      nextTierLeadLimit: 500,
      nextTierPipeLimit: 250,
      canSelfUpgrade: false
    };
  }
  // Default: free_user
  return {
    currentTierLabel: 'Free Account',
    nextTierLabel: 'Professional',
    nextTierLeadLimit: 50,
    nextTierPipeLimit: 20,
    canSelfUpgrade: true
  };
}

export const LeadQuotaExceededModal: React.FC<LeadQuotaExceededModalProps> = ({
  isOpen,
  onClose,
  stage,
  currentRole,
  used,
  limit,
  pipelineUsed,
  pipelineLimit
}) => {
  if (!isOpen) return null;

  const info = resolveTierUpgradeInfo(currentRole);

  const stageConfig = {
    lead: {
      badge: 'Lead Intake Stage',
      title: 'Lead Intake Capacity Reached',
      stageName: 'Lead Column',
      nextLimit: info.nextTierLeadLimit,
      actionVerb: 'add new leads',
      archiveAdvice:
        'Alternatively, archive or delete inactive leads from the Leads table to free up capacity for new opportunities.'
    },
    mql: {
      badge: 'MQL Qualification Stage',
      title: 'MQL Sales Handover Quota Reached',
      stageName: 'MQL Column',
      nextLimit: info.nextTierLeadLimit,
      actionVerb: 'transmit sales handovers',
      archiveAdvice:
        'Alternatively, unpromote or archive completed MQL records in the MQL column to create space for this handover.'
    },
    sql: {
      badge: 'SQL Qualification Stage',
      title: 'Sales Qualified Lead (SQL) Capacity Reached',
      stageName: 'SQL Column',
      nextLimit: info.nextTierLeadLimit,
      actionVerb: 'promote high-intent accounts to SQL',
      archiveAdvice:
        'Alternatively, archive converted or stale SQL records to free up allocation for this lead.'
    },
    opportunity: {
      badge: 'Opportunity Stage',
      title: 'Opportunity Stage Capacity Reached',
      stageName: 'Opportunity Column',
      nextLimit: info.nextTierLeadLimit,
      actionVerb: 'promote validated opportunities',
      archiveAdvice:
        'Alternatively, archive closed or duplicate opportunities to make space for this promotion.'
    },
    pipeline: {
      badge: 'Pipeline Assessment Engine',
      title: 'Pipeline Deal Portfolio Full',
      stageName: 'Active Pipeline Deals',
      nextLimit: info.nextTierPipeLimit,
      actionVerb: 'promote deals into Pipeline Assessment',
      archiveAdvice:
        "Alternatively, mark existing active deals as 'Closed Won' or 'Closed Lost' in the Pipeline Canvas to release deal capacity."
    }
  }[stage];

  const effectiveUsed = stage === 'pipeline' && pipelineUsed !== undefined ? pipelineUsed : used;
  const effectiveLimit = stage === 'pipeline' && pipelineLimit !== undefined ? pipelineLimit : limit;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-quota-modal-title"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-amber-500/40 bg-[#16181b] text-slate-100 shadow-2xl p-6 sm:p-7 space-y-5 animate-in zoom-in-95 duration-200">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400 shadow-inner">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
                <AlertCircle className="h-3 w-3" />
                {stageConfig.badge}
              </span>
              <h3 id="lead-quota-modal-title" className="text-lg font-bold text-white mt-1">
                {stageConfig.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quota Metric Card */}
        <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-slate-400 uppercase tracking-wider">
              {stageConfig.stageName} Usage
            </span>
            <span className="font-bold text-amber-400 tabular-nums">
              {effectiveUsed} / {effectiveLimit} Used (100% Full)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-amber-500 w-full transition-all duration-300" />
          </div>
          <p className="text-[11.5px] text-slate-300 leading-relaxed pt-1">
            Your <span className="font-semibold text-white">{info.currentTierLabel}</span> plan
            allows up to <span className="font-semibold text-white">{effectiveLimit}</span>{' '}
            {stage === 'pipeline' ? 'active deals' : 'records in this stage'}.
          </p>
        </div>

        {/* Suggestion 1: Upgrade to Higher Tier */}
        <div className="rounded-xl border border-accent/40 bg-accent/5 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-accent">
            <Sparkles className="h-4 w-4" />
            <span>Recommended: Upgrade to {info.nextTierLabel}</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Upgrade your account to{' '}
            <span className="font-bold text-white">{info.nextTierLabel}</span> to scale your
            allowance up to{' '}
            <span className="font-bold text-accent tabular-nums">
              {stageConfig.nextLimit}{' '}
              {stage === 'pipeline' ? 'active deals' : 'leads per column'}
            </span>{' '}
            and unlock higher AI reasoning credits, RPM, and RPD.
          </p>
        </div>

        {/* Suggestion 2: Archive or delete to free up space */}
        <div className="rounded-xl border border-slate-700/70 bg-slate-800/40 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Trash2 className="h-3.5 w-3.5 text-slate-400" />
            <span>Alternative: Free Up Allocation</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {stageConfig.archiveAdvice}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-bold transition-colors cursor-pointer"
          >
            Review &amp; Archive Records
          </button>

          <Link
            to="/product/revos/settings"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer shadow-md shadow-accent/20"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Upgrade to {info.nextTierLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
};
