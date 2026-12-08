import React, { useState } from 'react';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import type {
  RIActionRecord,
  RIActionStatus,
  RIAnalysisRun,
  RIOutcomeClassification,
  RIPriority,
  RIRecommendationDecisionStatus,
  RIRecommendationRecord,
  RITargetDomain
} from '../types/revenueIntelligence.types';
import {
  formatShortDate,
  getActionStatusToneClass,
  getDecisionToneClass,
  getPriorityToneClass
} from './riFormatters';

interface RecommendationsActionsTabProps {
  activeRun: RIAnalysisRun | null;
  canEditRun?: boolean;
  actions: RIActionRecord[];
  mutatingRecommendationUid: string | null;
  mutatingActionUid: string | null;
  onDecideRecommendation: (params: {
    recommendation_uid: string;
    decision_status: RIRecommendationDecisionStatus;
    modified_text?: string;
    decision_notes?: string;
  }) => Promise<unknown>;
  onCreateAction: (params: {
    analysis_id?: string | null;
    recommendation_uid?: string | null;
    title: string;
    description?: string;
    target_domain: RITargetDomain;
    owner: string;
    due_date?: string | null;
    priority: RIPriority;
  }) => Promise<unknown>;
  onUpdateActionStatus: (params: {
    action_uid: string;
    status: RIActionStatus;
    note?: string;
  }) => Promise<unknown>;
  onDeleteAction: (actionUid: string) => Promise<boolean>;
  onRecordOutcome: (params: {
    action_uid: string;
    outcome_classification: RIOutcomeClassification;
    observed_result: string;
    notes?: string;
  }) => Promise<unknown>;
}

const TARGET_DOMAINS: RITargetDomain[] = [
  'GTMOS',
  'Lead Qualification',
  'Pipeline Assessment',
  'Process / Leadership',
  'Cross-Engine'
];

const ACTION_STATUSES: RIActionStatus[] = [
  'Not Started',
  'In Progress',
  'Blocked',
  'Completed',
  'Cancelled'
];

const OUTCOME_CLASSES: RIOutcomeClassification[] = [
  'Positive',
  'Neutral',
  'Negative',
  'Mixed',
  'Inconclusive'
];

export const RecommendationsActionsTab: React.FC<RecommendationsActionsTabProps> = ({
  activeRun,
  canEditRun = true,
  actions,
  mutatingRecommendationUid,
  mutatingActionUid,
  onDecideRecommendation,
  onCreateAction,
  onUpdateActionStatus,
  onDeleteAction,
  onRecordOutcome
}) => {
  const [decisionFilter, setDecisionFilter] = useState<'ALL' | RIRecommendationDecisionStatus>('ALL');
  const [editingRec, setEditingRec] = useState<RIRecommendationRecord | null>(null);
  const [editText, setEditText] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [actionModalRec, setActionModalRec] = useState<RIRecommendationRecord | null>(null);
  const [showCustomActionModal, setShowCustomActionModal] = useState(false);
  const [actionTitle, setActionTitle] = useState('');
  const [actionDesc, setActionDesc] = useState('');
  const [actionDomain, setActionDomain] = useState<RITargetDomain>('Pipeline Assessment');
  const [actionOwner, setActionOwner] = useState('Revenue Leader');
  const [actionDue, setActionDue] = useState('');
  const [actionPriority, setActionPriority] = useState<RIPriority>('High');

  const [outcomeAction, setOutcomeAction] = useState<RIActionRecord | null>(null);
  const [outcomeClass, setOutcomeClass] = useState<RIOutcomeClassification>('Positive');
  const [outcomeResult, setOutcomeResult] = useState('');
  const [outcomeNotes, setOutcomeNotes] = useState('');

  const [confirmDeleteActionUid, setConfirmDeleteActionUid] = useState<string | null>(null);

  const recommendations = activeRun?.recommendations || [];
  const isSaved = Boolean(activeRun?.is_saved);

  const filteredRecs = recommendations.filter((r) =>
    decisionFilter === 'ALL' ? true : r.decision_status === decisionFilter
  );

  const openModify = (rec: RIRecommendationRecord) => {
    setEditingRec(rec);
    setEditText(rec.modified_text || rec.recommendation_text);
    setEditNotes(rec.decision_notes || '');
  };

  const submitModify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRec) return;
    await onDecideRecommendation({
      recommendation_uid: editingRec.recommendation_uid,
      decision_status: 'Modified',
      modified_text: editText.trim(),
      decision_notes: editNotes.trim() || undefined
    });
    setEditingRec(null);
  };

  const openActionModalFromRec = (rec: RIRecommendationRecord) => {
    setActionModalRec(rec);
    setShowCustomActionModal(true);
    setActionTitle(rec.title);
    setActionDesc(rec.modified_text || rec.recommendation_text);
    setActionDomain(rec.target_domain);
    setActionPriority(rec.priority);
    setActionOwner('Revenue Leader');
    setActionDue('');
  };

  const openBlankActionModal = () => {
    setActionModalRec(null);
    setShowCustomActionModal(true);
    setActionTitle('');
    setActionDesc('');
    setActionDomain('Cross-Engine');
    setActionPriority('High');
    setActionOwner('Revenue Leader');
    setActionDue('');
  };

  const submitNewAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTitle.trim()) return;
    await onCreateAction({
      analysis_id: activeRun?.is_saved ? activeRun.analysis_id : null,
      recommendation_uid: actionModalRec && isSaved ? actionModalRec.recommendation_uid : null,
      title: actionTitle.trim(),
      description: actionDesc.trim(),
      target_domain: actionDomain,
      owner: actionOwner.trim() || 'Revenue Leader',
      due_date: actionDue || null,
      priority: actionPriority
    });
    setShowCustomActionModal(false);
    setActionModalRec(null);
  };

  const submitOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcomeAction || !outcomeResult.trim()) return;
    await onRecordOutcome({
      action_uid: outcomeAction.action_uid,
      outcome_classification: outcomeClass,
      observed_result: outcomeResult.trim(),
      notes: outcomeNotes.trim() || undefined
    });
    setOutcomeAction(null);
    setOutcomeResult('');
    setOutcomeNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Recommendations & Decision Workflow */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-text-primary">
              Recommended Actions &amp; Decision Workflow
            </h2>
            <p className="text-xs text-text-secondary">
              Accept, modify (preserving AI original wording), or reject recommendations, then promote accepted items to tracked execution actions.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['ALL', 'Proposed', 'Accepted', 'Modified', 'Rejected'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setDecisionFilter(status)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                  decisionFilter === status
                    ? 'border-accent bg-accent/10 text-text-primary'
                    : 'border-border bg-bg-primary text-text-secondary hover:text-text-primary'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {!canEditRun && isSaved && (
          <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 text-xs text-amber-700 dark:text-amber-300">
            Read-Only View: This analysis run belongs to another team member and cannot be modified without explicit Edit permission.
          </div>
        )}

        {!isSaved && recommendations.length > 0 && (
          <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 text-xs text-amber-700 dark:text-amber-300">
            Save this analysis run first using the top "Save Insights" button before persisting Accept / Modify / Reject decisions.
          </div>
        )}

        {filteredRecs.length === 0 ? (
          <p className="text-xs text-text-secondary">
            {recommendations.length === 0
              ? 'No recommendations in active run yet. Run Revenue Intelligence analysis to generate prioritized recommendations.'
              : 'No recommendations match the selected decision filter.'}
          </p>
        ) : (
          <div className="space-y-3">
            {filteredRecs.map((rec) => {
              const busy = mutatingRecommendationUid === rec.recommendation_uid;
              return (
                <div
                  key={rec.recommendation_uid}
                  className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-mono text-text-secondary flex-wrap">
                        <span className="font-semibold text-text-primary">{rec.recommendation_code}</span>
                        <span>·</span>
                        <span>{rec.target_domain}</span>
                        <span>·</span>
                        <span className={`font-semibold ${getPriorityToneClass(rec.priority)}`}>
                          {rec.priority}
                        </span>
                        <span>·</span>
                        <span className={`font-semibold ${getDecisionToneClass(rec.decision_status)}`}>
                          {rec.decision_status}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-text-primary">{rec.title}</h3>
                    </div>

                    {canEditRun && (
                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <button
                          type="button"
                          disabled={!isSaved || busy}
                          onClick={() =>
                            onDecideRecommendation({
                              recommendation_uid: rec.recommendation_uid,
                              decision_status: 'Accepted'
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-bg-surface disabled:opacity-40"
                        >
                          <Check className="h-3 w-3" />
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={!isSaved || busy}
                          onClick={() => openModify(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:bg-bg-surface disabled:opacity-40"
                        >
                          <Edit3 className="h-3 w-3" />
                          Modify
                        </button>
                        <button
                          type="button"
                          disabled={!isSaved || busy}
                          onClick={() =>
                            onDecideRecommendation({
                              recommendation_uid: rec.recommendation_uid,
                              decision_status: 'Rejected'
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-bg-surface disabled:opacity-40"
                        >
                          <X className="h-3 w-3" />
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => openActionModalFromRec(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent text-black text-[11px] font-bold hover:opacity-90"
                        >
                          <Plus className="h-3 w-3" />
                          Create Action
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-text-primary leading-relaxed">
                    {rec.modified_text || rec.recommendation_text}
                  </p>
                  {rec.modified_text && rec.modified_text !== rec.original_recommendation_text && (
                    <p className="text-[11px] text-text-secondary italic">
                      Original AI recommendation: {rec.original_recommendation_text}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-text-secondary pt-1">
                    <div>
                      <span className="font-semibold text-text-primary">Rationale: </span>
                      {rec.rationale}
                    </div>
                    <div>
                      <span className="font-semibold text-text-primary">Expected Impact: </span>
                      {rec.expected_impact}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Tracked Execution Actions & Outcomes */}
      <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-text-primary">
              Execution Actions &amp; Outcome Feedback Loop
            </h2>
            <p className="text-xs text-text-secondary">
              Track ownership, due dates, lifecycle transitions, and real-world commercial outcomes to feed back into future Revenue Intelligence analyses.
            </p>
          </div>
          <button
            type="button"
            onClick={openBlankActionModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-text-primary hover:bg-bg-primary shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Action
          </button>
        </div>

        {actions.length === 0 ? (
          <p className="text-xs text-text-secondary">
            No execution actions tracked yet. Promote a recommendation or click New Action to begin tracking outcomes.
          </p>
        ) : (
          <div className="space-y-3">
            {actions.map((act) => {
              const busy = mutatingActionUid === act.action_uid;
              return (
                <div
                  key={act.action_uid}
                  className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-mono text-text-secondary flex-wrap">
                        <span>{act.target_domain}</span>
                        <span>·</span>
                        <span className={`font-semibold ${getPriorityToneClass(act.priority)}`}>
                          {act.priority}
                        </span>
                        <span>·</span>
                        <span>Owner: {act.owner}</span>
                        {act.due_date && (
                          <>
                            <span>·</span>
                            <span>Due {formatShortDate(act.due_date)}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-text-primary">{act.title}</h3>
                      {act.description && (
                        <p className="text-xs text-text-secondary leading-relaxed">{act.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <select
                        disabled={busy}
                        value={act.status}
                        onChange={(e) =>
                          onUpdateActionStatus({
                            action_uid: act.action_uid,
                            status: e.target.value as RIActionStatus
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg border border-border bg-bg-surface text-xs font-semibold ${getActionStatusToneClass(act.status)}`}
                      >
                        {ACTION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          setOutcomeAction(act);
                          setOutcomeClass('Positive');
                          setOutcomeResult('');
                          setOutcomeNotes('');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold text-text-primary hover:bg-bg-surface"
                      >
                        Record Outcome
                      </button>

                      {confirmDeleteActionUid === act.action_uid ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              await onDeleteAction(act.action_uid);
                              setConfirmDeleteActionUid(null);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteActionUid(null)}
                            className="px-2 py-1 rounded-lg border border-border text-[11px] text-text-secondary"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteActionUid(act.action_uid)}
                          className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-rose-500"
                          aria-label="Delete action"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {act.outcomes && act.outcomes.length > 0 && (
                    <div className="pt-2 border-t border-border space-y-1.5">
                      <div className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                        Observed Outcomes ({act.outcomes.length})
                      </div>
                      {act.outcomes.map((out) => (
                        <div key={out.outcome_uid} className="text-xs text-text-secondary">
                          <span className="font-semibold text-text-primary">
                            {out.outcome_classification}
                          </span>{' '}
                          ({formatShortDate(out.recorded_at)}): {out.observed_result}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modify Recommendation Modal */}
      {editingRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={submitModify}
            className="w-full max-w-lg rounded-2xl border border-border bg-bg-surface p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Modify Recommendation</h3>
              <button
                type="button"
                onClick={() => setEditingRec(null)}
                className="p-1 text-text-secondary hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-[11px] text-text-secondary">
              Original AI text is retained in the audit log.
            </div>
            <textarea
              rows={4}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
            />
            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Decision rationale notes (optional)"
              className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRec(null)}
                className="px-3.5 py-1.5 rounded-xl border border-border text-xs font-semibold text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl bg-accent text-black text-xs font-bold"
              >
                Save Modification
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Action Modal */}
      {showCustomActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={submitNewAction}
            className="w-full max-w-lg rounded-2xl border border-border bg-bg-surface p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Create Execution Action</h3>
              <button
                type="button"
                onClick={() => setShowCustomActionModal(false)}
                className="p-1 text-text-secondary hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                required
                value={actionTitle}
                onChange={(e) => setActionTitle(e.target.value)}
                placeholder="Action title"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              />
              <textarea
                rows={3}
                value={actionDesc}
                onChange={(e) => setActionDesc(e.target.value)}
                placeholder="Action steps & acceptance criteria"
                className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={actionDomain}
                  onChange={(e) => setActionDomain(e.target.value as RITargetDomain)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                >
                  {TARGET_DOMAINS.map((td) => (
                    <option key={td} value={td}>
                      {td}
                    </option>
                  ))}
                </select>
                <select
                  value={actionPriority}
                  onChange={(e) => setActionPriority(e.target.value as RIPriority)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                >
                  {(['Critical', 'High', 'Medium', 'Low'] as RIPriority[]).map((pr) => (
                    <option key={pr} value={pr}>
                      {pr}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={actionOwner}
                  onChange={(e) => setActionOwner(e.target.value)}
                  placeholder="Owner"
                  className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                />
                <input
                  type="date"
                  value={actionDue}
                  onChange={(e) => setActionDue(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomActionModal(false)}
                className="px-3.5 py-1.5 rounded-xl border border-border text-xs font-semibold text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-accent text-black text-xs font-bold"
              >
                Create Action
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Outcome Modal */}
      {outcomeAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={submitOutcome}
            className="w-full max-w-lg rounded-2xl border border-border bg-bg-surface p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">
                Record Outcome: {outcomeAction.title}
              </h3>
              <button
                type="button"
                onClick={() => setOutcomeAction(null)}
                className="p-1 text-text-secondary hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={outcomeClass}
              onChange={(e) => setOutcomeClass(e.target.value as RIOutcomeClassification)}
              className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
            >
              {OUTCOME_CLASSES.map((oc) => (
                <option key={oc} value={oc}>
                  {oc}
                </option>
              ))}
            </select>
            <textarea
              rows={3}
              required
              value={outcomeResult}
              onChange={(e) => setOutcomeResult(e.target.value)}
              placeholder="Observed commercial result..."
              className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
            />
            <input
              type="text"
              value={outcomeNotes}
              onChange={(e) => setOutcomeNotes(e.target.value)}
              placeholder="Context notes (optional)"
              className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOutcomeAction(null)}
                className="px-3.5 py-1.5 rounded-xl border border-border text-xs font-semibold text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-accent text-black text-xs font-bold"
              >
                Save Outcome
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
