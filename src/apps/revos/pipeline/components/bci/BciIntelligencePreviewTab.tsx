import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  Users
} from 'lucide-react';
import {
  BciExtractedIntelligence,
  BciExtractionMetadata,
  BciIntegrationRecord,
  BciStalenessInfo
} from '../../../types/pipeline';
import {
  formatAuthoritativeMoney,
  formatAuthoritativePayback,
  formatAuthoritativePercent,
  formatBciDateTime,
  getBcStatusPresentation
} from './bciFormatters';

export interface BciIntelligencePreviewTabProps {
  canEdit: boolean;
  featureAllowed: boolean;
  integration: BciIntegrationRecord | null;
  staleness: BciStalenessInfo | null;
  extracting: boolean;
  onExtractIntelligence: () => void;
  onRefreshIntelligence: () => void;
  onGoToSetupTab: () => void;
}

export const BciIntelligencePreviewTab: React.FC<BciIntelligencePreviewTabProps> = ({
  canEdit,
  featureAllowed,
  integration,
  staleness,
  extracting,
  onExtractIntelligence,
  onRefreshIntelligence,
  onGoToSetupTab
}) => {
  const isEnabled = Boolean(integration?.is_enabled);
  const selectedBcId = integration?.ve_business_case_id || null;
  const extracted = (integration?.extracted_intelligence || null) as BciExtractedIntelligence | null;
  const metadata = (integration?.extraction_metadata || null) as BciExtractionMetadata | null;
  const hasExtracted = Boolean(
    integration?.extracted_at && extracted && Object.keys(extracted).length > 0
  );

  if (!featureAllowed) {
    return (
      <div className="pt-3">
        <div className="p-5 bg-bg-primary border border-border rounded-xl text-xs text-text-secondary">
          Business Case Intelligence extraction and preview are available on Paid User accounts and above. Standard Pipeline Assessment remains active.
        </div>
      </div>
    );
  }

  if (!isEnabled) {
    return (
      <div className="pt-3">
        <div className="p-5 bg-bg-primary border border-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-text-secondary">
            Enable <span className="font-semibold text-text-primary">Include Business Case Intelligence</span> in{' '}
            <span className="font-semibold text-text-primary">Link &amp; Mode Setup</span> to extract structured intelligence from a Value Engineering business case.
          </div>
          <button
            type="button"
            onClick={onGoToSetupTab}
            className="px-3.5 py-2 rounded-xl bg-bg-surface border border-border text-xs font-semibold text-text-primary hover:border-accent/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Link &amp; Mode Setup
          </button>
        </div>
      </div>
    );
  }

  if (!selectedBcId) {
    return (
      <div className="pt-3">
        <div className="p-5 bg-bg-primary border border-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-text-secondary">
            No Value Engineering business case has been selected yet. Choose an eligible business case in{' '}
            <span className="font-semibold text-text-primary">Link &amp; Mode Setup</span>.
          </div>
          <button
            type="button"
            onClick={onGoToSetupTab}
            className="px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:bg-accent-hover transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Select Business Case
          </button>
        </div>
      </div>
    );
  }

  if (extracting && !hasExtracted) {
    return (
      <div className="pt-3">
        <div className="p-8 bg-bg-primary border border-border rounded-xl flex flex-col items-center justify-center gap-2 text-xs text-text-secondary">
          <RefreshCw className="h-5 w-5 text-accent animate-spin" />
          <span>Extracting structured Business Case Intelligence via Gemini...</span>
        </div>
      </div>
    );
  }

  if (!hasExtracted || !extracted) {
    return (
      <div className="pt-3">
        <div className="p-5 bg-bg-primary border border-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold text-text-primary">
              Business Case Selected — Intelligence Not Yet Extracted
            </div>
            <p className="text-xs text-text-secondary">
              Run intelligence extraction to pull business context, root causes, value drivers, authoritative VE financials, stakeholder value, and realization risks for {integration?.business_case_name || 'this business case'}.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={onExtractIntelligence}
              disabled={extracting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Extract Intelligence</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const fin = extracted.financial_summary;
  const statusInfo = getBcStatusPresentation(extracted.business_case_status || integration?.business_case_status);
  const bcContext = extracted.business_context;
  const problems = Array.isArray(extracted.business_problems) ? extracted.business_problems : [];
  const drivers = Array.isArray(extracted.value_drivers) ? extracted.value_drivers : [];
  const benefits = Array.isArray(extracted.business_benefits) ? extracted.business_benefits : [];
  const stakeholders = Array.isArray(extracted.stakeholder_value) ? extracted.stakeholder_value : [];
  const solutions = Array.isArray(extracted.solution_alignment) ? extracted.solution_alignment : [];
  const realization = extracted.value_realization;

  return (
    <div className="space-y-4 pt-3">
      {/* Staleness / Reliability Banner */}
      {staleness?.is_stale && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2 text-amber-300">
            <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {staleness.stale_reason ||
                'Value Engineering source data changed after this intelligence snapshot was extracted. Refresh recommended before running assessment.'}
            </span>
          </div>
          {canEdit && !staleness.ve_access_revoked && (
            <button
              type="button"
              onClick={onRefreshIntelligence}
              disabled={extracting}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {extracting ? 'Refreshing...' : 'Refresh Intelligence'}
            </button>
          )}
        </div>
      )}

      {extracted.reliability_warning && (
        <div className="p-3 rounded-xl bg-bg-primary border border-amber-500/30 flex items-start gap-2 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{extracted.reliability_warning}</span>
        </div>
      )}

      {/* Header Metadata Strip */}
      <div className="px-4 py-3 bg-bg-primary border border-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-bold text-text-primary">
            {extracted.business_case_name || integration?.business_case_name}
          </span>
          <span aria-hidden="true" className="text-text-secondary">·</span>
          <span className={`font-semibold ${statusInfo.textClass}`}>{statusInfo.label}</span>
          {extracted.business_case_version && (
            <>
              <span aria-hidden="true" className="text-text-secondary">·</span>
              <span className="font-mono tabular-nums text-text-secondary">
                v{extracted.business_case_version}
              </span>
            </>
          )}
          {metadata?.model_used && (
            <>
              <span aria-hidden="true" className="text-text-secondary">·</span>
              <span className="font-mono text-text-secondary">{metadata.model_used}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums text-[11px] text-text-secondary">
            Extracted {formatBciDateTime(extracted.retrieved_at || integration?.extracted_at)}
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={onRefreshIntelligence}
              disabled={extracting}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-bg-surface border border-border text-[11px] font-semibold text-text-primary hover:border-accent/50 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3 w-3 ${extracting ? 'animate-spin' : ''}`} />
              <span>{extracting ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 1. Quantified Business Value & Authoritative Financial Summary */}
      <div className="bg-bg-primary border border-border rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Authoritative Financial Summary
            </h3>
          </div>
          <span className="text-[11px] font-mono text-text-secondary">
            Pinned from VE Financial Calculation Run · Never recalculated in Pipeline
          </span>
        </div>

        {fin && fin.calculation_status === 'valid' ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono tabular-nums">
              <div className="p-3 rounded-lg bg-bg-surface border border-border/70">
                <div className="text-[10px] text-text-secondary">Total Benefits</div>
                <div className="text-sm font-bold text-emerald-400 mt-0.5">
                  {formatAuthoritativeMoney(fin.total_benefits, fin.currency)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-bg-surface border border-border/70">
                <div className="text-[10px] text-text-secondary">Total Cost (TCO)</div>
                <div className="text-sm font-bold text-text-primary mt-0.5">
                  {formatAuthoritativeMoney(fin.total_cost_of_ownership, fin.currency)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-bg-surface border border-border/70">
                <div className="text-[10px] text-text-secondary">Net Benefit</div>
                <div className="text-sm font-bold text-text-primary mt-0.5">
                  {formatAuthoritativeMoney(fin.net_benefit, fin.currency)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-bg-surface border border-border/70">
                <div className="text-[10px] text-text-secondary">ROI</div>
                <div className="text-sm font-bold text-accent mt-0.5">
                  {formatAuthoritativePercent(fin.roi)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-bg-surface border border-border/70">
                <div className="text-[10px] text-text-secondary">NPV</div>
                <div className="text-sm font-bold text-text-primary mt-0.5">
                  {formatAuthoritativeMoney(fin.npv, fin.currency)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-bg-surface border border-border/70">
                <div className="text-[10px] text-text-secondary">Payback / IRR</div>
                <div className="text-sm font-bold text-text-primary mt-0.5">
                  {formatAuthoritativePayback(fin.payback_period)}
                  {typeof fin.irr === 'number' ? ` / ${formatAuthoritativePercent(fin.irr)}` : ''}
                </div>
              </div>
            </div>
            {(fin.interpretation_notes || fin.calculation_run_id) && (
              <div className="text-xs text-text-secondary space-y-1">
                {fin.interpretation_notes && <p className="leading-relaxed">{fin.interpretation_notes}</p>}
                {fin.calculation_run_id && (
                  <div className="font-mono text-[11px] text-text-secondary">
                    Calc Run ID: {fin.calculation_run_id}
                    {fin.calculated_at ? ` · Calculated ${formatBciDateTime(fin.calculated_at)}` : ''}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="text-xs text-amber-400">
            Authoritative financial calculation run is unavailable for this business case version. Qualitative value drivers and business context remain active.
          </div>
        )}
      </div>

      {/* 2. Business Context & Objectives + 3. Value Realization Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Business Context & Objectives */}
        <div className="bg-bg-primary border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Business Context &amp; Objectives
            </h3>
          </div>
          {bcContext?.business_situation_summary && (
            <p className="text-xs text-text-secondary leading-relaxed">
              {bcContext.business_situation_summary}
            </p>
          )}
          <div className="space-y-2 text-xs">
            <div>
              <div className="font-semibold text-text-primary mb-1">Business Objectives</div>
              {bcContext?.business_objectives?.length ? (
                <ul className="space-y-1 text-text-secondary list-disc pl-4">
                  {bcContext.business_objectives.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              ) : (
                <div className="text-text-secondary">No explicit objectives recorded.</div>
              )}
            </div>
            {bcContext?.strategic_priorities?.length ? (
              <div>
                <div className="font-semibold text-text-primary mb-1">Strategic Priorities</div>
                <ul className="space-y-1 text-text-secondary list-disc pl-4">
                  {bcContext.strategic_priorities.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>

        {/* Value Realization Readiness */}
        <div className="bg-bg-primary border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Value Realization Readiness
            </h3>
          </div>
          <div className="space-y-2.5 text-xs">
            {realization?.milestones?.length ? (
              <div>
                <div className="font-semibold text-text-primary mb-1">Realization Milestones</div>
                <ul className="space-y-1 text-text-secondary list-disc pl-4">
                  {realization.milestones.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {realization?.assumptions?.length ? (
              <div>
                <div className="font-semibold text-text-primary mb-1">Key Assumptions</div>
                <ul className="space-y-1 text-text-secondary list-disc pl-4">
                  {realization.assumptions.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {realization?.dependencies?.length ? (
              <div>
                <div className="font-semibold text-text-primary mb-1">Dependencies</div>
                <ul className="space-y-1 text-text-secondary list-disc pl-4">
                  {realization.dependencies.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {realization?.risks?.length ? (
              <div>
                <div className="font-semibold text-amber-400 mb-1">Realization Risks</div>
                <ul className="space-y-1 text-text-secondary list-disc pl-4">
                  {realization.risks.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* 4. Customer Business Problems & Root Causes */}
      <div className="bg-bg-primary border border-border rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Customer Business Problems &amp; Root Causes ({problems.length})
            </h3>
          </div>
        </div>
        {problems.length === 0 ? (
          <div className="text-xs text-text-secondary">No business problems extracted.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {problems.map((p, idx) => (
              <div
                key={p.problem_id || idx}
                className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-secondary">
                  <span>{p.problem_id || `Problem #${idx + 1}`}</span>
                  <span>{p.validation_status || p.epistemic_classification || 'Unverified'}</span>
                </div>
                <div className="font-semibold text-text-primary leading-snug">{p.description}</div>
                {p.root_causes?.length > 0 && (
                  <div className="text-[11px] text-text-secondary">
                    <span className="font-semibold text-text-primary">Root Causes:</span>{' '}
                    {p.root_causes.join('; ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. Value Drivers & Quantified Benefit Streams */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-bg-primary border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Primary Value Drivers ({drivers.length})
            </h3>
          </div>
          {drivers.length === 0 ? (
            <div className="text-xs text-text-secondary">No value drivers extracted.</div>
          ) : (
            <div className="space-y-2.5">
              {drivers.map((d, idx) => (
                <div
                  key={d.value_driver_id || idx}
                  className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1 text-xs"
                >
                  <div className="font-semibold text-text-primary">{d.name}</div>
                  {d.description && <p className="text-text-secondary">{d.description}</p>}
                  {d.expected_improvements?.length > 0 && (
                    <div className="text-[11px] text-text-secondary">
                      Improvements: {d.expected_improvements.join('; ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-bg-primary border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Quantified Benefit Streams ({benefits.length})
            </h3>
          </div>
          {benefits.length === 0 ? (
            <div className="text-xs text-text-secondary">No quantified benefit streams extracted.</div>
          ) : (
            <div className="space-y-2.5">
              {benefits.map((b, idx) => (
                <div
                  key={b.benefit_id || idx}
                  className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">{b.benefit_type}</span>
                    {typeof b.value === 'number' && (
                      <span className="font-mono tabular-nums font-bold text-emerald-400">
                        {formatAuthoritativeMoney(b.value, b.currency || fin?.currency)}
                        {b.frequency ? ` / ${b.frequency}` : ''}
                      </span>
                    )}
                  </div>
                  <p className="text-text-secondary">{b.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 6. Stakeholder Value & 7. Solution Differentiation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-bg-primary border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Stakeholder Value Mapping ({stakeholders.length})
            </h3>
          </div>
          {stakeholders.length === 0 ? (
            <div className="text-xs text-text-secondary">No stakeholder value mappings recorded.</div>
          ) : (
            <div className="space-y-2.5">
              {stakeholders.map((s, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">
                      {s.stakeholder_role || 'Stakeholder'}
                    </span>
                    <span className="text-[11px] font-mono text-text-secondary">
                      {s.validation_status || s.epistemic_classification || 'Hypothesis'}
                    </span>
                  </div>
                  {s.business_priority && (
                    <div className="text-text-secondary">Priority: {s.business_priority}</div>
                  )}
                  {s.expected_value && (
                    <div className="text-text-secondary">Expected Value: {s.expected_value}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-bg-primary border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent shrink-0" />
            <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              Solution Alignment &amp; Differentiation ({solutions.length})
            </h3>
          </div>
          {solutions.length === 0 ? (
            <div className="text-xs text-text-secondary">No solution alignment items recorded.</div>
          ) : (
            <div className="space-y-2.5">
              {solutions.map((sa, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-bg-surface border border-border/70 rounded-lg space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">{sa.solution_capability}</span>
                    <span className="text-[11px] font-mono text-text-secondary">
                      {sa.differentiation_status}
                    </span>
                  </div>
                  {sa.differentiation_evidence?.length > 0 && (
                    <div className="text-text-secondary">
                      Evidence: {sa.differentiation_evidence.join('; ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
