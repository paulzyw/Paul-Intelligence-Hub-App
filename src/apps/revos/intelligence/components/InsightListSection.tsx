import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { RIInsightRecord } from '../types/revenueIntelligence.types';
import { DOMAIN_LABELS, getConfidenceToneClass } from './riFormatters';

interface InsightListSectionProps {
  title: string;
  insights: RIInsightRecord[];
  emptyMessage?: string;
  onSelectInsight: (insight: RIInsightRecord) => void;
}

export const InsightListSection: React.FC<InsightListSectionProps> = ({
  title,
  insights,
  emptyMessage = 'Run Revenue Intelligence analysis to synthesize grounded findings for this scope.',
  onSelectInsight
}) => {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-text-primary">{title}</h3>
        <span className="text-xs font-mono tabular-nums text-text-secondary">
          {insights.length} {insights.length === 1 ? 'finding' : 'findings'}
        </span>
      </div>

      {insights.length === 0 ? (
        <div className="p-5 rounded-2xl border border-border bg-bg-surface text-xs text-text-secondary">
          {emptyMessage}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {insights.map((ins) => (
            <button
              key={ins.insight_uid}
              type="button"
              onClick={() => onSelectInsight(ins)}
              className="text-left p-5 rounded-2xl border border-border bg-bg-surface hover:border-accent/50 transition-colors flex flex-col justify-between gap-3 group"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-secondary">
                  <span className="truncate">
                    {ins.insight_code} · {DOMAIN_LABELS[ins.domain] || ins.domain}
                  </span>
                  <span className={`font-semibold shrink-0 ${getConfidenceToneClass(ins.confidence)}`}>
                    {ins.confidence}
                  </span>
                </div>
                <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors leading-snug">
                  {ins.title}
                </div>
                <p className="text-xs text-text-secondary leading-relaxed line-clamp-3">
                  {ins.summary}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border text-[11px] text-text-secondary">
                <span className="font-mono tabular-nums">
                  {ins.evidence_ids.length} evidence ref(s) · {ins.support_level} support
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-text-primary group-hover:text-accent">
                  Inspect
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
