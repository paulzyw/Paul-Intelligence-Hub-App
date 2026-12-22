import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GitCompare,
  History
} from 'lucide-react';
import { BciBvaDimensionResult } from '../../../types/pipeline';
import {
  formatAuthoritativeMoney,
  formatAuthoritativePayback,
  formatAuthoritativePercent,
  formatBciDateTime,
  getBcStatusPresentation,
  getBvaConfidenceTextClass
} from './bciFormatters';
import { getBvaDimensionRefs, ResolvedAssessmentBciState } from './bciAttribution';

export interface BciAssessmentResultOverviewProps {
  bciState: ResolvedAssessmentBciState;
}

export const BciAssessmentResultOverview: React.FC<BciAssessmentResultOverviewProps> = ({
  bciState
}) => {
  const [expandedDimensions, setExpandedDimensions] = useState<Record<string, boolean>>({});

  // Strict Standard Mode invariant: render nothing when Business Case Intelligence was not used
  if (!bciState.bciActive) return null;

  const { provenance, bvaSummary, authoritativeFinancials, bciSnapshot } = bciState;
  const bcName =
    provenance?.business_case_name ||
    bciSnapshot?.business_case_name ||
    'Linked Value Engineering Business Case';
  const bcStatus =
    provenance?.business_case_status || bciSnapshot?.business_case_status || 'unknown';
  const statusPresentation = getBcStatusPresentation(bcStatus);
  const bcVersion =
    provenance?.ve_business_case_version_number ??
    provenance?.business_case_version ??
    bciSnapshot?.ve_business_case_version_number;
  const calcRunId =
    provenance?.ve_calculation_run_id ||
    bciSnapshot?.ve_calculation_run_id ||
    authoritativeFinancials?.calculation_run_id;
  const veProjectId = provenance?.ve_project_id || bciSnapshot?.ve_project_id;
  const veProjectName = provenance?.ve_project_name;
  const veTargetUrl = veProjectId
    ? `/product/revos/value-engineering?projectId=${encodeURIComponent(veProjectId)}`
    : '/product/revos/value-engineering';

  const dimensions: BciBvaDimensionResult[] = Array.isArray(bvaSummary?.dimensions)
    ? bvaSummary.dimensions
    : [];

  const toggleDimension = (dimId: string) => {
    setExpandedDimensions((prev) => ({ ...prev, [dimId]: !prev[dimId] }));
  };

  return (
    <section className="bg-bg-surface border border-border rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Header: Mode + Historical BC Provenance */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-border/70">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-text-secondary">
            <span className="text-accent font-semibold">
              Business Case-Enhanced Pipeline Assessment
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${statusPresentation.textClass}`}>
              {statusPresentation.label}
            </span>
            {bcVersion != null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">BC v{bcVersion}</span>
              </>
            )}
            {provenance?.prompt_module_version && (
              <>
                <span aria-hidden="true">·</span>
                <span>{provenance.prompt_module_version}</span>
              </>
            )}
          </div>

          <h3 className="text-base sm:text-lg font-bold text-text-primary leading-snug">
            Business Value Alignment (BVA-01 to BVA-06) — {bcName}
          </h3>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary font-mono tabular-nums">
            {veProjectName && <span>VE Project: {veProjectName}</span>}
            {calcRunId && (
              <>
                {veProjectName && <span aria-hidden="true">·</span>}
                <span>Calc Run: {String(calcRunId).slice(0, 12)}</span>
              </>
            )}
            {(provenance?.captured_at || bciSnapshot?.captured_at) && (
              <>
                {(veProjectName || calcRunId) && <span aria-hidden="true">·</span>}
                <span>
                  Snapshot: {formatBciDateTime(provenance?.captured_at || bciSnapshot?.captured_at)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {bvaSummary?.alignment_confidence && (
            <div className="text-xs font-mono">
              <span className="text-text-secondary mr-1.5">Overall Alignment:</span>
              <span
                className={`font-bold uppercase ${getBvaConfidenceTextClass(
                  bvaSummary.alignment_confidence
                )}`}
              >
                {bvaSummary.alignment_confidence}
              </span>
            </div>
          )}

          <Link
            to={veTargetUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-bg-primary border border-border hover:border-accent/40 rounded-xl text-xs font-semibold text-accent transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open VE Project</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Unapproved / Draft / In-Review Reliability Warning */}
      {bciState.isUnapprovedBusinessCase && (
        <div className="p-3.5 bg-amber-500/10 border border-amber-500/35 rounded-xl flex items-start gap-2.5 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-semibold text-amber-300">
              Unapproved Business Case Reliability Notice ({statusPresentation.label})
            </div>
            <p className="text-text-secondary leading-relaxed">
              {provenance?.reliability_warning ||
                statusPresentation.helperNote ||
                'This assessment incorporated a draft or in-review business case. Treat unconfirmed value assumptions cautiously until approved in Value Engineering.'}
            </p>
          </div>
        </div>
      )}

      {/* Overall BVA Alignment Summary */}
      {bvaSummary?.overall_alignment_summary && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
            <GitCompare className="h-3.5 w-3.5 text-accent" />
            <span>Cross-Source Value Alignment Synthesis</span>
          </div>
          <p className="text-xs sm:text-sm text-text-primary leading-relaxed">
            {bvaSummary.overall_alignment_summary}
          </p>
        </div>
      )}

      {/* 4-Part Strategic Alignment Matrix: Strengths | Weaknesses | Validation Requirements | Evidence Conflicts */}
      {bvaSummary && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 bg-bg-primary border border-border/70 rounded-xl space-y-2">
            <div className="font-semibold text-emerald-400">Key Value Strengths</div>
            {bvaSummary.key_value_strengths?.length ? (
              <ul className="space-y-1.5 text-text-secondary list-disc pl-4 leading-relaxed">
                {bvaSummary.key_value_strengths.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <div className="text-text-secondary">No cross-source value strengths logged.</div>
            )}
          </div>

          <div className="p-4 bg-bg-primary border border-border/70 rounded-xl space-y-2">
            <div className="font-semibold text-amber-400">Key Value Weaknesses</div>
            {bvaSummary.key_value_weaknesses?.length ? (
              <ul className="space-y-1.5 text-text-secondary list-disc pl-4 leading-relaxed">
                {bvaSummary.key_value_weaknesses.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <div className="text-text-secondary">No critical value weaknesses flagged.</div>
            )}
          </div>

          <div className="p-4 bg-bg-primary border border-border/70 rounded-xl space-y-2">
            <div className="font-semibold text-text-primary">Critical Validation Requirements</div>
            {bvaSummary.critical_validation_requirements?.length ? (
              <ul className="space-y-1.5 text-text-secondary list-disc pl-4 leading-relaxed">
                {bvaSummary.critical_validation_requirements.map((reqItem, idx) => (
                  <li key={idx}>{reqItem}</li>
                ))}
              </ul>
            ) : (
              <div className="text-text-secondary">No additional validation requirements recorded.</div>
            )}
          </div>

          <div className="p-4 bg-bg-primary border border-border/70 rounded-xl space-y-2">
            <div className="font-semibold text-red-400">Cross-Source Evidence Conflicts</div>
            {bvaSummary.evidence_conflicts?.length ? (
              <ul className="space-y-1.5 text-text-secondary list-disc pl-4 leading-relaxed">
                {bvaSummary.evidence_conflicts.map((conflict, idx) => (
                  <li key={idx}>{conflict}</li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-1.5 text-text-secondary">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>No contradictions detected between PA Evidence and VE Business Case.</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Read-Only Authoritative VE Financial Summary (BVA-03 Grounding) */}
      {authoritativeFinancials && authoritativeFinancials.calculation_status === 'valid' && (
        <div className="p-4 bg-bg-primary border border-border/80 rounded-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-border/60">
            <div className="text-xs font-semibold text-text-primary">
              VE Model Results (Authoritative Read-Only — Pinned to BVA-03)
            </div>
            <div className="text-[11px] font-mono text-text-secondary tabular-nums">
              {authoritativeFinancials.calculation_run_id
                ? `Calculation Run: ${authoritativeFinancials.calculation_run_id}`
                : 'Validated VE Financial Run'}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 font-mono tabular-nums text-xs">
            <div>
              <div className="text-[11px] text-text-secondary">ROI</div>
              <div className="text-sm font-bold text-accent mt-0.5">
                {formatAuthoritativePercent(authoritativeFinancials.roi)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-text-secondary">NPV</div>
              <div className="text-sm font-bold text-text-primary mt-0.5">
                {formatAuthoritativeMoney(
                  authoritativeFinancials.npv,
                  authoritativeFinancials.currency
                )}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-text-secondary">IRR</div>
              <div className="text-sm font-bold text-text-primary mt-0.5">
                {formatAuthoritativePercent(authoritativeFinancials.irr)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-text-secondary">Payback</div>
              <div className="text-sm font-bold text-text-primary mt-0.5">
                {formatAuthoritativePayback(authoritativeFinancials.payback_period)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-text-secondary">Total Benefits</div>
              <div className="text-sm font-bold text-emerald-400 mt-0.5">
                {formatAuthoritativeMoney(
                  authoritativeFinancials.total_benefits,
                  authoritativeFinancials.currency
                )}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-text-secondary">Net Benefit / TCO</div>
              <div className="text-sm font-bold text-text-primary mt-0.5">
                {formatAuthoritativeMoney(
                  authoritativeFinancials.net_benefit ??
                    authoritativeFinancials.total_cost_of_ownership,
                  authoritativeFinancials.currency
                )}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-text-secondary">
            Values above come directly from the pinned Value Engineering calculation run without client-side recalculation.
          </div>
        </div>
      )}

      {/* BVA-01 through BVA-06 Dimension Grid with Expandable Details */}
      {dimensions.length > 0 && (
        <div className="space-y-3">
          <div className="text-xs font-semibold text-text-secondary">
            Six-Dimension Alignment Breakdown (BVA-01 to BVA-06)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {dimensions.map((dim) => {
              const isOpen = Boolean(expandedDimensions[dim.dimension_id]);
              const { veRefs, paEvidenceRefs } = getBvaDimensionRefs(dim);
              const dimStrengths = Array.isArray(dim.strengths) ? dim.strengths : [];
              const dimWeaknesses = Array.isArray(dim.weaknesses) ? dim.weaknesses : [];
              const dimAssumptions = Array.isArray(dim.assumptions) ? dim.assumptions : [];
              const dimGaps = Array.isArray(dim.information_gaps) ? dim.information_gaps : [];
              const dimImplications = Array.isArray(dim.strategic_implications)
                ? dim.strategic_implications
                : [];

              return (
                <div
                  key={dim.dimension_id}
                  className="p-4 bg-bg-primary border border-border/80 rounded-xl flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-text-primary leading-snug">
                        <span className="font-mono text-accent mr-1.5">{dim.dimension_id}</span>
                        {dim.dimension_name}
                      </div>
                      <span
                        className={`font-mono font-semibold uppercase text-[11px] shrink-0 ${getBvaConfidenceTextClass(
                          dim.confidence
                        )}`}
                      >
                        {dim.confidence}
                      </span>
                    </div>

                    <p className="text-text-secondary leading-relaxed">{dim.finding}</p>

                    {dimGaps.length > 0 && (
                      <div className="text-[11px] text-amber-400 leading-snug">
                        <span className="font-semibold">Gap:</span> {dimGaps[0]}
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-border/60 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-secondary tabular-nums">
                      <span>
                        Refs: {paEvidenceRefs.length} PA · {veRefs.length} VE
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleDimension(dim.dimension_id)}
                        className="inline-flex items-center gap-1 text-accent hover:text-accent-hover font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <span>{isOpen ? 'Hide Detail' : 'Inspect Detail'}</span>
                        {isOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="pt-2 border-t border-border/50 space-y-2.5 text-[11px]">
                        {dimStrengths.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-emerald-400">Strengths</div>
                            <ul className="list-disc pl-4 text-text-secondary space-y-0.5">
                              {dimStrengths.map((s, idx) => (
                                <li key={idx}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {dimWeaknesses.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-amber-400">Weaknesses</div>
                            <ul className="list-disc pl-4 text-text-secondary space-y-0.5">
                              {dimWeaknesses.map((w, idx) => (
                                <li key={idx}>{w}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {dimAssumptions.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-text-primary">Assumptions</div>
                            <ul className="list-disc pl-4 text-text-secondary space-y-0.5">
                              {dimAssumptions.map((a, idx) => (
                                <li key={idx}>{a}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {dimImplications.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-sky-400">AI Interpretation &amp; Implications</div>
                            <ul className="list-disc pl-4 text-text-secondary space-y-0.5">
                              {dimImplications.map((imp, idx) => (
                                <li key={idx}>{imp}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {(paEvidenceRefs.length > 0 || veRefs.length > 0) && (
                          <div className="font-mono text-[10px] text-text-secondary space-y-0.5">
                            {paEvidenceRefs.length > 0 && (
                              <div>PA Evidence: {paEvidenceRefs.join(', ')}</div>
                            )}
                            {veRefs.length > 0 && <div>VE References: {veRefs.join(', ')}</div>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Historical Snapshot Provenance Footer Strip */}
      <div className="pt-3 border-t border-border/60 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-text-secondary tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-text-primary font-semibold">
          <History className="h-3.5 w-3.5 text-accent" />
          <span>Historical BC Provenance</span>
        </span>
        {provenance?.snapshot_id && <span>Snapshot: {String(provenance.snapshot_id).slice(0, 12)}</span>}
        {provenance?.customer_match_method && <span>Match: {provenance.customer_match_method}</span>}
        {provenance?.source_fingerprint && (
          <span>Fingerprint: {String(provenance.source_fingerprint).slice(0, 12)}</span>
        )}
        <span>Standard PADF scores remain purely PA Evidence-driven.</span>
      </div>
    </section>
  );
};

export default BciAssessmentResultOverview;
