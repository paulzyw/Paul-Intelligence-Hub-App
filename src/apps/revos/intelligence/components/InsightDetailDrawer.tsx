import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, MessageSquare, ShieldCheck, X } from 'lucide-react';
import type {
  RIEvidenceRegistryItem,
  RIFeedbackType,
  RIInsightRecord
} from '../types/revenueIntelligence.types';
import {
  DOMAIN_LABELS,
  getConfidenceToneClass
} from './riFormatters';

interface InsightDetailDrawerProps {
  insight: RIInsightRecord | null;
  evidenceRegistry: RIEvidenceRegistryItem[];
  analysisId?: string;
  isSavedRun: boolean;
  submittingFeedbackUid: string | null;
  onClose: () => void;
  onSubmitFeedback: (params: {
    insight_uid: string;
    analysis_id: string;
    feedback_type: RIFeedbackType;
    comment?: string;
  }) => Promise<unknown>;
}

const FEEDBACK_OPTIONS: RIFeedbackType[] = ['Useful', 'Not Useful', 'Challenge Finding'];

export const InsightDetailDrawer: React.FC<InsightDetailDrawerProps> = ({
  insight,
  evidenceRegistry,
  analysisId,
  isSavedRun,
  submittingFeedbackUid,
  onClose,
  onSubmitFeedback
}) => {
  const [feedbackType, setFeedbackType] = useState<RIFeedbackType>('Useful');
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (insight?.user_feedback) {
      setFeedbackType(insight.user_feedback.feedback_type);
      setComment(insight.user_feedback.comment || '');
    } else {
      setFeedbackType('Useful');
      setComment('');
    }
  }, [insight]);

  // Lock background scrolling and close on Escape key while open
  useEffect(() => {
    if (!insight || typeof document === 'undefined') return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [insight, onClose]);

  if (!insight || typeof document === 'undefined') return null;

  const matchedEvidence = evidenceRegistry.filter((ev) =>
    insight.evidence_ids.includes(ev.evidence_id)
  );

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!analysisId || !isSavedRun) return;
    await onSubmitFeedback({
      insight_uid: insight.insight_uid,
      analysis_id: analysisId,
      feedback_type: feedbackType,
      comment: comment.trim() || undefined
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-bg-surface border border-border/80 rounded-2xl flex flex-col my-auto overflow-hidden shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Toolkit Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-border shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-text-secondary flex-wrap">
              <span className="font-semibold text-text-primary">{insight.insight_code}</span>
              <span>·</span>
              <span>{DOMAIN_LABELS[insight.domain] || insight.domain}</span>
              <span>·</span>
              <span className={`font-semibold ${getConfidenceToneClass(insight.confidence)}`}>
                {insight.confidence} Confidence
              </span>
              <span>·</span>
              <span className="capitalize">{insight.support_level} support</span>
            </div>
            <h2 className="text-lg font-bold text-text-primary leading-snug">
              {insight.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-colors shrink-0"
            aria-label="Close insight toolkit"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar-vertical px-6 py-5 space-y-6">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Analytical Summary
            </h3>
            <p className="text-sm text-text-primary leading-relaxed">{insight.summary}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1.5">
              <div className="text-xs font-semibold text-text-primary">Why This Matters</div>
              <p className="text-xs text-text-secondary leading-relaxed">
                {insight.why_this_matters}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-1.5">
              <div className="text-xs font-semibold text-text-primary">Commercial Impact</div>
              <p className="text-xs text-text-secondary leading-relaxed">
                {insight.business_impact}
              </p>
            </div>
          </div>

          {/* Supporting Findings */}
          {insight.supporting_findings.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Observed Evidence &amp; Signals
              </h3>
              <ul className="space-y-1.5 text-xs text-text-secondary list-disc pl-4 leading-relaxed">
                {insight.supporting_findings.map((finding, idx) => (
                  <li key={idx}>{finding}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Hypotheses & Explanations */}
          {insight.possible_explanations.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Candidate Hypotheses
              </h3>
              <div className="space-y-3">
                {insight.possible_explanations.map((exp, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-text-primary">
                        {exp.hypothesis}
                      </span>
                      <span className={`text-[11px] font-semibold shrink-0 ${getConfidenceToneClass(exp.confidence)}`}>
                        {exp.confidence}
                      </span>
                    </div>
                    {exp.supporting_signals.length > 0 && (
                      <div className="text-[11px] text-text-secondary">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          Supporting:
                        </span>{' '}
                        {exp.supporting_signals.join('; ')}
                      </div>
                    )}
                    {exp.counter_signals.length > 0 && (
                      <div className="text-[11px] text-text-secondary">
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          Counter-signals:
                        </span>{' '}
                        {exp.counter_signals.join('; ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Counter Evidence & Data Limitations */}
          {(insight.counter_evidence.length > 0 || insight.data_limitations.length > 0 || insight.maturity_context) && (
            <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-2.5">
              <div className="text-xs font-semibold text-text-primary">
                Counter-Evidence, Caveats &amp; Maturity Context
              </div>
              {insight.maturity_context && (
                <p className="text-xs text-text-secondary leading-relaxed">
                  {insight.maturity_context}
                </p>
              )}
              {insight.counter_evidence.length > 0 && (
                <ul className="space-y-1 text-xs text-text-secondary list-disc pl-4">
                  {insight.counter_evidence.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              )}
              {insight.data_limitations.length > 0 && (
                <ul className="space-y-1 text-xs text-amber-600 dark:text-amber-400 list-disc pl-4">
                  {insight.data_limitations.map((lim, idx) => (
                    <li key={idx}>{lim}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Verified Evidence Registry Links */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Verified Source Evidence ({matchedEvidence.length})
            </div>
            {matchedEvidence.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No direct record IDs attached; derived from aggregate workspace metrics.
              </p>
            ) : (
              <div className="space-y-2">
                {matchedEvidence.map((ev) => (
                  <div
                    key={ev.evidence_id}
                    className="p-3 rounded-xl border border-border bg-bg-primary/40 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs font-mono text-text-secondary flex-wrap">
                        <span className="font-semibold text-text-primary">{ev.evidence_id}</span>
                        <span>·</span>
                        <span className="uppercase">{ev.source_engine}</span>
                      </div>
                      <div className="text-xs font-semibold text-text-primary">{ev.record_label}</div>
                      <p className="text-[11px] text-text-secondary leading-relaxed">{ev.summary}</p>
                    </div>
                    <Link
                      to={ev.target_url}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline shrink-0"
                    >
                      Open
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Persistent User Feedback */}
          <form
            onSubmit={handleFeedbackSubmit}
            className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                <MessageSquare className="h-3.5 w-3.5 text-accent" />
                Validate or Challenge This Insight
              </div>
              {insight.user_feedback && (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Recorded: {insight.user_feedback.feedback_type}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {FEEDBACK_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFeedbackType(option)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                    feedbackType === option
                      ? 'border-accent bg-accent/10 text-text-primary'
                      : 'border-border bg-bg-surface text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add contextual notes or counter-observations..."
              className="w-full px-3 py-2 rounded-xl border border-border bg-bg-surface text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent resize-none"
            />

            <div className="flex items-center justify-between gap-3">
              {!isSavedRun ? (
                <span className="text-[11px] text-amber-600 dark:text-amber-400">
                  Save insights first to persist feedback to your Supabase history.
                </span>
              ) : (
                <span className="text-[11px] text-text-secondary">
                  Feedback improves future Revenue Intelligence runs in your workspace.
                </span>
              )}
              <button
                type="submit"
                disabled={!isSavedRun || submittingFeedbackUid === insight.insight_uid}
                className="px-3.5 py-1.5 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0"
              >
                {submittingFeedbackUid === insight.insight_uid ? 'Saving...' : 'Save Feedback'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
};
