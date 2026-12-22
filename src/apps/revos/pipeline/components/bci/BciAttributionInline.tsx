import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { BciItemAttribution, BciClaimReliabilityType, BciSourceAttributionType } from './bciAttribution';

export interface BciAttributionInlineProps {
  attribution: BciItemAttribution | null | undefined;
  compact?: boolean;
  showVeRefsToggle?: boolean;
}

const getSourceTextClass = (sourceType: BciSourceAttributionType): string => {
  if (sourceType === 'PA Evidence + VE Business Case') return 'text-accent';
  if (sourceType === 'VE Business Case') return 'text-sky-400';
  return 'text-text-secondary';
};

const getReliabilityTextClass = (reliability: BciClaimReliabilityType): string => {
  if (reliability === 'Evidence-Backed') return 'text-emerald-400';
  if (reliability === 'Assumption') return 'text-amber-400';
  return 'text-red-400';
};

export const BciAttributionInline: React.FC<BciAttributionInlineProps> = ({
  attribution,
  compact = false,
  showVeRefsToggle = true
}) => {
  const [expanded, setExpanded] = useState(false);

  // Strict Standard Mode invariant: render nothing when attribution is null
  if (!attribution) return null;

  const hasVeRefs = attribution.veReferences.length > 0;
  const hasBvaDims = attribution.bvaDimensionIds.length > 0;

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      <div
        className={`flex flex-wrap items-center gap-x-2 gap-y-1 font-mono ${
          compact ? 'text-[10px]' : 'text-[11px]'
        } text-text-secondary`}
        title={attribution.rationale}
      >
        <span className="text-text-secondary/80">Source:</span>
        <span className={`font-semibold whitespace-nowrap ${getSourceTextClass(attribution.sourceType)}`}>
          {attribution.sourceType}
        </span>

        <span aria-hidden="true">·</span>

        <span className="text-text-secondary/80">Reliability:</span>
        <span
          className={`font-semibold whitespace-nowrap ${getReliabilityTextClass(attribution.claimReliability)}`}
        >
          {attribution.claimReliability}
        </span>

        {hasBvaDims && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-text-secondary tabular-nums whitespace-nowrap">
              BVA: {attribution.bvaDimensionIds.join(', ')}
            </span>
          </>
        )}

        {showVeRefsToggle && hasVeRefs && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 text-accent hover:text-accent-hover font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>VE Refs ({attribution.veReferences.length})</span>
              {expanded ? (
                <ChevronUp className="h-3 w-3 shrink-0" />
              ) : (
                <ChevronDown className="h-3 w-3 shrink-0" />
              )}
            </button>
          </>
        )}
      </div>

      {expanded && hasVeRefs && (
        <div className="pl-2.5 border-l border-border/70 space-y-1 text-[11px]">
          {attribution.veReferences.map((ref) => (
            <div key={ref.refId} className="text-text-secondary leading-snug">
              <span className="font-mono text-accent mr-1.5">{ref.refId}</span>
              <span className="text-text-primary font-medium">{ref.label}</span>
              {ref.category && (
                <span className="text-text-secondary/80 ml-1.5">({ref.category})</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default BciAttributionInline;
