import React, { useEffect, useMemo, useState } from 'react';
import { FolderArchive, LayoutGrid, MessageSquare } from 'lucide-react';
import {
  VE_PHASES,
  type VEPhaseId,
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

const getStepPhaseId = (
  workflowSteps: VEWorkflowStepRecord[],
  section: VEWorkspaceSection
): VEPhaseId | null => {
  if (!section.startsWith('step_')) return null;
  const num = Number(section.replace('step_', ''));
  if (!Number.isFinite(num)) return null;
  const found = workflowSteps.find((s) => s.step_number === num);
  if (found?.workflow_phase_id) return found.workflow_phase_id;
  if (num <= 2) return 'PHASE_1';
  if (num <= 8) return 'PHASE_2';
  if (num <= 11) return 'PHASE_3';
  return 'PHASE_4';
};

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

  const initialPhase = useMemo<VEPhaseId>(() => {
    const activePhase = getStepPhaseId(workflowSteps, activeSection);
    if (activePhase) return activePhase;
    const firstPending = [...workflowSteps]
      .sort((a, b) => a.step_number - b.step_number)
      .find((s) => s.workflow_status !== 'completed');
    return firstPending?.workflow_phase_id || 'PHASE_1';
  }, [workflowSteps, activeSection]);

  const [selectedPhaseId, setSelectedPhaseId] = useState<VEPhaseId>(initialPhase);

  useEffect(() => {
    const stepPhase = getStepPhaseId(workflowSteps, activeSection);
    if (stepPhase) {
      setSelectedPhaseId(stepPhase);
    }
  }, [workflowSteps, activeSection]);

  const selectedPhaseSteps = useMemo(
    () =>
      workflowSteps
        .filter((s) => s.workflow_phase_id === selectedPhaseId)
        .sort((a, b) => a.step_number - b.step_number),
    [workflowSteps, selectedPhaseId]
  );

  const activeStepPhaseId = getStepPhaseId(workflowSteps, activeSection);

  const stepGridColsClass =
    selectedPhaseSteps.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : selectedPhaseSteps.length <= 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6';

  return (
    <nav
      aria-label="Value Engineering 14-Step Workflow"
      className="w-full rounded-2xl border border-border bg-bg-surface overflow-hidden divide-y divide-border"
    >
      {/* Tier 1: Workspace Quick Views & 14-Step Lifecycle Progress */}
      <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:pb-0">
          <button
            type="button"
            onClick={() => onSelectSection('overview')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'overview'
                ? 'bg-accent text-black font-bold'
                : 'bg-bg-primary text-text-primary hover:border-accent/40 border border-transparent'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
            <span>Project Overview</span>
            <span
              className={`text-[10px] font-mono uppercase tabular-nums ${
                activeSection === 'overview' ? 'text-black/80' : 'text-text-secondary'
              }`}
            >
              {classificationStatus === 'confirmed' ? 'Ready' : 'Setup'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('workshops')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'workshops'
                ? 'bg-accent text-black font-bold'
                : 'bg-bg-primary text-text-primary hover:border-accent/40 border border-transparent'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
            <span>Discovery Workshops</span>
            <span
              className={`text-[10px] font-mono uppercase tabular-nums ${
                activeSection === 'workshops' ? 'text-black/80' : 'text-text-secondary'
              }`}
            >
              {completedWorkshopsCount}/6
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('evidence')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'evidence'
                ? 'bg-accent text-black font-bold'
                : 'bg-bg-primary text-text-primary hover:border-accent/40 border border-transparent'
            }`}
          >
            <FolderArchive className="h-3.5 w-3.5 shrink-0" />
            <span>Evidence Repository</span>
            <span
              className={`text-[10px] font-mono uppercase tabular-nums ${
                activeSection === 'evidence' ? 'text-black/80' : 'text-text-secondary'
              }`}
            >
              {evidenceCount}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs whitespace-nowrap">
            <span className="font-mono font-bold uppercase tracking-wider text-text-secondary">
              14-Step Lifecycle
            </span>
            <span className="font-mono font-bold text-text-primary tabular-nums">
              {completedCount}/{totalCount} ({pct}%)
            </span>
          </div>
          <div className="w-28 sm:w-36 h-1.5 rounded-full bg-bg-primary overflow-hidden shrink-0">
            <div
              className="h-full bg-accent transition-all duration-300"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Tier 2: 4-Phase Horizontal Switcher */}
      <div
        role="tablist"
        aria-label="Value Engineering Phases"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border bg-bg-primary/40"
      >
        {VE_PHASES.map((phase) => {
          const phaseSteps = workflowSteps.filter((s) => s.workflow_phase_id === phase.id);
          const phaseCompleted = phaseSteps.filter((s) => s.workflow_status === 'completed').length;
          const isSelected = selectedPhaseId === phase.id;
          const containsActiveStep = activeStepPhaseId === phase.id;

          return (
            <button
              key={phase.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedPhaseId(phase.id)}
              className={`px-3.5 py-2.5 text-left transition-colors cursor-pointer relative ${
                isSelected
                  ? 'bg-bg-surface text-text-primary'
                  : 'hover:bg-bg-surface/60 text-text-secondary hover:text-text-primary'
              }`}
            >
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-accent"
                />
              )}
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                <span
                  className={`font-bold uppercase tracking-wider ${
                    isSelected || containsActiveStep ? 'text-accent' : 'text-text-secondary'
                  }`}
                >
                  {phase.shortLabel} · {phase.stepRange}
                </span>
                <span className="tabular-nums font-semibold text-text-secondary">
                  {phaseCompleted}/{phaseSteps.length}
                </span>
              </div>
              <div className="text-[11px] font-semibold leading-snug text-text-primary truncate mt-0.5">
                {phase.title}
              </div>
            </button>
          );
        })}
      </div>

      {/* Tier 3: Horizontal Step Tabs for Active/Selected Phase */}
      <div className={`p-2.5 grid ${stepGridColsClass} gap-2 bg-bg-surface`}>
        {selectedPhaseSteps.map((step) => {
          const sectionKey = `step_${step.step_number}` as VEWorkspaceSection;
          const active = activeSection === sectionKey;
          const meta = getWorkflowStatusMeta(step.workflow_status);
          const StatusIcon = meta.Icon;

          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelectSection(sectionKey)}
              className={`w-full text-left px-3 py-2 rounded-xl border transition-colors flex items-start gap-2 cursor-pointer ${
                active
                  ? 'bg-accent/15 border-accent/45 text-text-primary'
                  : 'bg-bg-primary/50 hover:bg-bg-primary border-border/70 hover:border-accent/35 text-text-secondary hover:text-text-primary'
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
                <div className="text-[11px] font-semibold leading-tight text-text-primary line-clamp-2">
                  <span className="font-mono tabular-nums text-text-secondary mr-1">
                    {String(step.step_number).padStart(2, '0')}.
                  </span>
                  {step.step_name}
                </div>
                <div className="text-[10px] text-text-secondary mt-0.5 truncate">
                  {meta.label}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
