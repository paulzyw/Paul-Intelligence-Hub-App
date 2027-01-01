import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  CI_SWOT_ASSESSMENT_LEVELS,
  CI_VALIDATION_STATUSES,
  CiCompetitiveSwotFindingItem,
  CiCompetitiveSwotInput,
  CiCompetitiveSwotRecord,
  CiSwotAssessmentLevel,
  CiValidationStatus
} from '../../../types/pipeline';
import {
  formatCiDate,
  getReviewStatusBadgeClass,
  getSwotAssessmentLevelBadgeClass,
  getValidationBadgeClass
} from './ciStyles';

export interface CiCompetitiveSwotPanelProps {
  competitiveSwot: CiCompetitiveSwotRecord | null;
  competitorCount: number;
  canEdit: boolean;
  busyAction: string | null;
  onGenerateCompetitiveSwot: () => Promise<void>;
  onSaveCompetitiveSwot: (input: CiCompetitiveSwotInput) => Promise<void>;
  onApproveCompetitiveSwot: (options?: { acceptDraft?: boolean; discardDraft?: boolean }) => Promise<void>;
}

type SwotQuadrantKey = 'strengths' | 'weaknesses' | 'opportunities' | 'threats';

const QUADRANT_META: Array<{
  key: SwotQuadrantKey;
  title: string;
  toneClass: string;
  borderClass: string;
}> = [
  {
    key: 'strengths',
    title: 'Competitive Strengths (Internal)',
    toneClass: 'text-emerald-500',
    borderClass: 'border-emerald-500/30'
  },
  {
    key: 'weaknesses',
    title: 'Competitive Weaknesses (Internal)',
    toneClass: 'text-amber-500',
    borderClass: 'border-amber-500/30'
  },
  {
    key: 'opportunities',
    title: 'Competitive Opportunities (External)',
    toneClass: 'text-sky-500',
    borderClass: 'border-sky-500/30'
  },
  {
    key: 'threats',
    title: 'Competitive Threats (External)',
    toneClass: 'text-rose-500',
    borderClass: 'border-rose-500/30'
  }
];

export const CiCompetitiveSwotPanel: React.FC<CiCompetitiveSwotPanelProps> = ({
  competitiveSwot,
  competitorCount,
  canEdit,
  busyAction,
  onGenerateCompetitiveSwot,
  onSaveCompetitiveSwot,
  onApproveCompetitiveSwot
}) => {
  const isBusy = Boolean(busyAction);
  const isStale = competitiveSwot?.staleness_status === 'Requires Update';
  const pendingDraft =
    competitiveSwot?.pending_ai_draft && typeof competitiveSwot.pending_ai_draft === 'object'
      ? competitiveSwot.pending_ai_draft
      : null;

  const [addingQuadrant, setAddingQuadrant] = useState<SwotQuadrantKey | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newLevel, setNewLevel] = useState<CiSwotAssessmentLevel>('Combined Company and Solution');
  const [newPriority, setNewPriority] = useState<'Critical' | 'High' | 'Medium' | 'Low'>('High');
  const [newValidation, setNewValidation] = useState<CiValidationStatus>('Unverified');
  const [newRelatedCompetitor, setNewRelatedCompetitor] = useState('');

  const swotFindings = useMemo(
    () =>
      competitiveSwot?.swot_findings || {
        strengths: [],
        weaknesses: [],
        opportunities: [],
        threats: []
      },
    [competitiveSwot]
  );

  const responseMapping = useMemo(
    () =>
      competitiveSwot?.strategic_response_mapping || {
        SO: [],
        WO: [],
        ST: [],
        WT: []
      },
    [competitiveSwot]
  );

  const handleAddFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingQuadrant || !newTitle.trim() || !newDescription.trim()) return;

    const newItem: CiCompetitiveSwotFindingItem = {
      id: `SWOT_${Date.now()}`,
      title: newTitle.trim(),
      description: newDescription.trim(),
      assessment_level: newLevel,
      impact_priority: newPriority,
      validation_status: newValidation,
      related_competitor: newRelatedCompetitor.trim() || null
    };

    const nextFindings = {
      strengths: [...(swotFindings.strengths || [])],
      weaknesses: [...(swotFindings.weaknesses || [])],
      opportunities: [...(swotFindings.opportunities || [])],
      threats: [...(swotFindings.threats || [])]
    };
    nextFindings[addingQuadrant] = [...nextFindings[addingQuadrant], newItem];

    await onSaveCompetitiveSwot({
      analysis_completeness: competitiveSwot?.analysis_completeness || 'Partial',
      swot_findings: nextFindings,
      strategic_response_mapping: responseMapping,
      priority_findings: competitiveSwot?.priority_findings || [],
      critical_information_gaps: competitiveSwot?.critical_information_gaps || [],
      overall_competitive_assessment: competitiveSwot?.overall_competitive_assessment || '',
      analytical_limitations: competitiveSwot?.analytical_limitations || [],
      review_status: 'User Reviewed'
    });

    setAddingQuadrant(null);
    setNewTitle('');
    setNewDescription('');
    setNewRelatedCompetitor('');
  };

  const handleDeleteFinding = async (quadrant: SwotQuadrantKey, idx: number) => {
    const nextFindings = {
      strengths: [...(swotFindings.strengths || [])],
      weaknesses: [...(swotFindings.weaknesses || [])],
      opportunities: [...(swotFindings.opportunities || [])],
      threats: [...(swotFindings.threats || [])]
    };
    nextFindings[quadrant] = nextFindings[quadrant].filter((_, i) => i !== idx);

    await onSaveCompetitiveSwot({
      analysis_completeness: competitiveSwot?.analysis_completeness || 'Partial',
      swot_findings: nextFindings,
      strategic_response_mapping: responseMapping,
      priority_findings: competitiveSwot?.priority_findings || [],
      critical_information_gaps: competitiveSwot?.critical_information_gaps || [],
      overall_competitive_assessment: competitiveSwot?.overall_competitive_assessment || '',
      analytical_limitations: competitiveSwot?.analytical_limitations || [],
      review_status: 'User Reviewed'
    });
  };

  return (
    <div
      className="p-4 rounded-xl bg-bg-primary border border-border space-y-4"
      data-testid="ci-competitive-swot-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-text-primary">
              Opportunity Competitive SWOT (CI-P11)
            </h3>
            {competitiveSwot && (
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${getReviewStatusBadgeClass(
                  competitiveSwot.review_status
                )}`}
              >
                {competitiveSwot.review_status}
              </span>
            )}
            {competitiveSwot?.analysis_completeness && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-border bg-bg-surface text-text-secondary">
                {competitiveSwot.analysis_completeness}
              </span>
            )}
            {isStale && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/12 text-amber-500 border border-amber-500/30">
                <ShieldAlert className="h-3 w-3" />
                <span>Requires Update</span>
              </span>
            )}
          </div>
          <p className="text-xs text-text-secondary">
            Opportunity-scoped competitive synthesis across Company-Level, Solution-Level, Combined, and Market dimensions (isolated from core Pipeline SWOT).
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy || competitorCount === 0}
              onClick={() => void onGenerateCompetitiveSwot()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-surface text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {busyAction === 'generate_competitive_swot' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-accent" />
              )}
              <span>{competitiveSwot ? 'Regenerate Competitive SWOT' : 'Generate Competitive SWOT'}</span>
            </button>
            {competitiveSwot?.id && competitiveSwot.review_status !== 'User Approved' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onApproveCompetitiveSwot()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approve SWOT</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Pending AI Draft Protection Banner */}
      {pendingDraft && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2 text-amber-500">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">Pending Competitive SWOT AI Draft</div>
              <div className="text-[11px] text-text-secondary">
                Your approved Competitive SWOT is preserved. Accept or discard the draft generated{' '}
                {formatCiDate(competitiveSwot?.draft_generated_at)}.
              </div>
            </div>
          </div>
          {canEdit && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onApproveCompetitiveSwot({ discardDraft: true })}
                className="px-2.5 py-1 rounded-lg border border-border bg-bg-surface text-xs text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Discard Draft
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onApproveCompetitiveSwot({ acceptDraft: true })}
                className="px-2.5 py-1 rounded-lg bg-accent text-black font-bold text-xs hover:opacity-90 cursor-pointer"
              >
                Accept Draft
              </button>
            </div>
          )}
        </div>
      )}

      {/* Staleness Alert */}
      {isStale && competitiveSwot && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-amber-500">
            <strong>Competitive SWOT Requires Update: </strong>
            <span className="text-text-secondary">
              {Array.isArray(competitiveSwot.stale_reasons) && competitiveSwot.stale_reasons.length > 0
                ? competitiveSwot.stale_reasons.join('; ')
                : 'Upstream profiles, competitors, comparison scores, or evidence changed.'}
            </span>
          </div>
        </div>
      )}

      {!competitiveSwot ? (
        <div className="p-5 rounded-xl border border-dashed border-border bg-bg-surface/40 text-center text-xs text-text-secondary space-y-2">
          <p>
            No Opportunity Competitive SWOT generated yet. Complete Our Company &amp; Our Solution Profiles and Dual Comparisons, then click <strong className="text-text-primary">Generate Competitive SWOT</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Overall Assessment */}
          {competitiveSwot.overall_competitive_assessment && (
            <div className="p-3.5 rounded-xl bg-bg-surface border border-border space-y-1">
              <div className="flex items-center justify-between text-[11px] text-text-secondary">
                <span className="font-semibold text-text-primary uppercase tracking-wide">
                  Overall Competitive SWOT Assessment
                </span>
                <span className="tabular-nums">
                  v{competitiveSwot.version_number ?? 1} ·{' '}
                  {formatCiDate(competitiveSwot.generated_at || competitiveSwot.updated_at)}
                </span>
              </div>
              <p className="text-xs text-text-primary leading-relaxed">
                {competitiveSwot.overall_competitive_assessment}
              </p>
            </div>
          )}

          {/* Inline Add Finding Form */}
          {addingQuadrant && canEdit && (
            <form
              onSubmit={handleAddFinding}
              className="p-3.5 rounded-xl bg-bg-surface border border-accent/40 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-text-primary">
                  Add {addingQuadrant.slice(0, -1)} finding
                </span>
                <button
                  type="button"
                  onClick={() => setAddingQuadrant(null)}
                  className="text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Finding title"
                  className="px-2.5 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                />
                <select
                  value={newLevel}
                  onChange={(e) => setNewLevel(e.target.value as CiSwotAssessmentLevel)}
                  className="px-2.5 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                >
                  {CI_SWOT_ASSESSMENT_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={newPriority}
                    onChange={(e) =>
                      setNewPriority(e.target.value as 'Critical' | 'High' | 'Medium' | 'Low')
                    }
                    className="px-2 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs"
                  >
                    {['Critical', 'High', 'Medium', 'Low'].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newValidation}
                    onChange={(e) => setNewValidation(e.target.value as CiValidationStatus)}
                    className="px-2 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs"
                  >
                    {CI_VALIDATION_STATUSES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <textarea
                required
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Evidence-grounded finding description & deal implication"
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs custom-scrollbar-vertical focus:outline-none focus:border-accent"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={newRelatedCompetitor}
                  onChange={(e) => setNewRelatedCompetitor(e.target.value)}
                  placeholder="Related competitor (optional)"
                  className="px-2.5 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs w-60"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'save_competitive_swot'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-black font-bold text-xs cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Finding</span>
                </button>
              </div>
            </form>
          )}

          {/* 4 Quadrants Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {QUADRANT_META.map((quad) => {
              const items = swotFindings[quad.key] || [];
              return (
                <div
                  key={quad.key}
                  className={`p-3.5 rounded-xl bg-bg-surface border ${quad.borderClass} space-y-2.5`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className={`text-xs font-bold ${quad.toneClass}`}>
                      {quad.title} ({items.length})
                    </h4>
                    {canEdit && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setAddingQuadrant(quad.key)}
                        className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>

                  {items.length === 0 ? (
                    <p className="text-[11px] text-text-secondary italic">
                      No findings recorded in this quadrant.
                    </p>
                  ) : (
                    <div className="max-h-[260px] overflow-y-auto custom-scrollbar-vertical pr-1 space-y-2">
                      {items.map((item, idx) => (
                        <div
                          key={item.id || `${quad.key}-${idx}`}
                          className="p-2.5 rounded-lg bg-bg-primary border border-border/80 space-y-1.5 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-text-primary leading-snug">
                              {item.title}
                            </span>
                            {canEdit && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteFinding(quad.key, idx)}
                                aria-label={`Delete ${item.title}`}
                                className="text-text-secondary hover:text-rose-500 shrink-0 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span
                              className={`px-1.5 py-0.5 rounded font-medium ${getSwotAssessmentLevelBadgeClass(
                                item.assessment_level
                              )}`}
                            >
                              {item.assessment_level}
                            </span>
                            {item.impact_priority && (
                              <span className="px-1.5 py-0.5 rounded border border-border bg-bg-surface text-text-secondary">
                                {item.impact_priority}
                              </span>
                            )}
                            {item.validation_status && (
                              <span
                                className={`px-1.5 py-0.5 rounded ${getValidationBadgeClass(
                                  item.validation_status
                                )}`}
                              >
                                {item.validation_status}
                              </span>
                            )}
                            {item.related_competitor && (
                              <span className="text-text-secondary">
                                vs {item.related_competitor}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-text-secondary leading-relaxed">
                            {item.description}
                          </p>
                          {item.action_implication && (
                            <p className="text-[11px] text-accent leading-relaxed">
                              Implication: {item.action_implication}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* SO / WO / ST / WT Strategic Response Mapping */}
          {(responseMapping.SO.length > 0 ||
            responseMapping.WO.length > 0 ||
            responseMapping.ST.length > 0 ||
            responseMapping.WT.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(
                [
                  ['SO', 'SO · Leverage Strengths for Opportunities', 'text-emerald-500'],
                  ['WO', 'WO · Address Weaknesses via Opportunities', 'text-sky-500'],
                  ['ST', 'ST · Use Strengths to Neutralize Threats', 'text-amber-500'],
                  ['WT', 'WT · Minimize Weaknesses & Threats', 'text-rose-500']
                ] as const
              ).map(([code, label, tone]) => (
                <div
                  key={code}
                  className="p-3 rounded-xl bg-bg-surface border border-border space-y-1.5"
                >
                  <div className={`text-[11px] font-bold ${tone}`}>{label}</div>
                  {responseMapping[code]?.length > 0 ? (
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      {responseMapping[code].map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11px] text-text-secondary italic">—</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Priority Findings & Critical Info Gaps */}
          {((competitiveSwot.priority_findings?.length ?? 0) > 0 ||
            (competitiveSwot.critical_information_gaps?.length ?? 0) > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(competitiveSwot.priority_findings?.length ?? 0) > 0 && (
                <div className="p-3 rounded-xl bg-bg-surface border border-border space-y-1">
                  <h4 className="text-xs font-semibold text-text-primary">
                    Priority Competitive Findings
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                    {competitiveSwot.priority_findings!.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {(competitiveSwot.critical_information_gaps?.length ?? 0) > 0 && (
                <div className="p-3 rounded-xl bg-bg-surface border border-amber-500/30 space-y-1">
                  <h4 className="text-xs font-semibold text-amber-500">
                    Critical Information Gaps
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                    {competitiveSwot.critical_information_gaps!.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
