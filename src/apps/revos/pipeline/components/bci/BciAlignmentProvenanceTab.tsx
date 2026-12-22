import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitCompare,
  History,
  Info
} from 'lucide-react';
import {
  BciBvaSummary,
  BciIntegrationRecord,
  BciProvenanceSummary,
  PipelineAssessment,
  PipelineBusinessCaseSnapshotRecord
} from '../../../types/pipeline';
import {
  formatAuthoritativeMoney,
  formatAuthoritativePayback,
  formatAuthoritativePercent,
  formatBciDateTime,
  getBcStatusPresentation,
  getBvaConfidenceTextClass
} from './bciFormatters';

export interface BciAlignmentProvenanceTabProps {
  integration: BciIntegrationRecord | null;
  latestAssessment: PipelineAssessment | null;
  lastRunSummary: any;
  snapshots: PipelineBusinessCaseSnapshotRecord[];
}

export const BciAlignmentProvenanceTab: React.FC<BciAlignmentProvenanceTabProps> = ({
  integration,
  latestAssessment,
  lastRunSummary,
  snapshots
}) => {
  const latestSnapshot = snapshots?.[0] || null;
  const resolvedMode =
    lastRunSummary?.reasoning_mode ||
    latestAssessment?.reasoning_mode ||
    latestAssessment?.raw_reasoning_output?.reasoning_mode ||
    (latestSnapshot?.reasoning_mode === 'business_case_enhanced'
      ? 'business_case_enhanced'
      : 'standard');

  const resolvedBcUsed = Boolean(
    lastRunSummary?.business_case_used ||
      latestAssessment?.business_case_used ||
      latestAssessment?.raw_reasoning_output?.business_case_used ||
      (latestAssessment &&
        latestSnapshot &&
        String(latestSnapshot.assessment_id) === String(latestAssessment.assessment_id))
  );

  const bvaSummary: BciBvaSummary | null =
    lastRunSummary?.bva_summary ||
    latestAssessment?.bva_summary ||
    (latestAssessment?.raw_reasoning_output?.bva_summary as BciBvaSummary | undefined) ||
    latestSnapshot?.provenance_summary?.bva_summary ||
    null;

  const provenance: BciProvenanceSummary | null =
    lastRunSummary?.business_case_provenance ||
    latestAssessment?.business_case_provenance ||
    (latestAssessment?.raw_reasoning_output?.business_case_provenance as BciProvenanceSummary | undefined) ||
    latestSnapshot?.provenance_summary ||
    null;

  const hasAnyAssessment = Boolean(latestAssessment || lastRunSummary);
  const statusInfo = getBcStatusPresentation(
    provenance?.business_case_status || integration?.business_case_status
  );

  return (
    <div className="space-y-4 pt-3">
      {/* Assessment Business Value Alignment Summary */}
      {!hasAnyAssessment ? (
        <div className="p-5 bg-bg-primary border border-border rounded-xl flex items-start gap-3 text-xs">
          <Info className="h-4 w-4 text-accent shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-text-primary">
              No Pipeline Assessment Run Yet
            </div>
            <p className="text-text-secondary leading-relaxed">
              Once you run a Pipeline Assessment, Business Value Alignment (BVA-01 through BVA-06), cross-source evidence comparison, and immutable assessment provenance will appear here.
            </p>
          </div>
        </div>
      ) : resolvedMode === 'standard' && !resolvedBcUsed ? (
        <div className="p-5 bg-bg-primary border border-border rounded-xl flex items-start gap-3 text-xs">
          <Info className="h-4 w-4 text-text-secondary shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-text-primary">
              Business Case Intelligence was not used in this assessment (Standard Mode)
            </div>
            <p className="text-text-secondary leading-relaxed">
              Latest Assessment #{lastRunSummary?.sequence || latestAssessment?.assessment_sequence || 1} executed in Standard Pipeline Assessment mode using opportunity context and PADF evidence without Value Engineering inputs.
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-bg-primary border border-border rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-accent shrink-0" />
              <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
                Business Value Alignment (BVA-01 to BVA-06)
              </h3>
            </div>
            {bvaSummary?.alignment_confidence && (
              <span className="text-xs text-text-secondary">
                Alignment Confidence:{' '}
                <span className={`font-bold ${getBvaConfidenceTextClass(bvaSummary.alignment_confidence)}`}>
                  {bvaSummary.alignment_confidence}
                </span>
              </span>
            )}
          </div>

          {bvaSummary?.overall_alignment_summary && (
            <p className="text-xs text-text-primary leading-relaxed">
              {bvaSummary.overall_alignment_summary}
            </p>
          )}

          {/* Strengths / Weaknesses / Validation Requirements / Evidence Conflicts */}
          {bvaSummary && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1.5">
                <div className="font-semibold text-emerald-400">Key Value Strengths</div>
                {bvaSummary.key_value_strengths?.length ? (
                  <ul className="space-y-1 text-text-secondary list-disc pl-4">
                    {bvaSummary.key_value_strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-text-secondary">None recorded.</div>
                )}
              </div>

              <div className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1.5">
                <div className="font-semibold text-amber-400">Key Value Weaknesses</div>
                {bvaSummary.key_value_weaknesses?.length ? (
                  <ul className="space-y-1 text-text-secondary list-disc pl-4">
                    {bvaSummary.key_value_weaknesses.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-text-secondary">None recorded.</div>
                )}
              </div>

              <div className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1.5">
                <div className="font-semibold text-text-primary">Critical Validation Requirements</div>
                {bvaSummary.critical_validation_requirements?.length ? (
                  <ul className="space-y-1 text-text-secondary list-disc pl-4">
                    {bvaSummary.critical_validation_requirements.map((reqItem, i) => (
                      <li key={i}>{reqItem}</li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-text-secondary">None recorded.</div>
                )}
              </div>

              <div className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1.5">
                <div className="font-semibold text-red-400">Cross-Source Evidence Conflicts</div>
                {bvaSummary.evidence_conflicts?.length ? (
                  <ul className="space-y-1 text-text-secondary list-disc pl-4">
                    {bvaSummary.evidence_conflicts.map((conflict, i) => (
                      <li key={i}>{conflict}</li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex items-center gap-1.5 text-text-secondary">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span>No cross-source evidence conflicts detected.</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Authoritative Financial Snapshot used by BVA-03 */}
          {bvaSummary?.authoritative_financial_summary &&
            bvaSummary.authoritative_financial_summary.calculation_status === 'valid' && (
              <div className="p-3 bg-bg-surface border border-border/70 rounded-lg grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono tabular-nums text-xs">
                <div>
                  <div className="text-[10px] text-text-secondary">ROI (Pinned)</div>
                  <div className="font-bold text-accent">
                    {formatAuthoritativePercent(bvaSummary.authoritative_financial_summary.roi)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-text-secondary">NPV</div>
                  <div className="font-bold text-text-primary">
                    {formatAuthoritativeMoney(
                      bvaSummary.authoritative_financial_summary.npv,
                      bvaSummary.authoritative_financial_summary.currency
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-text-secondary">Payback</div>
                  <div className="font-bold text-text-primary">
                    {formatAuthoritativePayback(bvaSummary.authoritative_financial_summary.payback_period)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-text-secondary">Total Benefits</div>
                  <div className="font-bold text-emerald-400">
                    {formatAuthoritativeMoney(
                      bvaSummary.authoritative_financial_summary.total_benefits,
                      bvaSummary.authoritative_financial_summary.currency
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-text-secondary">TCO</div>
                  <div className="font-bold text-text-primary">
                    {formatAuthoritativeMoney(
                      bvaSummary.authoritative_financial_summary.total_cost_of_ownership,
                      bvaSummary.authoritative_financial_summary.currency
                    )}
                  </div>
                </div>
              </div>
            )}

          {/* 6 BVA Dimension Breakdown */}
          {Array.isArray(bvaSummary?.dimensions) && bvaSummary.dimensions.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {bvaSummary.dimensions.map((dim) => (
                <div
                  key={dim.dimension_id}
                  className="p-3.5 bg-bg-surface border border-border/70 rounded-xl space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-text-primary">
                      <span className="font-mono text-accent mr-1.5">{dim.dimension_id}</span>
                      {dim.dimension_name}
                    </div>
                    <span className={`font-semibold text-[11px] ${getBvaConfidenceTextClass(dim.confidence)}`}>
                      {dim.confidence}
                    </span>
                  </div>
                  <p className="text-text-secondary leading-relaxed">{dim.finding}</p>
                  {dim.information_gaps?.length > 0 && (
                    <div className="text-[11px] text-amber-400">
                      <span className="font-semibold">Gaps:</span> {dim.information_gaps.join('; ')}
                    </div>
                  )}
                  {(dim.supporting_evidence_ids?.length > 0 || dim.ve_reference_ids?.length > 0) && (
                    <div className="text-[10px] font-mono text-text-secondary pt-1 border-t border-border/50 flex flex-wrap gap-x-3 gap-y-1">
                      {dim.supporting_evidence_ids?.length > 0 && (
                        <span>Evidence: {dim.supporting_evidence_ids.join(', ')}</span>
                      )}
                      {dim.ve_reference_ids?.length > 0 && (
                        <span>VE Refs: {dim.ve_reference_ids.join(', ')}</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Provenance & Audit Trail */}
      <div className="bg-bg-primary border border-border rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Source Provenance &amp; Immutable Snapshots
            </h3>
          </div>
          <Link
            to="/product/revos/value-engineering"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accent-hover transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Value Engineering</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        {(provenance || integration?.ve_business_case_id) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs p-3 bg-bg-surface border border-border/70 rounded-lg">
            <div>
              <div className="text-[10px] text-text-secondary">Business Case</div>
              <div className="font-semibold text-text-primary mt-0.5 truncate">
                {provenance?.business_case_name || integration?.business_case_name || 'N/A'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-text-secondary">Status / Version</div>
              <div className="mt-0.5">
                <span className={`font-semibold ${statusInfo.textClass}`}>{statusInfo.label}</span>
                <span className="font-mono tabular-nums text-text-secondary ml-1.5">
                  v{provenance?.ve_business_case_version_number ?? provenance?.business_case_version ?? integration?.ve_business_case_version_number ?? '—'}
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10px] text-text-secondary">Prompt / Calc Run</div>
              <div className="font-mono text-[11px] text-text-primary mt-0.5 truncate">
                {provenance?.prompt_module_version || 'PA-PROMPT-BCI-001'}
                {provenance?.ve_calculation_run_id || integration?.ve_calculation_run_id
                  ? ` · ${String(provenance?.ve_calculation_run_id || integration?.ve_calculation_run_id).slice(0, 8)}`
                  : ''}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-text-secondary">Snapshot Timestamp</div>
              <div className="font-mono tabular-nums text-text-primary mt-0.5">
                {formatBciDateTime(
                  provenance?.captured_at ||
                    provenance?.extracted_at ||
                    integration?.extracted_at
                )}
              </div>
            </div>
          </div>
        )}

        {provenance?.reliability_warning && (
          <div className="flex items-start gap-2 text-xs text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{provenance.reliability_warning}</span>
          </div>
        )}

        {/* Historical Snapshot Records */}
        {snapshots.length > 0 ? (
          <div className="overflow-x-auto custom-scrollbar-horizontal-neutral">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border/70 text-[11px] text-text-secondary">
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Captured</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Mode</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Business Case</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Status</th>
                  <th className="py-2 pr-3 font-semibold whitespace-nowrap">Version</th>
                  <th className="py-2 font-semibold whitespace-nowrap">Assessment ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {snapshots.map((snap) => {
                  const snapStatus = getBcStatusPresentation(snap.business_case_status);
                  return (
                    <tr key={snap.id} className="text-text-secondary">
                      <td className="py-2 pr-3 font-mono tabular-nums whitespace-nowrap">
                        {formatBciDateTime(snap.captured_at)}
                      </td>
                      <td className="py-2 pr-3 font-medium text-text-primary whitespace-nowrap">
                        {snap.reasoning_mode === 'business_case_enhanced'
                          ? 'Business Case-Enhanced'
                          : 'Standard'}
                      </td>
                      <td className="py-2 pr-3 text-text-primary">
                        {snap.business_case_name || '—'}
                      </td>
                      <td className={`py-2 pr-3 font-semibold whitespace-nowrap ${snapStatus.textClass}`}>
                        {snapStatus.label}
                      </td>
                      <td className="py-2 pr-3 font-mono tabular-nums whitespace-nowrap">
                        {snap.ve_business_case_version_number != null
                          ? `v${snap.ve_business_case_version_number}`
                          : '—'}
                      </td>
                      <td className="py-2 font-mono text-[11px] whitespace-nowrap">
                        {snap.assessment_id}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-xs text-text-secondary">
            No immutable assessment Business Case snapshots recorded yet for this opportunity.
          </div>
        )}
      </div>
    </div>
  );
};
