import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  RefreshCw,
  Calendar,
  User,
  TrendingUp
} from 'lucide-react';
import {
  PipelineStrategy,
  PipelineAction,
  PipelineEvidence,
  TOWSType
} from '../../types/pipeline';
import { PipelineDataService } from '../services/PipelineDataService';
import {
  classifyActionBciAttribution,
  classifyTowsBciAttribution,
  ResolvedAssessmentBciState
} from './bci/bciAttribution';
import { BciAttributionInline } from './bci/BciAttributionInline';
import {
  resolveRecordCiAttribution,
  ResolvedAssessmentCiState
} from './ci/ciAttribution';
import { CiSourceAttributionChip } from './ci/CiAttributionBadge';

export interface TOWSStrategyCanvasProps {
  strategies: PipelineStrategy[];
  actions: PipelineAction[];
  evidence?: PipelineEvidence[];
  bciState?: ResolvedAssessmentBciState | null;
  ciState?: ResolvedAssessmentCiState | null;
  onStrategyUpdated?: (updated: PipelineStrategy) => void;
  onActionUpdated?: (updated: PipelineAction) => void;
}

const TOWS_QUADRANTS: Array<{
  type: TOWSType;
  label: string;
  subtitle: string;
  accentText: string;
}> = [
  {
    type: 'SO',
    label: 'SO · Strengths × Opportunities',
    subtitle: 'Offensive growth plays leveraging verified strengths to accelerate close',
    accentText: 'text-emerald-400'
  },
  {
    type: 'WO',
    label: 'WO · Weaknesses × Opportunities',
    subtitle: 'Turnaround plays closing critical gaps to unlock urgent business drivers',
    accentText: 'text-sky-400'
  },
  {
    type: 'ST',
    label: 'ST · Strengths × Threats',
    subtitle: 'Defensive differentiation neutralizing competitors and procurement resistance',
    accentText: 'text-amber-400'
  },
  {
    type: 'WT',
    label: 'WT · Weaknesses × Threats',
    subtitle: 'Contingency & de-risking plays preventing stall or deal loss',
    accentText: 'text-red-400'
  }
];

type ActionStatus = PipelineAction['action_status'];

const ACTION_STATUS_ORDER: ActionStatus[] = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
  'BLOCKED',
  'CANCELLED'
];

const ACTION_STATUS_META: Record<
  ActionStatus,
  {
    codeLabel: string;
    filterLabel: string;
    buttonClass: string;
    optionClass: string;
    dotClass: string;
    textDecoration?: string;
  }
> = {
  NOT_STARTED: {
    codeLabel: 'NOT_STARTED',
    filterLabel: 'Not Started',
    buttonClass: 'bg-slate-500/15 border-slate-500/35 text-slate-600 dark:text-slate-300',
    optionClass: 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10',
    dotClass: 'bg-slate-400'
  },
  IN_PROGRESS: {
    codeLabel: 'IN_PROGRESS',
    filterLabel: 'In Progress',
    buttonClass: 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-400',
    optionClass: 'text-sky-600 dark:text-sky-400 hover:bg-sky-500/10',
    dotClass: 'bg-sky-400'
  },
  COMPLETED: {
    codeLabel: 'COMPLETED',
    filterLabel: 'Completed',
    buttonClass: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400',
    optionClass: 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10',
    dotClass: 'bg-emerald-400'
  },
  BLOCKED: {
    codeLabel: 'BLOCKED',
    filterLabel: 'Blocked',
    buttonClass: 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400',
    optionClass: 'text-red-600 dark:text-red-400 hover:bg-red-500/10',
    dotClass: 'bg-red-400'
  },
  CANCELLED: {
    codeLabel: 'CANCELLED',
    filterLabel: 'Cancelled',
    buttonClass: 'bg-zinc-500/15 border-zinc-500/35 text-zinc-500 dark:text-zinc-400',
    optionClass: 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-500/10',
    dotClass: 'bg-zinc-400',
    textDecoration: 'line-through'
  }
};

export const TOWSStrategyCanvas: React.FC<TOWSStrategyCanvasProps> = ({
  strategies,
  actions,
  evidence = [],
  bciState = null,
  ciState = null,
  onStrategyUpdated,
  onActionUpdated
}) => {
  const [savingStrategyId, setSavingStrategyId] = useState<string | null>(null);
  const [savingActionId, setSavingActionId] = useState<string | null>(null);
  const [actionStatusFilter, setActionStatusFilter] = useState<'ALL' | ActionStatus>('ALL');
  const [openFilterMenu, setOpenFilterMenu] = useState<boolean>(false);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const filterMenuRef = useRef<HTMLDivElement>(null);
  const actionMenuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openFilterMenu && !openActionMenuId) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (openFilterMenu && filterMenuRef.current && !filterMenuRef.current.contains(target)) {
        setOpenFilterMenu(false);
      }
      if (
        openActionMenuId &&
        actionMenuContainerRef.current &&
        !actionMenuContainerRef.current.contains(target)
      ) {
        setOpenActionMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenFilterMenu(false);
        setOpenActionMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openFilterMenu, openActionMenuId]);

  const handleStrategyStatus = async (
    strat: PipelineStrategy,
    status: PipelineStrategy['strategy_status']
  ) => {
    setSavingStrategyId(strat.strategy_instance_id);
    setFeedback(null);
    const ok = await PipelineDataService.updateStrategyStatus(strat.strategy_instance_id, status);
    setSavingStrategyId(null);
    if (ok && onStrategyUpdated) {
      onStrategyUpdated({ ...strat, strategy_status: status });
      setFeedback(`Strategy ${strat.strategy_id} marked as ${status}.`);
    }
  };

  const handleActionStatus = async (
    action: PipelineAction,
    status: PipelineAction['action_status']
  ) => {
    setSavingActionId(action.action_id);
    setFeedback(null);
    const notes = noteDrafts[action.action_id] ?? action.completion_notes ?? '';
    const ok = await PipelineDataService.updateActionStatus(action.action_id, status, notes);
    setSavingActionId(null);
    if (ok && onActionUpdated) {
      onActionUpdated({ ...action, action_status: status, completion_notes: notes });
      setFeedback(`Action "${action.action_description.slice(0, 40)}..." updated to ${status}.`);
    }
  };

  const filteredActions = useMemo(() => {
    if (actionStatusFilter === 'ALL') return actions;
    return actions.filter((a) => a.action_status === actionStatusFilter);
  }, [actions, actionStatusFilter]);

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="px-4 py-2.5 bg-bg-surface border border-emerald-500/40 rounded-xl text-xs text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* 2x2 TOWS Strategic Combination Canvas */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Compass className="h-4 w-4 text-accent" />
              <span>TOWS Winning Strategy Matrix ({strategies.length} Strategies)</span>
            </h3>
            <p className="text-xs text-text-secondary">
              Grounded combinations of active 16 SWOT factors with directional winability impact and owner commitment.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {TOWS_QUADRANTS.map((quad) => {
            const quadStrategies = strategies.filter(
              (s) => s.strategy_type === quad.type || s.tows_category === quad.type
            );
            return (
              <div
                key={quad.type}
                className="bg-bg-surface border border-border rounded-2xl p-5 flex flex-col gap-3.5"
              >
                <div className="pb-3 border-b border-border/60">
                  <div className={`text-sm font-bold ${quad.accentText}`}>
                    {quad.label} ({quadStrategies.length})
                  </div>
                  <p className="text-[11px] text-text-secondary mt-0.5">{quad.subtitle}</p>
                </div>

                {quadStrategies.length === 0 ? (
                  <div className="py-6 text-center text-xs text-text-secondary">
                    No {quad.type} strategies generated for the current evidence profile.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {quadStrategies.map((strat) => {
                      const isSaving = savingStrategyId === strat.strategy_instance_id;
                      return (
                        <div
                          key={strat.strategy_instance_id}
                          className="p-4 bg-bg-primary border border-border/70 rounded-xl space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 text-[11px] font-mono text-text-secondary">
                                <span className="text-accent font-semibold">{strat.strategy_id}</span>
                                <span aria-hidden="true">·</span>
                                <span>Priority: {strat.priority}</span>
                                <span aria-hidden="true">·</span>
                                <span>Feasibility: {strat.feasibility}</span>
                              </div>
                              <h4 className="text-sm font-bold text-text-primary leading-snug">
                                {strat.strategic_objective}
                              </h4>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <select
                                value={strat.strategy_status}
                                disabled={isSaving}
                                onChange={(e) =>
                                  handleStrategyStatus(
                                    strat,
                                    e.target.value as PipelineStrategy['strategy_status']
                                  )
                                }
                                className="px-2.5 py-1 bg-bg-surface border border-border rounded-lg text-[11px] font-mono font-semibold text-text-primary focus:outline-none focus:border-accent cursor-pointer"
                              >
                                <option value="PROPOSED">PROPOSED</option>
                                <option value="APPROVED">APPROVED</option>
                                <option value="IN_PROGRESS">IN_PROGRESS</option>
                                <option value="COMPLETED">COMPLETED</option>
                                <option value="SUPERSEDED">SUPERSEDED</option>
                              </select>
                              {isSaving && <RefreshCw className="h-3 w-3 text-accent animate-spin" />}
                            </div>
                          </div>

                          <p className="text-xs text-text-secondary leading-relaxed">
                            {strat.strategic_rationale}
                          </p>

                          {bciState?.bciActive && (
                            <BciAttributionInline
                              attribution={classifyTowsBciAttribution(strat, bciState, evidence)}
                              compact
                            />
                          )}

                          {(() => {
                            const ciLabel = resolveRecordCiAttribution(
                              strat,
                              Boolean(ciState?.ciActive)
                            );
                            return ciLabel ? (
                              <div className="pt-0.5">
                                <CiSourceAttributionChip label={ciLabel} />
                              </div>
                            ) : null;
                          })()}

                          <div className="pt-2 border-t border-border/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary">
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <TrendingUp className="h-3 w-3" />
                              Impact: {strat.expected_impact}
                            </span>
                            {(strat.supporting_swot_factor_ids || []).length > 0 && (
                              <span className="font-mono truncate max-w-[220px]">
                                SWOT: {(strat.supporting_swot_factor_ids || []).join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Priority Action Execution Tracker */}
      <div className="bg-bg-surface border border-border rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
          <div>
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-accent" />
              <span>Priority Action Execution Plan ({actions.length})</span>
            </h3>
            <p className="text-xs text-text-secondary">
              Track tactical deal execution milestones and completion notes before triggering reassessment.
            </p>
          </div>

          <div className="relative self-start sm:self-auto" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => setOpenFilterMenu((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={openFilterMenu}
              aria-label="Filter Priority Action Execution Plan by status"
              className={`inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold focus:outline-none focus:border-accent cursor-pointer transition-colors min-w-[158px] ${
                actionStatusFilter === 'ALL'
                  ? 'bg-bg-primary border-border text-text-primary hover:border-text-secondary/40'
                  : ACTION_STATUS_META[actionStatusFilter].buttonClass
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {actionStatusFilter !== 'ALL' && (
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${ACTION_STATUS_META[actionStatusFilter].dotClass}`}
                  />
                )}
                <span
                  className={
                    actionStatusFilter !== 'ALL'
                      ? ACTION_STATUS_META[actionStatusFilter].textDecoration || ''
                      : ''
                  }
                >
                  {actionStatusFilter === 'ALL'
                    ? `All Actions (${actions.length})`
                    : ACTION_STATUS_META[actionStatusFilter].filterLabel}
                </span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 opacity-80 transition-transform ${openFilterMenu ? 'rotate-180' : ''}`}
              />
            </button>

            {openFilterMenu && (
              <div
                role="listbox"
                aria-label="Action status filter options"
                className="absolute right-0 mt-1.5 w-48 rounded-xl border border-border bg-bg-surface shadow-2xl p-1.5 z-40 space-y-0.5"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={actionStatusFilter === 'ALL'}
                  onClick={() => {
                    setActionStatusFilter('ALL');
                    setOpenFilterMenu(false);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    actionStatusFilter === 'ALL'
                      ? 'bg-accent/15 text-accent'
                      : 'text-text-primary hover:bg-bg-primary'
                  }`}
                >
                  <span>All Actions ({actions.length})</span>
                  {actionStatusFilter === 'ALL' && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
                {ACTION_STATUS_ORDER.map((statusKey) => {
                  const meta = ACTION_STATUS_META[statusKey];
                  const isSelected = actionStatusFilter === statusKey;
                  return (
                    <button
                      key={statusKey}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setActionStatusFilter(statusKey);
                        setOpenFilterMenu(false);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected ? meta.buttonClass : meta.optionClass
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${meta.dotClass}`} />
                        <span className={meta.textDecoration || ''}>{meta.filterLabel}</span>
                      </span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {filteredActions.length === 0 ? (
          <div className="py-8 text-center text-xs text-text-secondary">
            No execution actions match the selected filter.
          </div>
        ) : (
          <div className="space-y-3" ref={actionMenuContainerRef}>
            {filteredActions.map((act, idx) => {
              const isSaving = savingActionId === act.action_id;
              const noteVal = noteDrafts[act.action_id] ?? act.completion_notes ?? '';
              const currentMeta =
                ACTION_STATUS_META[act.action_status] ?? ACTION_STATUS_META.NOT_STARTED;
              const isMenuOpen = openActionMenuId === act.action_id;
              const openUpward = idx > 1 && idx === filteredActions.length - 1;

              return (
                <div
                  key={act.action_id}
                  className={`p-4 bg-bg-primary border border-border/70 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative ${
                    isMenuOpen ? 'z-30' : ''
                  }`}
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono text-text-secondary">
                      <span className="text-accent font-semibold">{act.priority}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3 w-3" />
                        {act.action_owner}
                      </span>
                      {act.target_date && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="h-3 w-3" />
                            Due {act.target_date}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-text-primary">
                      {act.action_description}
                    </div>
                    {act.strategic_objective && (
                      <div className="text-[11px] text-text-secondary">
                        Objective: {act.strategic_objective}
                      </div>
                    )}
                    {bciState?.bciActive && (
                      <BciAttributionInline
                        attribution={classifyActionBciAttribution(act, bciState, evidence)}
                        compact
                      />
                    )}
                    {(() => {
                      const ciLabel = resolveRecordCiAttribution(
                        act,
                        Boolean(ciState?.ciActive)
                      );
                      return ciLabel ? (
                        <div className="pt-0.5">
                          <CiSourceAttributionChip label={ciLabel} />
                        </div>
                      ) : null;
                    })()}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({
                          ...prev,
                          [act.action_id]: e.target.value
                        }))
                      }
                      placeholder="Execution notes..."
                      className="px-3 py-1.5 bg-bg-surface border border-border rounded-xl text-xs text-text-primary focus:outline-none focus:border-accent sm:w-48"
                    />
                    <div className="flex items-center gap-2 relative">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          setOpenActionMenuId((prev) =>
                            prev === act.action_id ? null : act.action_id
                          )
                        }
                        aria-haspopup="listbox"
                        aria-expanded={isMenuOpen}
                        aria-label={`Action state: ${currentMeta.codeLabel}`}
                        className={`inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold focus:outline-none focus:border-accent cursor-pointer transition-colors min-w-[152px] disabled:opacity-60 ${currentMeta.buttonClass}`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${currentMeta.dotClass}`} />
                          <span className={currentMeta.textDecoration || ''}>
                            {currentMeta.codeLabel}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 opacity-80 transition-transform ${
                            isMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="listbox"
                          aria-label="Select action state"
                          className={`absolute right-0 w-44 rounded-xl border border-border bg-bg-surface shadow-2xl p-1.5 z-50 space-y-0.5 ${
                            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                          }`}
                        >
                          {ACTION_STATUS_ORDER.map((statusKey) => {
                            const meta = ACTION_STATUS_META[statusKey];
                            const isSelected = act.action_status === statusKey;
                            return (
                              <button
                                key={statusKey}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  setOpenActionMenuId(null);
                                  if (statusKey !== act.action_status) {
                                    handleActionStatus(act, statusKey);
                                  }
                                }}
                                className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  isSelected ? meta.buttonClass : meta.optionClass
                                }`}
                              >
                                <span className="inline-flex items-center gap-2">
                                  <span className={`h-2 w-2 rounded-full shrink-0 ${meta.dotClass}`} />
                                  <span className={meta.textDecoration || ''}>{meta.codeLabel}</span>
                                </span>
                                {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {isSaving && <RefreshCw className="h-3.5 w-3.5 text-accent animate-spin" />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TOWSStrategyCanvas;
