import React from 'react';
import { FolderArchive, LayoutGrid, MessageSquare } from 'lucide-react';
import {
  VE_PHASES,
  type VEWorkflowStepRecord,
  type VEWorkspaceSection
} from '../types';
import { getWorkflowStatusMeta } from './VEStatusLabel';

export interface VEWorkflowRailProps {
  workflowSteps: VEWorkflowStepRecord[];
  activeSection: VEWorkspaceSection;
  onSelectSection: (section: VEWorkspaceSection) => void;
  classificationStatus: string;
  evidenceCount?: number;
  completedWorkshopsCount?: number;
}

export const VEWorkflowRail: React.FC<VEWorkflowRailProps> = ({
  workflowSteps,
  activeSection,
  onSelectSection,
  classificationStatus,
  evidenceCount = 0,
  completedWorkshopsCount = 0
}) => {
  const completedCount = workflowSteps.filter((s) => s.workflow_status === 'completed').length;
  const totalCount = workflowSteps.length || 14;
  const pct = Math.round((completedCount / totalCount) * 100);

  return (
    <aside
      aria-label="Value Engineering 14-Step Workflow"
      className="w-full lg:w-[272px] shrink-0 rounded-2xl border border-border bg-bg-surface overflow-hidden self-start"
    >
      <div className="p-4 border-b border-border space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-mono font-bold uppercase tracking-wider text-text-secondary">
            14-Step Lifecycle
          </span>
          <span className="font-mono font-bold text-text-primary tabular-nums">
            {completedCount}/{totalCount} ({pct}%)
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-bg-primary overflow-hidden">
          <div
            className="h-full bg-accent transition-all duration-300"
            style={{ width: `${Math.max(4, pct)}%` }}
          />
        </div>
        <button
          type="button"
          onClick={() => onSelectSection('overview')}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            activeSection === 'overview'
              ? 'bg-accent text-black font-bold'
              : 'bg-bg-primary text-text-primary hover:border-accent/40 border border-transparent'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
            <span>Project Overview</span>
          </span>
          <span className="text-[10px] font-mono uppercase">
            {classificationStatus === 'confirmed' ? 'Ready' : 'Setup'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSection('workshops')}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            activeSection === 'workshops'
              ? 'bg-accent text-black font-bold'
              : 'bg-bg-primary text-text-primary hover:border-accent/40 border border-transparent'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
            <span>Discovery Workshops</span>
          </span>
          <span className="text-[10px] font-mono uppercase tabular-nums">
            {completedWorkshopsCount}/6
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSection('evidence')}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            activeSection === 'evidence'
              ? 'bg-accent text-black font-bold'
              : 'bg-bg-primary text-text-primary hover:border-accent/40 border border-transparent'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <FolderArchive className="h-3.5 w-3.5 shrink-0" />
            <span>Evidence Repository</span>
          </span>
          <span className="text-[10px] font-mono uppercase tabular-nums">
            {evidenceCount}
          </span>
        </button>
      </div>

      <div className="divide-y divide-border max-h-[68vh] overflow-y-auto custom-scrollbar-vertical">
        {VE_PHASES.map((phase) => {
          const steps = workflowSteps
            .filter((s) => s.workflow_phase_id === phase.id)
            .sort((a, b) => a.step_number - b.step_number);

          return (
            <div key={phase.id} className="p-3 space-y-1.5">
              <div className="px-1.5 flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-accent">
                  {phase.shortLabel}
                </span>
                <span className="text-[10px] font-mono text-text-secondary tabular-nums">
                  {phase.stepRange}
                </span>
              </div>
              <div className="px-1.5 text-[11px] font-semibold text-text-primary leading-snug pb-1">
                {phase.title}
              </div>

              <div className="space-y-1">
                {steps.map((step) => {
                  const sectionKey = `step_${step.step_number}` as VEWorkspaceSection;
                  const active = activeSection === sectionKey;
                  const meta = getWorkflowStatusMeta(step.workflow_status);
                  const StatusIcon = meta.Icon;

                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => onSelectSection(sectionKey)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start gap-2 cursor-pointer ${
                        active
                          ? 'bg-accent/15 border border-accent/40 text-text-primary'
                          : 'hover:bg-bg-primary/70 text-text-secondary hover:text-text-primary border border-transparent'
                      }`}
                    >
                      <StatusIcon
                        className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                          step.workflow_status === 'completed'
                            ? 'text-emerald-500'
                            : active || step.workflow_status === 'ai_analysis_available'
                              ? 'text-accent'
                              : step.workflow_status === 'requires_review'
                                ? 'text-amber-500'
                                : 'text-text-secondary'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold leading-tight text-text-primary">
                          <span className="font-mono tabular-nums text-text-secondary mr-1">
                            {String(step.step_number).padStart(2, '0')}.
                          </span>
                          {step.step_name}
                        </div>
                        <div className="text-[10px] text-text-secondary mt-0.5">
                          {meta.label}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
