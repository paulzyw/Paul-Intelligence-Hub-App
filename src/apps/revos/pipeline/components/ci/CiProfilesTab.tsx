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
  CI_EVIDENCE_TIERS,
  CI_PROVENANCE_TYPES,
  CI_VALIDATION_STATUSES,
  CiCompetitorRecord,
  CiEvidenceInput,
  CiEvidenceRecord,
  CiEvidenceSummary,
  CiEvidenceTier,
  CiProvenanceType,
  CiValidationStatus
} from '../../../types/pipeline';
import {
  formatCiDate,
  getReviewStatusBadgeClass,
  getValidationBadgeClass
} from './ciStyles';

export interface CiProfilesTabProps {
  competitors: CiCompetitorRecord[];
  evidence: CiEvidenceRecord[];
  evidenceSummary: CiEvidenceSummary | null;
  selectedCompetitorId: string | null;
  onSelectCompetitor: (id: string) => void;
  canEdit: boolean;
  busyAction: string | null;
  onSynthesizeProfile: (competitorId: string) => Promise<void>;
  onApproveCompetitor: (competitorId: string) => Promise<void>;
  onSaveEvidence: (input: CiEvidenceInput) => Promise<void>;
  onToggleCustomerConfirmed: (item: CiEvidenceRecord) => Promise<void>;
  onDeleteEvidence: (evidenceId: string) => Promise<void>;
  onEvaluateEvidence: () => Promise<void>;
}

const createEmptyEvidence = (competitorId: string | null): CiEvidenceInput => ({
  competitor_id: competitorId,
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

  const scopedEvidence = useMemo(() => {
    if (filterAllEvidence || !activeCompetitor) return evidence;
    return evidence.filter(
      (ev) => !ev.competitor_id || ev.competitor_id === activeCompetitor.id
    );
  }, [evidence, filterAllEvidence, activeCompetitor]);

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

      {/* 10-Dimension Profile Grid inside .custom-scrollbar-vertical */}
      {activeCompetitor && (
        <div className="max-h-[460px] overflow-y-auto custom-scrollbar-vertical pr-1.5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CI_COMPETITOR_PROFILE_DIMENSIONS.map((dim) => {
              const raw = activeCompetitor.dimensions_profile?.[dim.key];
              const entry = raw && typeof raw === 'object' ? raw : null;
              const summaryText =
                typeof raw === 'string'
                  ? raw
                  : typeof entry?.summary === 'string'
                    ? entry.summary
                    : '';
              const strengths = Array.isArray(entry?.strengths) ? entry.strengths : [];
              const weaknesses = Array.isArray(entry?.weaknesses) ? entry.weaknesses : [];
              const gaps = Array.isArray(entry?.unknown_gaps) ? entry.unknown_gaps : [];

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
                    {typeof entry?.confidence === 'number' && (
                      <span className="text-[11px] text-text-secondary tabular-nums shrink-0">
                        {Math.round(entry.confidence * (entry.confidence <= 1 ? 100 : 1))}%
                      </span>
                    )}
                  </div>

                  {summaryText ? (
                    <p className="text-xs text-text-primary leading-relaxed">{summaryText}</p>
                  ) : (
                    <p className="text-[11px] text-text-secondary italic">
                      Not yet synthesized. Add evidence below or click Synthesize 10D Profile.
                    </p>
                  )}

                  {strengths.length > 0 && (
                    <div className="text-[11px] text-text-secondary">
                      <span className="font-semibold text-emerald-500">Strengths: </span>
                      {strengths.join('; ')}
                    </div>
                  )}
                  {weaknesses.length > 0 && (
                    <div className="text-[11px] text-text-secondary">
                      <span className="font-semibold text-rose-500">Weaknesses: </span>
                      {weaknesses.join('; ')}
                    </div>
                  )}
                  {gaps.length > 0 && (
                    <div className="text-[11px] text-amber-500">
                      <span className="font-semibold">Unknown: </span>
                      {gaps.join('; ')}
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
            {scopedEvidence.map((ev) => (
              <div
                key={ev.id}
                className="p-3 rounded-xl bg-bg-primary border border-border flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-1.5 py-0.5 rounded border border-accent/40 bg-accent/10 font-mono text-[10px] font-bold text-accent">
                      {ev.evidence_tier}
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
