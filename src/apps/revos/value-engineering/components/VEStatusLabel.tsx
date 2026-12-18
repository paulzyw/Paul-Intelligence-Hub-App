import React from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import type {
  VEClassificationStatus,
  VEProjectHealth,
  VEWorkflowStatus
} from '../types';

export function getWorkflowStatusMeta(status: string): {
  label: string;
  toneClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (status as VEWorkflowStatus) {
    case 'completed':
      return {
        label: 'Completed',
        toneClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
        Icon: CheckCircle2
      };
    case 'ready':
      return {
        label: 'Ready',
        toneClass: 'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/30',
        Icon: CheckCircle2
      };
    case 'ai_analysis_available':
      return {
        label: 'AI Analysis Available',
        toneClass: 'text-accent bg-accent/10 border-accent/30',
        Icon: Sparkles
      };
    case 'in_progress':
      return {
        label: 'In Progress',
        toneClass: 'text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/30',
        Icon: Clock
      };
    case 'requires_review':
    case 'revisit_required':
      return {
        label: status === 'revisit_required' ? 'Revisit Required' : 'Requires Review',
        toneClass: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
        Icon: AlertTriangle
      };
    case 'requires_additional_evidence':
      return {
        label: 'Needs Evidence',
        toneClass: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
        Icon: Eye
      };
    case 'archived':
      return {
        label: 'Archived',
        toneClass: 'text-text-secondary bg-bg-primary border-border',
        Icon: Archive
      };
    case 'not_applicable':
      return {
        label: 'Not Applicable',
        toneClass: 'text-text-secondary bg-bg-primary border-border',
        Icon: Circle
      };
    default:
      return {
        label: 'Not Started',
        toneClass: 'text-text-secondary bg-bg-primary border-border',
        Icon: Circle
      };
  }
}

export function getClassificationStatusMeta(status: string): {
  label: string;
  toneClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (status as VEClassificationStatus) {
    case 'confirmed':
      return {
        label: 'Confirmed (4/4)',
        toneClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
        Icon: CheckCircle2
      };
    case 'partial':
      return {
        label: 'Partial',
        toneClass: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
        Icon: Clock
      };
    default:
      return {
        label: 'Incomplete',
        toneClass: 'text-text-secondary bg-bg-primary border-border',
        Icon: AlertTriangle
      };
  }
}

export function getProjectHealthMeta(health: string): {
  label: string;
  toneClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (health as VEProjectHealth) {
    case 'completed':
      return {
        label: 'Completed',
        toneClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
        Icon: CheckCircle2
      };
    case 'attention_required':
      return {
        label: 'Attention Required',
        toneClass: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
        Icon: AlertTriangle
      };
    case 'blocked':
      return {
        label: 'Blocked',
        toneClass: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
        Icon: ShieldAlert
      };
    default:
      return {
        label: 'On Track',
        toneClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
        Icon: CheckCircle2
      };
  }
}

export const VEStatusTag: React.FC<{
  label: string;
  toneClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = ({ label, toneClass, Icon }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap shrink-0 ${toneClass}`}
  >
    <Icon className="h-3 w-3 shrink-0" />
    <span>{label}</span>
  </span>
);
