import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import type {
  RIDataMaturityEvaluation,
  RIDomainId,
  RIMaturityInterpretation
} from '../types/revenueIntelligence.types';
import {
  formatShortDate,
  getMaturityToneClass,
  getReadinessLabel,
  getReadinessToneClass
} from './riFormatters';

interface DataMaturityReadinessPanelProps {
  maturity: RIDataMaturityEvaluation;
  interpretation?: RIMaturityInterpretation;
  compact?: boolean;
}

const DOMAIN_ORDER: RIDomainId[] = [
  'strategic',
  'qualification',
  'pipeline',
  'outcomes',
  'cross_engine'
];

export const DataMaturityReadinessPanel: React.FC<DataMaturityReadinessPanelProps> = ({
  maturity,
  interpretation,
  compact = false
}) => {
  const [expanded, setExpanded] = useState(!compact);

  return (
    <section className="rounded-2xl border border-border bg-bg-surface p-5 sm:p-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-base font-bold text-text-primary">
              Data Maturity &amp; Analytical Readiness
            </h2>
            <span className="text-xs font-mono text-text-secondary">
              Snapshot {formatShortDate(maturity.evaluated_at)}
            </span>
          </div>
          <p className="text-xs text-text-secondary max-w-2xl leading-relaxed">
            {maturity.sample_representativeness.sufficiency_summary}
          </p>
        </div>

        <div className="flex items-center gap-6 shrink-0">
          <div className="text-left md:text-right">
            <div className="text-[11px] font-medium text-text-secondary">Overall Score</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
              {maturity.overall_maturity_score}
              <span className="text-xs font-normal text-text-secondary"> / 100</span>
            </div>
          </div>
          <div className="text-left md:text-right">
            <div className="text-[11px] font-medium text-text-secondary">Maturity Level</div>
            <div className={`text-lg font-bold ${getMaturityToneClass(maturity.overall_maturity_level)}`}>
              {maturity.overall_maturity_level}
            </div>
          </div>
          {compact && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="p-2 rounded-xl border border-border text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-colors"
              aria-label={expanded ? 'Collapse maturity details' : 'Expand maturity details'}
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Domain Readiness Summary Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              <th className="py-2 pr-4">Analytical Domain</th>
              <th className="py-2 pr-4">Readiness</th>
              <th className="py-2 pr-4">Maturity</th>
              <th className="py-2 pr-4 text-right">Records</th>
              <th className="py-2">Analytical Coverage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-xs">
            {DOMAIN_ORDER.map((domainKey) => {
              const info = maturity.domain_readiness[domainKey];
              if (!info) return null;
              return (
                <tr key={domainKey}>
                  <td className="py-2.5 pr-4 font-semibold text-text-primary whitespace-nowrap">
                    {info.label}
                  </td>
                  <td className={`py-2.5 pr-4 font-semibold whitespace-nowrap ${getReadinessToneClass(info.readiness_status)}`}>
                    {getReadinessLabel(info.readiness_status)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                    {info.maturity_level} ({info.maturity_score})
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-text-primary">
                    {info.usable_record_count}
                  </td>
                  <td className="py-2.5 text-text-secondary leading-relaxed">
                    {info.reason}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {expanded && (
        <div className="space-y-5 pt-2 border-t border-border">
          {/* 7-Dimension Maturity Breakdown */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Seven-Dimension Maturity Breakdown
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {maturity.dimensions.map((dim) => (
                <div
                  key={dim.dimension_id}
                  className="p-3.5 rounded-xl border border-border bg-bg-primary/40 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text-primary">
                      {dim.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-text-secondary">
                      <span className={`font-bold ${getMaturityToneClass(dim.level)}`}>
                        {dim.level}
                      </span>{' '}
                      · {dim.score}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-border/70 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-accent transition-all"
                      style={{ width: `${Math.max(2, Math.min(100, dim.score))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    {dim.summary}
                  </p>
                  {dim.gaps.length > 0 && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-400">
                      Next gap: {dim.gaps[0]}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Gemini Maturity Interpretation if run generated */}
          {interpretation && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  What Data Supports Now
                </div>
                <ul className="space-y-1.5 text-xs text-text-secondary leading-relaxed list-disc pl-4">
                  {interpretation.what_data_supports_now.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  What Data Cannot Support Yet
                </div>
                <ul className="space-y-1.5 text-xs text-text-secondary leading-relaxed list-disc pl-4">
                  {interpretation.what_data_cannot_support_yet.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-xl border border-border bg-bg-primary/40 space-y-2">
                <div className="text-xs font-semibold text-text-primary">
                  Highest-Value Improvements
                </div>
                <ul className="space-y-1.5 text-xs text-text-secondary leading-relaxed list-disc pl-4">
                  {interpretation.highest_value_data_improvements.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Warnings & Dynamic Evolution Notice */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 p-3.5 rounded-xl border border-border bg-bg-primary/40 text-xs text-text-secondary">
            <div className="flex items-start gap-2.5">
              <Info className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-semibold text-text-primary">
                  Maturity evolves automatically as your RevOS usage grows.
                </span>
                {maturity.sample_representativeness.representativeness_warnings.length > 0 && (
                  <p className="text-[11px] leading-relaxed">
                    {maturity.sample_representativeness.representativeness_warnings.join(' · ')}
                  </p>
                )}
              </div>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-text-secondary shrink-0">
              Evidence verified: {maturity.sample_representativeness.verified_evidence_count} /{' '}
              {maturity.sample_representativeness.total_evidence_count}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
