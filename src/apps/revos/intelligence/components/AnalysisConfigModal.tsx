import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, Play, X } from 'lucide-react';
import { EXECUTION_STAGE_LABELS } from '../hooks/useRevenueIntelligence';
import type {
  RIAnalysisConfigInput,
  RIDataMaturityEvaluation,
  RIDeterministicKPIs,
  RIDomainId,
  RIScopeType,
  RITimePeriod
} from '../types/revenueIntelligence.types';
import {
  VISIBILITY_SCOPE_OPTIONS,
  mapVisibilityScopeToRIScope,
  type RevOSVisibilityContext,
  type RevOSVisibilityScope
} from '../../utils/visibilityScope';
import { DOMAIN_LABELS, getReadinessLabel, getReadinessToneClass } from './riFormatters';

interface AnalysisConfigModalProps {
  open: boolean;
  onClose: () => void;
  initialConfig: RIAnalysisConfigInput;
  liveKpis: RIDeterministicKPIs | null;
  liveMaturity: RIDataMaturityEvaluation | null;
  isRunning: boolean;
  runningStageIndex: number;
  visibilityCtx?: RevOSVisibilityContext | null;
  currentVisibilityScope?: RevOSVisibilityScope;
  onExecute: (config: RIAnalysisConfigInput) => Promise<void>;
}

const ALL_DOMAINS: RIDomainId[] = [
  'strategic',
  'qualification',
  'pipeline',
  'outcomes',
  'cross_engine'
];

const TIME_PERIODS: RITimePeriod[] = [
  'Last 30 Days',
  'Last 90 Days',
  'Last 180 Days',
  'All Time',
  'Custom'
];

export const AnalysisConfigModal: React.FC<AnalysisConfigModalProps> = ({
  open,
  onClose,
  initialConfig,
  liveKpis,
  liveMaturity,
  isRunning,
  runningStageIndex,
  visibilityCtx,
  currentVisibilityScope,
  onExecute
}) => {
  const [config, setConfig] = useState<RIAnalysisConfigInput>(initialConfig);

  useEffect(() => {
    if (open) {
      const defaultScopeType: RIScopeType | undefined = currentVisibilityScope
        ? mapVisibilityScopeToRIScope(currentVisibilityScope)
        : initialConfig.scope_type;
      setConfig({
        ...initialConfig,
        ...(defaultScopeType ? { scope_type: defaultScopeType } : {})
      });
    }
  }, [open, initialConfig, currentVisibilityScope]);

  // Prevent background scrolling and support ESC key to close modal
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRunning) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, isRunning, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const toggleDomain = (domainId: RIDomainId) => {
    setConfig((prev) => {
      const exists = prev.selected_domains.includes(domainId);
      const nextDomains = exists
        ? prev.selected_domains.filter((d) => d !== domainId)
        : [...prev.selected_domains, domainId];
      return {
        ...prev,
        selected_domains: nextDomains.length > 0 ? nextDomains : [domainId]
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalConfig: RIAnalysisConfigInput = {
      ...config,
      selected_domains:
        config.analysis_scope === 'full' ? ALL_DOMAINS : config.selected_domains
    };
    await onExecute(finalConfig);
  };

  const filterOpts = liveKpis?.available_filter_options;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRunning) onClose();
      }}
    >
      <div
        className="bg-bg-surface border border-border/80 rounded-2xl max-w-2xl w-full max-h-[85vh] shadow-2xl relative flex flex-col my-auto overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <div>
            <h2 className="text-base font-bold text-text-primary">
              Run Cross-Engine Revenue Intelligence
            </h2>
            <p className="text-xs text-text-secondary">
              Configure scope, time horizon, and optional segments before Gemini reasoning runs.
            </p>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-colors disabled:opacity-40"
            aria-label="Close analysis modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isRunning ? (
          <div className="p-6 space-y-5 flex-1 overflow-y-auto">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-text-primary">
                Executing Revenue Intelligence Pipeline...
              </div>
              <p className="text-xs text-text-secondary">
                Computing deterministic metrics first, then synthesizing grounded findings via Gemini on Supabase Edge Functions.
              </p>
            </div>

            <div className="space-y-2.5">
              {EXECUTION_STAGE_LABELS.map((label, idx) => {
                const done = idx < runningStageIndex;
                const active = idx === runningStageIndex;
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-3 p-3 rounded-xl border text-xs ${
                      active
                        ? 'border-accent/50 bg-accent/5 text-text-primary font-semibold'
                        : done
                          ? 'border-border bg-bg-primary/40 text-text-primary'
                          : 'border-border/50 bg-bg-primary/20 text-text-secondary'
                    }`}
                  >
                    <div className="h-5 w-5 flex items-center justify-center shrink-0">
                      {done ? (
                        <Check className="h-4 w-4 text-emerald-500" />
                      ) : active ? (
                        <Loader2 className="h-4 w-4 text-accent animate-spin" />
                      ) : (
                        <span className="font-mono text-[11px]">{idx + 1}</span>
                      )}
                    </div>
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5 flex-1 overflow-y-auto">
            {/* Title */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-primary">
                Analysis Title (optional)
              </label>
              <input
                type="text"
                value={config.analysis_title || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, analysis_title: e.target.value }))}
                placeholder={`Revenue Intelligence (${config.time_period})`}
                className="w-full px-3.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent"
              />
            </div>

            {/* Scope + Time Period */}
            {visibilityCtx && visibilityCtx.allowedScopes.length > 1 && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-primary">
                  Organizational Data Scope
                </label>
                <select
                  value={
                    config.scope_type ||
                    mapVisibilityScopeToRIScope(currentVisibilityScope || visibilityCtx.defaultScope)
                  }
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      scope_type: e.target.value as RIScopeType
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-border bg-bg-primary text-xs font-semibold text-text-primary focus:outline-none focus:border-accent"
                >
                  {VISIBILITY_SCOPE_OPTIONS.filter((opt) =>
                    visibilityCtx.allowedScopes.includes(opt.value)
                  ).map((opt) => (
                    <option key={opt.riScope} value={opt.riScope}>
                      {opt.label} — {opt.description}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-text-secondary">
                  Only records authorized under your selected scope are aggregated and stamped onto this analysis run.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-primary">
                  Analysis Scope
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        analysis_scope: 'full',
                        selected_domains: ALL_DOMAINS
                      }))
                    }
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                      config.analysis_scope === 'full'
                        ? 'border-accent bg-accent/10 text-text-primary'
                        : 'border-border bg-bg-primary text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    Full Cross-Engine
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, analysis_scope: 'selected_domain' }))}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                      config.analysis_scope === 'selected_domain'
                        ? 'border-accent bg-accent/10 text-text-primary'
                        : 'border-border bg-bg-primary text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    Selected Domains
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-primary">
                  Time Window
                </label>
                <select
                  value={config.time_period}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      time_period: e.target.value as RITimePeriod
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                >
                  {TIME_PERIODS.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {config.time_period === 'Custom' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-text-primary">From Date</label>
                  <input
                    type="date"
                    value={config.date_from || ''}
                    onChange={(e) => setConfig((prev) => ({ ...prev, date_from: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-text-primary">To Date</label>
                  <input
                    type="date"
                    value={config.date_to || ''}
                    onChange={(e) => setConfig((prev) => ({ ...prev, date_to: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            )}

            {/* Selected Domains with Live Readiness Preview */}
            {config.analysis_scope === 'selected_domain' && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-text-primary">
                  Domains to Include
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ALL_DOMAINS.map((domainId) => {
                    const checked = config.selected_domains.includes(domainId);
                    const readiness = liveMaturity?.domain_readiness[domainId];
                    return (
                      <button
                        key={domainId}
                        type="button"
                        onClick={() => toggleDomain(domainId)}
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-left transition-colors ${
                          checked
                            ? 'border-accent bg-accent/10'
                            : 'border-border bg-bg-primary/50 opacity-75'
                        }`}
                      >
                        <span className="text-xs font-semibold text-text-primary">
                          {DOMAIN_LABELS[domainId]}
                        </span>
                        {readiness && (
                          <span className={`text-[11px] font-medium ${getReadinessToneClass(readiness.readiness_status)}`}>
                            {getReadinessLabel(readiness.readiness_status)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dynamic Workspace Filters (only real options from DB) */}
            {filterOpts &&
              (filterOpts.industries.length > 0 ||
                filterOpts.segments.length > 0 ||
                filterOpts.revenue_motions.length > 0 ||
                filterOpts.gtm_strategies.length > 0) && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-text-primary">
                    Optional Scope Filters
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filterOpts.industries.length > 0 && (
                      <select
                        value={config.filters.industry || ''}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            filters: { ...prev.filters, industry: e.target.value || undefined }
                          }))
                        }
                        className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                      >
                        <option value="">All Industries</option>
                        {filterOpts.industries.map((ind) => (
                          <option key={ind} value={ind}>
                            {ind}
                          </option>
                        ))}
                      </select>
                    )}
                    {filterOpts.segments.length > 0 && (
                      <select
                        value={config.filters.segment || ''}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            filters: { ...prev.filters, segment: e.target.value || undefined }
                          }))
                        }
                        className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                      >
                        <option value="">All Segments</option>
                        {filterOpts.segments.map((seg) => (
                          <option key={seg} value={seg}>
                            {seg}
                          </option>
                        ))}
                      </select>
                    )}
                    {filterOpts.revenue_motions.length > 0 && (
                      <select
                        value={config.filters.revenue_motion || ''}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            filters: { ...prev.filters, revenue_motion: e.target.value || undefined }
                          }))
                        }
                        className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                      >
                        <option value="">All Revenue Motions</option>
                        {filterOpts.revenue_motions.map((rm) => (
                          <option key={rm} value={rm}>
                            {rm}
                          </option>
                        ))}
                      </select>
                    )}
                    {filterOpts.gtm_strategies.length > 0 && (
                      <select
                        value={config.filters.gtm_strategy_id || ''}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            filters: { ...prev.filters, gtm_strategy_id: e.target.value || undefined }
                          }))
                        }
                        className="px-3 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary"
                      >
                        <option value="">All GTMOS Strategies</option>
                        {filterOpts.gtm_strategies.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

            {/* Follow-up Question */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-primary">
                Executive Focus Question (optional)
              </label>
              <textarea
                rows={2}
                value={config.follow_up_question || ''}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, follow_up_question: e.target.value }))
                }
                placeholder="e.g., Why are enterprise deals stalling before technical validation?"
                className="w-full px-3.5 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-accent resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-text-secondary hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-black text-xs font-bold hover:opacity-90 transition-opacity"
              >
                <Play className="h-3.5 w-3.5" />
                Execute Analysis
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
};
