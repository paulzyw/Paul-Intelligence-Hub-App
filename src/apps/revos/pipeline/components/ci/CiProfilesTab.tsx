import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  CI_COMPETITOR_PROFILE_DIMENSIONS,
  CI_EVIDENCE_SUBJECT_TYPES,
  CI_EVIDENCE_TIERS,
  CI_PROVENANCE_TYPES,
  CI_VALIDATION_STATUSES,
  CiCompetitorRecord,
  CiEvidenceInput,
  CiEvidenceRecord,
  CiEvidenceSubjectType,
  CiEvidenceSummary,
  CiEvidenceTier,
  CiProvenanceType,
  CiValidationStatus
} from '../../../types/pipeline';
import {
  extractCiEvidenceHygieneAudit,
  formatCiConfidenceLabel,
  formatCiDate,
  getEvidenceSubjectBadgeClass,
  getEvidenceSubjectLabel,
  getReviewStatusBadgeClass,
  getValidationBadgeClass,
  resolveCiProfileDimension
} from './ciStyles';

export interface CiEvidenceEvaluationSummary {
  ledger_hygiene_summary?: string;
  missing_evidence_priorities?: string[];
  ledger_gaps?: string[];
  evaluated_count?: number;
}

export interface CiProfilesTabProps {
  competitors: CiCompetitorRecord[];
  evidence: CiEvidenceRecord[];
  evidenceSummary: CiEvidenceSummary | null;
  selectedCompetitorId: string | null;
  onSelectCompetitor: (id: string) => void;
  canEdit: boolean;
  busyAction: string | null;
  syncFeedback?: string | null;
  evidenceEvaluation?: CiEvidenceEvaluationSummary | null;
  onDismissFeedback?: () => void;
  onDismissEvaluation?: () => void;
  onSynthesizeProfile: (competitorId: string) => Promise<void>;
  onApproveCompetitor: (competitorId: string) => Promise<void>;
  onSaveEvidence: (input: CiEvidenceInput) => Promise<void>;
  onToggleCustomerConfirmed: (item: CiEvidenceRecord) => Promise<void>;
  onDeleteEvidence: (evidenceId: string) => Promise<void>;
  onEvaluateEvidence: () => Promise<void>;
}

const createEmptyEvidence = (competitorId: string | null): CiEvidenceInput => ({
  competitor_id: competitorId,
  subject_type: competitorId ? 'competitor' : 'general',
  dimension_key: 'company_positioning',
  title: '',
  excerpt: '',
  evidence_tier: 'E3',
  source_type: 'Sales Call Note',
  source_reference: '',
  credibility_rating: 3,
  validation_status: 'Unverified',
  customer_confirmed: false,
  provenance_type: 'User Input'
});

export const CiProfilesTab: React.FC<CiProfilesTabProps> = ({
  competitors,
  evidence,
  evidenceSummary,
  selectedCompetitorId,
  onSelectCompetitor,
  canEdit,
  busyAction,
  syncFeedback,
  evidenceEvaluation,
  onDismissFeedback,
  onDismissEvaluation,
  onSynthesizeProfile,
  onApproveCompetitor,
  onSaveEvidence,
  onToggleCustomerConfirmed,
  onDeleteEvidence,
  onEvaluateEvidence
}) => {
  const activeCompetitor = useMemo(
    () =>
      competitors.find((c) => c.id === selectedCompetitorId) || competitors[0] || null,
    [competitors, selectedCompetitorId]
  );

  const [evidenceFormOpen, setEvidenceFormOpen] = useState(false);
  const [evidenceForm, setEvidenceForm] = useState<CiEvidenceInput>(
    createEmptyEvidence(activeCompetitor?.id || null)
  );
  const [filterAllEvidence, setFilterAllEvidence] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');

  const scopedEvidence = useMemo(() => {
    let base = evidence;
    if (!filterAllEvidence && activeCompetitor) {
      base = base.filter(
        (ev) => !ev.competitor_id || ev.competitor_id === activeCompetitor.id
      );
    }
    if (subjectFilter !== 'all') {
      base = base.filter((ev) => (ev.subject_type || 'competitor') === subjectFilter);
    }
    return base;
  }, [evidence, filterAllEvidence, activeCompetitor, subjectFilter]);

  const profileMeta = useMemo(() => {
    const dp = activeCompetitor?.dimensions_profile;
    if (!dp || typeof dp !== 'object') return null;
    const toList = (val: unknown) =>
      Array.isArray(val)
        ? val.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : [];
    const overview = typeof dp.competitor_overview === 'string' ? dp.competitor_overview.trim() : '';
    const completeness =
      typeof dp.intelligence_completeness === 'string' && dp.intelligence_completeness.trim()
        ? dp.intelligence_completeness.trim()
        : null;
    const overallConfidence = formatCiConfidenceLabel(
      typeof dp.overall_confidence === 'number' ? dp.overall_confidence : null
    );
    const strengths = toList(dp.supported_strengths);
    const vulnerabilities = toList(dp.supported_vulnerabilities);
    const gaps = toList(dp.information_gaps);
    const questions = toList(dp.recommended_validation_questions);
    const hasAny =
      Boolean(overview) ||
      Boolean(completeness) ||
      Boolean(overallConfidence) ||
      strengths.length > 0 ||
      vulnerabilities.length > 0 ||
      gaps.length > 0 ||
      questions.length > 0;
    return hasAny
      ? { overview, completeness, overallConfidence, strengths, vulnerabilities, gaps, questions }
      : null;
  }, [activeCompetitor]);

  const handleOpenEvidenceForm = () => {
    setEvidenceForm(createEmptyEvidence(activeCompetitor?.id || null));
    setEvidenceFormOpen(true);
  };

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceForm.title.trim() || !evidenceForm.excerpt.trim()) return;
    await onSaveEvidence({
      ...evidenceForm,
      title: evidenceForm.title.trim(),
      excerpt: evidenceForm.excerpt.trim(),
      source_reference: evidenceForm.source_reference?.trim() || null
    });
    setEvidenceFormOpen(false);
  };

  if (competitors.length === 0) {
    return (
      <div className="pt-3">
        <div className="p-6 rounded-xl border border-dashed border-border bg-bg-primary/40 text-center text-xs text-text-secondary">
          Add at least one competitor in the <strong className="text-text-primary">Competitive Landscape</strong> tab to synthesize 10-dimension profiles and manage evidence.
        </div>
      </div>
    );
  }

  return (
    <div className="pt-3 space-y-5">
      {/* Competitor selector & profile actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <select
            value={activeCompetitor?.id || ''}
            onChange={(e) => onSelectCompetitor(e.target.value)}
            aria-label="Select competitor profile"
            className="px-3 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs font-semibold focus:outline-none focus:border-accent"
          >
            {competitors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.competitor_name} ({c.competitor_type})
              </option>
            ))}
          </select>
          {activeCompetitor && (
            <>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${getReviewStatusBadgeClass(
                  activeCompetitor.review_status
                )}`}
              >
                {activeCompetitor.review_status}
              </span>
              {activeCompetitor.staleness_status === 'Requires Update' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-500">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Requires Update</span>
                </span>
              )}
            </>
          )}
        </div>

        {canEdit && activeCompetitor && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => onSynthesizeProfile(activeCompetitor.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyAction === `synthesize_${activeCompetitor.id}` ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-accent" />
              )}
              <span>Synthesize 10D Profile</span>
            </button>
            <button
              type="button"
              disabled={Boolean(busyAction) || activeCompetitor.review_status === 'User Approved'}
              onClick={() => onApproveCompetitor(activeCompetitor.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {activeCompetitor.review_status === 'User Approved' ? 'Approved' : 'Approve Profile'}
              </span>
            </button>
          </div>
        )}
      </div>

      {syncFeedback && (
        <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start justify-between gap-3 text-xs text-emerald-500">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{syncFeedback}</span>
          </div>
          {onDismissFeedback && (
            <button
              type="button"
              onClick={onDismissFeedback}
              aria-label="Dismiss status message"
              className="hover:opacity-80 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Synthesized Profile Overview */}
      {activeCompetitor && profileMeta && (
        <div className="p-3.5 rounded-xl bg-bg-primary border border-border space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-text-primary">Profile Synthesis Overview</h4>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-secondary tabular-nums">
              {profileMeta.completeness && (
                <span>
                  Completeness:{' '}
                  <strong className="text-text-primary">{profileMeta.completeness}</strong>
                </span>
              )}
              {profileMeta.overallConfidence && (
                <span>
                  Confidence:{' '}
                  <strong className="text-text-primary">{profileMeta.overallConfidence}</strong>
                </span>
              )}
            </div>
          </div>

          {profileMeta.overview && (
            <p className="text-xs text-text-primary leading-relaxed">{profileMeta.overview}</p>
          )}

          {(profileMeta.strengths.length > 0 || profileMeta.vulnerabilities.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
              {profileMeta.strengths.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-emerald-500">Supported Strengths</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-text-secondary">
                    {profileMeta.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {profileMeta.vulnerabilities.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-rose-500">Supported Vulnerabilities</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-text-secondary">
                    {profileMeta.vulnerabilities.map((v, idx) => (
                      <li key={idx}>{v}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {profileMeta.gaps.length > 0 && (
            <div className="text-[11px] text-amber-500">
              <span className="font-semibold">Key Information Gaps: </span>
              {profileMeta.gaps.join('; ')}
            </div>
          )}

          {profileMeta.questions.length > 0 && (
            <div className="text-[11px] text-text-secondary">
              <span className="font-semibold text-text-primary">Recommended Validation Questions: </span>
              {profileMeta.questions.join(' · ')}
            </div>
          )}
        </div>
      )}

      {/* 10-Dimension Profile Grid inside .custom-scrollbar-vertical */}
      {activeCompetitor && (
        <div className="max-h-[460px] overflow-y-auto custom-scrollbar-vertical pr-1.5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CI_COMPETITOR_PROFILE_DIMENSIONS.map((dim) => {
              const resolved = resolveCiProfileDimension(
                activeCompetitor.dimensions_profile,
                dim.key
              );

              return (
                <div
                  key={dim.key}
                  className="p-3.5 rounded-xl bg-bg-primary border border-border space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-text-primary">{dim.label}</h4>
                      <p className="text-[11px] text-text-secondary">{dim.focus}</p>
                    </div>
                    {resolved.confidenceLabel && (
                      <span className="text-[11px] text-text-secondary tabular-nums shrink-0">
                        Conf. {resolved.confidenceLabel}
                      </span>
                    )}
                  </div>

                  {resolved.summary ? (
                    <p className="text-xs text-text-primary leading-relaxed">{resolved.summary}</p>
                  ) : (
                    <p className="text-[11px] text-text-secondary italic">
                      Not yet synthesized. Add evidence below or click Synthesize 10D Profile.
                    </p>
                  )}

                  {resolved.supportedFindings.length > 0 && (
                    <div className="text-[11px] text-text-secondary">
                      <span className="font-semibold text-text-primary">Findings: </span>
                      {resolved.supportedFindings.join('; ')}
                    </div>
                  )}
                  {resolved.strengths.length > 0 && (
                    <div className="text-[11px] text-text-secondary">
                      <span className="font-semibold text-emerald-500">Strengths: </span>
                      {resolved.strengths.join('; ')}
                    </div>
                  )}
                  {resolved.weaknesses.length > 0 && (
                    <div className="text-[11px] text-text-secondary">
                      <span className="font-semibold text-rose-500">Weaknesses: </span>
                      {resolved.weaknesses.join('; ')}
                    </div>
                  )}
                  {resolved.informationGaps.length > 0 && (
                    <div className="text-[11px] text-amber-500">
                      <span className="font-semibold">Unknown / Gaps: </span>
                      {resolved.informationGaps.join('; ')}
                    </div>
                  )}
                  {(resolved.evidenceClassification || resolved.evidenceReferences.length > 0) && (
                    <div className="text-[10px] text-text-secondary tabular-nums pt-0.5">
                      {resolved.evidenceClassification || ''}
                      {resolved.evidenceClassification && resolved.evidenceReferences.length > 0
                        ? ' · '
                        : ''}
                      {resolved.evidenceReferences.length > 0
                        ? `${resolved.evidenceReferences.length} linked evidence ref(s)`
                        : ''}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Evidence Ledger (Metadata Only in V1) */}
      <div className="pt-3 border-t border-border/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">
              Evidence Ledger (E1–E5 Metadata)
            </h3>
            <p className="text-xs text-text-secondary tabular-nums">
              {evidenceSummary
                ? `${evidenceSummary.total_count} total · ${evidenceSummary.verified_count} verified · ${evidenceSummary.customer_confirmed_count} customer confirmed · ${evidenceSummary.contradicted_count} contradicted`
                : `${evidence.length} records (metadata only; no binary file uploads in V1)`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              aria-label="Filter evidence by subject"
              className="px-2 py-1 rounded-lg bg-bg-primary border border-border text-text-secondary text-xs focus:outline-none focus:border-accent"
            >
              <option value="all">All Subjects</option>
              {CI_EVIDENCE_SUBJECT_TYPES.map((st) => (
                <option key={st} value={st}>
                  {getEvidenceSubjectLabel(st)}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer mr-1">
              <input
                type="checkbox"
                checked={filterAllEvidence}
                onChange={(e) => setFilterAllEvidence(e.target.checked)}
                className="accent-accent"
              />
              <span>Show all competitors</span>
            </label>
            {canEdit && (
              <>
                <button
                  type="button"
                  disabled={Boolean(busyAction) || evidence.length === 0}
                  onClick={onEvaluateEvidence}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {busyAction === 'evaluate_evidence' ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                  )}
                  <span>Evaluate Evidence</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleOpenEvidenceForm}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Evidence</span>
                </button>
              </>
            )}
          </div>
        </div>

        {evidenceEvaluation &&
          (evidenceEvaluation.ledger_hygiene_summary ||
            (evidenceEvaluation.missing_evidence_priorities?.length ?? 0) > 0 ||
            (evidenceEvaluation.ledger_gaps?.length ?? 0) > 0) && (
            <div className="p-3.5 rounded-xl bg-bg-primary border border-accent/40 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-text-primary">
                    AI Evidence Hygiene Audit
                    {typeof evidenceEvaluation.evaluated_count === 'number' &&
                    evidenceEvaluation.evaluated_count > 0
                      ? ` (${evidenceEvaluation.evaluated_count} evaluated)`
                      : ''}
                  </h4>
                  <p className="text-[11px] text-text-secondary">
                    Advisory review only — your manually set tier, credibility, and validation status are never overwritten.
                  </p>
                </div>
                {onDismissEvaluation && (
                  <button
                    type="button"
                    onClick={onDismissEvaluation}
                    aria-label="Dismiss evidence audit summary"
                    className="text-text-secondary hover:text-text-primary cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {evidenceEvaluation.ledger_hygiene_summary && (
                <p className="text-xs text-text-primary leading-relaxed">
                  {evidenceEvaluation.ledger_hygiene_summary}
                </p>
              )}

              {(evidenceEvaluation.missing_evidence_priorities?.length ?? 0) > 0 && (
                <div className="text-[11px] text-amber-500 space-y-1">
                  <div className="font-semibold">Missing Evidence Priorities</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-text-secondary">
                    {evidenceEvaluation.missing_evidence_priorities!.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {(evidenceEvaluation.ledger_gaps?.length ?? 0) > 0 && (
                <div className="text-[11px] text-text-secondary">
                  {evidenceEvaluation.ledger_gaps!.join(' ')}
                </div>
              )}
            </div>
          )}

        {evidenceFormOpen && canEdit && (
          <form
            onSubmit={handleSubmitEvidence}
            className="p-4 rounded-xl bg-bg-primary border border-accent/40 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-text-primary">Add Evidence Metadata Record</h4>
              <button
                type="button"
                onClick={() => setEvidenceFormOpen(false)}
                className="text-text-secondary hover:text-text-primary cursor-pointer"
                aria-label="Close evidence form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="space-y-1 text-xs md:col-span-2">
                <span className="text-text-secondary font-medium">Title</span>
                <input
                  type="text"
                  required
                  value={evidenceForm.title}
                  onChange={(e) => setEvidenceForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g., CFO confirmation on incumbent renewal friction"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-text-secondary font-medium">Evidence Subject</span>
                <select
                  value={evidenceForm.subject_type || 'competitor'}
                  onChange={(e) => {
                    const nextSubject = e.target.value as CiEvidenceSubjectType;
                    setEvidenceForm((p) => ({
                      ...p,
                      subject_type: nextSubject,
                      competitor_id:
                        nextSubject === 'competitor'
                          ? p.competitor_id || activeCompetitor?.id || null
                          : null
                    }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                >
                  {CI_EVIDENCE_SUBJECT_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {getEvidenceSubjectLabel(st)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-text-secondary font-medium">Evidence Tier</span>
                <select
                  value={evidenceForm.evidence_tier}
                  onChange={(e) =>
                    setEvidenceForm((p) => ({
                      ...p,
                      evidence_tier: e.target.value as CiEvidenceTier
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                >
                  {CI_EVIDENCE_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-text-secondary font-medium">Excerpt / Verified Fact</span>
              <textarea
                required
                rows={2}
                value={evidenceForm.excerpt}
                onChange={(e) => setEvidenceForm((p) => ({ ...p, excerpt: e.target.value }))}
                placeholder="Summarize the specific competitive observation or quote."
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent custom-scrollbar-vertical"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-text-secondary font-medium">Source Type</span>
                <input
                  type="text"
                  value={evidenceForm.source_type}
                  onChange={(e) =>
                    setEvidenceForm((p) => ({ ...p, source_type: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-text-secondary font-medium">Reference / URL</span>
                <input
                  type="text"
                  value={evidenceForm.source_reference || ''}
                  onChange={(e) =>
                    setEvidenceForm((p) => ({ ...p, source_reference: e.target.value }))
                  }
                  placeholder="Call ID, RFP §, or URL"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-text-secondary font-medium">Validation Status</span>
                <select
                  value={evidenceForm.validation_status}
                  onChange={(e) =>
                    setEvidenceForm((p) => ({
                      ...p,
                      validation_status: e.target.value as CiValidationStatus
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                >
                  {CI_VALIDATION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-text-secondary font-medium">Provenance</span>
                <select
                  value={evidenceForm.provenance_type}
                  onChange={(e) =>
                    setEvidenceForm((p) => ({
                      ...p,
                      provenance_type: e.target.value as CiProvenanceType
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
                >
                  {CI_PROVENANCE_TYPES.map((pType) => (
                    <option key={pType} value={pType}>
                      {pType}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 text-text-secondary">
                  <span>Credibility (1–5):</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={evidenceForm.credibility_rating ?? 3}
                    onChange={(e) =>
                      setEvidenceForm((p) => ({
                        ...p,
                        credibility_rating: Math.min(5, Math.max(1, Number(e.target.value) || 1))
                      }))
                    }
                    className="w-14 px-2 py-1 rounded bg-bg-surface border border-border text-text-primary tabular-nums"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-text-primary">
                  <input
                    type="checkbox"
                    checked={Boolean(evidenceForm.customer_confirmed)}
                    onChange={(e) =>
                      setEvidenceForm((p) => ({ ...p, customer_confirmed: e.target.checked }))
                    }
                    className="accent-accent"
                  />
                  <span>Customer Confirmed</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEvidenceFormOpen(false)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-border text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'save_evidence'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'save_evidence' && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Evidence</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {scopedEvidence.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-border bg-bg-primary/40 text-xs text-text-secondary text-center">
            No evidence records logged for this scope yet.
          </div>
        ) : (
          <div className="max-h-[340px] overflow-y-auto custom-scrollbar-vertical pr-1.5 space-y-2">
            {scopedEvidence.map((ev) => {
              const audit = extractCiEvidenceHygieneAudit(ev.metadata);
              return (
                <div
                  key={ev.id}
                  className="p-3 rounded-xl bg-bg-primary border border-border flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-1.5 py-0.5 rounded border border-accent/40 bg-accent/10 font-mono text-[10px] font-bold text-accent">
                        {ev.evidence_tier}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${getEvidenceSubjectBadgeClass(
                          ev.subject_type
                        )}`}
                      >
                        {getEvidenceSubjectLabel(ev.subject_type)}
                      </span>
                      <span className="font-semibold text-text-primary">{ev.title}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${getValidationBadgeClass(
                          ev.validation_status
                        )}`}
                      >
                        {ev.validation_status}
                      </span>
                      <button
                        type="button"
                        disabled={!canEdit || Boolean(busyAction)}
                        onClick={() => void onToggleCustomerConfirmed(ev)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                          ev.customer_confirmed
                            ? 'bg-emerald-500/12 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20'
                            : 'bg-bg-surface text-text-secondary border-border hover:border-accent/40'
                        }`}
                      >
                        {ev.customer_confirmed ? 'Customer Confirmed' : 'Mark Confirmed'}
                      </button>
                    </div>
                    <p className="text-xs text-text-secondary leading-relaxed">{ev.excerpt}</p>
                    <div className="text-[11px] text-text-secondary tabular-nums">
                      {ev.source_type}
                      {ev.source_reference ? ` · ${ev.source_reference}` : ''}
                      {` · Credibility ${ev.credibility_rating}/5 · ${ev.provenance_type} · ${formatCiDate(
                        ev.evidence_date || ev.updated_at
                      )}`}
                    </div>
                    {audit && (
                      <div className="mt-1.5 p-2 rounded-lg bg-bg-surface border border-border/80 space-y-1 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2 text-text-secondary tabular-nums">
                          <span className="font-semibold text-accent">AI Hygiene Audit</span>
                          {audit.recommended_tier && (
                            <span>
                              Suggested Tier:{' '}
                              <strong className="text-text-primary">{audit.recommended_tier}</strong>
                            </span>
                          )}
                          {audit.credibility_assessment !== null && (
                            <span>
                              Credibility:{' '}
                              <strong className="text-text-primary">
                                {audit.credibility_assessment}/5
                              </strong>
                            </span>
                          )}
                          {audit.evaluated_at && <span>{formatCiDate(audit.evaluated_at)}</span>}
                        </div>
                        {audit.contradiction_risk && (
                          <div className="text-amber-500">
                            <span className="font-semibold">Contradiction Risk: </span>
                            {audit.contradiction_risk}
                          </div>
                        )}
                        {audit.validation_next_step && (
                          <div className="text-text-secondary">
                            <span className="font-semibold text-text-primary">Next Step: </span>
                            {audit.validation_next_step}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => onDeleteEvidence(ev.id)}
                      aria-label={`Delete evidence ${ev.title}`}
                      className="p-1 rounded hover:bg-bg-surface text-text-secondary hover:text-rose-500 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
