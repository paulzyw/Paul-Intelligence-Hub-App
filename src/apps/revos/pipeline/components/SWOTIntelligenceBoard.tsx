import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Layers,
  AlertCircle,
  CheckCircle2,
  X,
  FileText,
  ShieldAlert
} from 'lucide-react';
import {
  PipelineSWOTResult,
  PipelineEvidence,
  PipelineEvidenceRelationship,
  SWOTCategory
} from '../../types/pipeline';
import { PipelineConfigService } from '../services/PipelineConfigService';
import {
  classifySwotBciAttribution,
  ResolvedAssessmentBciState
} from './bci/bciAttribution';
import { BciAttributionInline } from './bci/BciAttributionInline';
import {
  resolveRecordCiAttribution,
  ResolvedAssessmentCiState
} from './ci/ciAttribution';
import { CiSourceAttributionChip } from './ci/CiAttributionBadge';

export interface SWOTIntelligenceBoardProps {
  swotResults: PipelineSWOTResult[];
  evidence: PipelineEvidence[];
  evidenceRelationships?: PipelineEvidenceRelationship[];
  revenueMotionId: string;
  industryId: string;
  bciState?: ResolvedAssessmentBciState | null;
  ciState?: ResolvedAssessmentCiState | null;
}

const QUADRANT_CONFIG: Array<{
  type: SWOTCategory;
  title: string;
  subtitle: string;
  accentText: string;
  dotColor: string;
}> = [
  {
    type: 'strength',
    title: 'Strengths',
    subtitle: 'Internal deal advantages supported by verified proof',
    accentText: 'text-emerald-400',
    dotColor: 'bg-emerald-400'
  },
  {
    type: 'weakness',
    title: 'Weaknesses',
    subtitle: 'Internal gaps, missing proof, or execution constraints',
    accentText: 'text-amber-400',
    dotColor: 'bg-amber-400'
  },
  {
    type: 'opportunity',
    title: 'Opportunities',
    subtitle: 'External catalysts, urgency drivers, and expansion levers',
    accentText: 'text-sky-400',
    dotColor: 'bg-sky-400'
  },
  {
    type: 'threat',
    title: 'Threats',
    subtitle: 'External blockers, competitor moves, or procurement friction',
    accentText: 'text-red-400',
    dotColor: 'bg-red-400'
  }
];

export const SWOTIntelligenceBoard: React.FC<SWOTIntelligenceBoardProps> = ({
  swotResults,
  evidence,
  evidenceRelationships = [],
  revenueMotionId,
  industryId,
  bciState = null,
  ciState = null
}) => {
  const [layerFilter, setLayerFilter] = useState<
    'all' | 'universal_baseline' | 'revenue_motion_override' | 'industry_override'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFactor, setSelectedFactor] = useState<PipelineSWOTResult | null>(null);

  // Lock background scroll & support ESC key while SWOT Diagnostic Toolkit Modal is open
  useEffect(() => {
    if (!selectedFactor) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedFactor(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedFactor]);

  // Merge active 16 resolution baseline in case any factor didn't return in swotResults
  const resolvedBaseline = useMemo(
    () => PipelineConfigService.resolveActiveSWOTFactors(revenueMotionId, industryId),
    [revenueMotionId, industryId]
  );

  const normalizedFactors = useMemo(() => {
    if (swotResults.length > 0) return swotResults;
    return resolvedBaseline.active16Factors.map((f) => ({
      assessment_id: '',
      pipeline_id: '',
      factor_id: f.factor_type_id,
      factor_name: f.factor_name,
      factor_type: f.factor_classification,
      factor_layer: f.layer,
      strategic_impact: 3,
      evidence_confidence: 1,
      relevance: 3,
      urgency: 3,
      manageability: 3,
      winability_influence: 3,
      priority_level: 'medium' as const,
      assessment_state: 'INSUFFICIENT_EVIDENCE' as const,
      evaluation_rationale: f.factor_description,
      supporting_evidence_ids: [],
      contradicting_evidence_ids: [],
      related_padf_dimensions: f.related_padf_dimensions || []
    }));
  }, [swotResults, resolvedBaseline]);

  const getFactorLayerCategory = (
    f: PipelineSWOTResult
  ): 'universal_baseline' | 'revenue_motion_override' | 'industry_override' => {
    const fl = String(f.factor_layer || '').trim().toLowerCase();
    const fid = String(f.factor_id || '').trim();
    if (
      fl.includes('motion') ||
      fl.includes('revenue_motion') ||
      fid.startsWith('RM0') ||
      fid.startsWith('SWOT_RM_') ||
      fid.includes('_RM_')
    ) {
      return 'revenue_motion_override';
    }
    if (
      fl.includes('industry') ||
      fid.startsWith('IND_') ||
      fid.startsWith('SWOT_IND_') ||
      fid.includes('_IND_')
    ) {
      return 'industry_override';
    }
    return 'universal_baseline';
  };

  const layerCounts = useMemo(() => {
    const counts = {
      all: normalizedFactors.length,
      universal_baseline: 0,
      revenue_motion_override: 0,
      industry_override: 0
    };
    for (const f of normalizedFactors) {
      counts[getFactorLayerCategory(f)] += 1;
    }
    return counts;
  }, [normalizedFactors]);

  const filteredFactors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedFactors.filter((f) => {
      const cat = getFactorLayerCategory(f);
      if (layerFilter !== 'all' && cat !== layerFilter) return false;
      if (q) {
        return (
          f.factor_name.toLowerCase().includes(q) ||
          f.factor_id.toLowerCase().includes(q) ||
          (f.evaluation_rationale || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [normalizedFactors, layerFilter, searchQuery]);

  const evidenceMap = useMemo(() => {
    const map = new Map<string, PipelineEvidence>();
    evidence.forEach((ev) => {
      map.set(ev.evidence_instance_id, ev);
      if (ev.evidence_object_id) map.set(ev.evidence_object_id, ev);
    });
    return map;
  }, [evidence]);

  const layerLabel = (factor: PipelineSWOTResult) => {
    const cat = getFactorLayerCategory(factor);
    if (cat === 'universal_baseline') return 'Universal';
    if (cat === 'revenue_motion_override') return 'Motion';
    return 'Industry';
  };

  const stateLabel = (state: PipelineSWOTResult['assessment_state']) => {
    switch (state) {
      case 'EVALUATED':
        return { text: 'Evaluated', color: 'text-emerald-400' };
      case 'PARTIALLY_SUPPORTED':
        return { text: 'Partial Support', color: 'text-sky-400' };
      case 'CONTRADICTED':
        return { text: 'Contradicted', color: 'text-red-400' };
      default:
        return { text: 'Insufficient Evidence', color: 'text-amber-400' };
    }
  };

  const selectedApprovedMappings = useMemo(() => {
    if (!selectedFactor) return [];
    return PipelineConfigService.getApprovedMappingsForFactor(selectedFactor.factor_id);
  }, [selectedFactor]);

  const selectedRuntimeRelationships = useMemo(() => {
    if (!selectedFactor) return [];
    return evidenceRelationships.filter((r) => r.target_factor_id === selectedFactor.factor_id);
  }, [selectedFactor, evidenceRelationships]);

  const swotAttributionMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof classifySwotBciAttribution>>();
    if (!bciState?.bciActive) return map;
    normalizedFactors.forEach((factor) => {
      map.set(factor.factor_id, classifySwotBciAttribution(factor, bciState, evidence));
    });
    return map;
  }, [bciState, normalizedFactors, evidence]);

  const selectedFactorAttribution = selectedFactor
    ? swotAttributionMap.get(selectedFactor.factor_id) || null
    : null;

  return (
    <div className="space-y-5">
      {/* Header Filter Strip */}
      <div className="bg-bg-surface border border-border rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
            <Layers className="h-3.5 w-3.5 text-accent" />
            <span>
              16 Active Factor Hierarchy · {resolvedBaseline.canonicalRevenueMotionId} ·{' '}
              {resolvedBaseline.canonicalIndustryId}
            </span>
          </div>
          <p className="text-xs text-text-secondary">
            Ordinal 1–5 evaluation axes (Strategic Impact, Evidence Confidence, Urgency, Manageability, Winability Influence). Zero fabricated composite scores.
          </p>
          {bciState?.bciActive && (
            <p className="text-[11px] font-mono text-accent pt-0.5">
              Dual-Source Attribution active · PA Evidence vs. VE Business Case (
              {bciState.provenance?.business_case_name || 'Linked Business Case'})
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter factors..."
              className="pl-8 pr-3 py-1.5 bg-bg-primary border border-border rounded-xl text-xs text-text-primary focus:outline-none focus:border-accent w-44"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-bg-primary border border-border rounded-xl">
            {[
              { key: 'all', label: `All (${layerCounts.all})` },
              { key: 'universal_baseline', label: `Universal (${layerCounts.universal_baseline})` },
              { key: 'revenue_motion_override', label: `Motion (${layerCounts.revenue_motion_override})` },
              { key: 'industry_override', label: `Industry (${layerCounts.industry_override})` }
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setLayerFilter(tab.key as any)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layerFilter === tab.key
                    ? 'bg-accent text-black font-semibold'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4-Quadrant Active Factor Board */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {QUADRANT_CONFIG.map((quad) => {
          const items = filteredFactors.filter((f) => f.factor_type === quad.type);
          return (
            <div
              key={quad.type}
              className="bg-bg-surface border border-border rounded-2xl p-5 flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/60">
                <div className="flex items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${quad.dotColor}`} />
                  <div>
                    <h3 className={`text-sm font-bold ${quad.accentText}`}>
                      {quad.title} ({items.length})
                    </h3>
                    <p className="text-[11px] text-text-secondary">{quad.subtitle}</p>
                  </div>
                </div>
              </div>

              {items.length === 0 ? (
                <div className="py-8 text-center text-xs text-text-secondary">
                  No factors match the active filter in this quadrant.
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((factor) => {
                    const st = stateLabel(factor.assessment_state);
                    const isGap =
                      factor.assessment_state === 'INSUFFICIENT_EVIDENCE' ||
                      factor.evidence_confidence <= 2;

                    return (
                      <button
                        key={factor.factor_id}
                        type="button"
                        onClick={() => setSelectedFactor(factor)}
                        className="w-full text-left p-4 bg-bg-primary border border-border/80 hover:border-accent/50 rounded-xl transition-colors cursor-pointer space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="text-text-secondary truncate">
                            {factor.factor_id} · {layerLabel(factor)}
                          </span>
                          <span className={`font-semibold shrink-0 ${st.color}`}>
                            {st.text}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-bold text-text-primary leading-snug">
                            {factor.factor_name}
                          </div>
                          {isGap && (
                            <span
                              title="Evidence gap or low ordinal confidence"
                              className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-400 shrink-0"
                            >
                              <AlertCircle className="h-3.5 w-3.5" />
                              Gap
                            </span>
                          )}
                        </div>

                        {factor.evaluation_rationale && (
                          <p className="text-xs text-text-secondary leading-relaxed line-clamp-2">
                            {factor.evaluation_rationale}
                          </p>
                        )}

                        {bciState?.bciActive && (
                          <BciAttributionInline
                            attribution={swotAttributionMap.get(factor.factor_id)}
                            compact
                            showVeRefsToggle={false}
                          />
                        )}

                        {(() => {
                          const ciLabel = resolveRecordCiAttribution(
                            factor,
                            Boolean(ciState?.ciActive)
                          );
                          return ciLabel ? (
                            <div className="pt-0.5">
                              <CiSourceAttributionChip label={ciLabel} />
                            </div>
                          ) : null;
                        })()}

                        {/* Discrete Ordinal 1-5 Strip (never summed into fake composite) */}
                        <div className="pt-2 border-t border-border/50 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-text-secondary">
                          <span>
                            Impact: <strong className="text-text-primary">{factor.strategic_impact}/5</strong>
                          </span>
                          <span>
                            Conf:{' '}
                            <strong
                              className={
                                factor.evidence_confidence >= 4
                                  ? 'text-emerald-400'
                                  : factor.evidence_confidence <= 2
                                    ? 'text-amber-400'
                                    : 'text-text-primary'
                              }
                            >
                              {factor.evidence_confidence}/5
                            </strong>
                          </span>
                          <span>
                            Urgency: <strong className="text-text-primary">{factor.urgency}/5</strong>
                          </span>
                          <span className="uppercase text-[10px]">
                            Priority: {factor.priority_level}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Portal Diagnostic Toolkit Modal for Clicked SWOT Factor */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedFactor && (
              <div
                className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-xs"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setSelectedFactor(null);
                }}
              >
                <motion.div
                  initial={{ scale: 0.95, opacity: 0, y: 10 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.95, opacity: 0, y: 10 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="bg-bg-surface border border-border/80 rounded-2xl max-w-2xl w-full max-h-[82vh] p-6 sm:p-7 shadow-2xl relative flex flex-col my-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Modal Header */}
                  <div className="flex items-start justify-between border-b border-border/60 pb-4 shrink-0 gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded bg-accent/20 text-accent border border-accent/30">
                          {selectedFactor.factor_type}
                        </span>
                        <span className="text-[10px] font-mono text-text-secondary">
                          {selectedFactor.factor_id} · {layerLabel(selectedFactor)}
                        </span>
                        <span className={`text-[10px] font-mono font-bold ${stateLabel(selectedFactor.assessment_state).color}`}>
                          · {stateLabel(selectedFactor.assessment_state).text}
                        </span>
                      </div>
                      <h3 className="text-lg font-black text-text-primary tracking-tight">
                        {selectedFactor.factor_name}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedFactor(null)}
                      className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-all cursor-pointer shrink-0"
                      aria-label="Close SWOT factor toolkit"
                      title="Close Toolkit"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Scrollable Compact Toolkit Body */}
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1.5 mt-4">
                    {/* Six-Axis Ordinal Assessment (Compact 3-Column Grid) */}
                    <div className="space-y-2">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-text-secondary">
                        Six-Axis Ordinal Assessment (1–5 Scale)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {[
                          { label: 'Strategic Impact', val: selectedFactor.strategic_impact },
                          { label: 'Evidence Confidence', val: selectedFactor.evidence_confidence },
                          { label: 'Relevance', val: selectedFactor.relevance },
                          { label: 'Urgency', val: selectedFactor.urgency },
                          { label: 'Manageability', val: selectedFactor.manageability },
                          { label: 'Winability Influence', val: selectedFactor.winability_influence }
                        ].map((axis) => (
                          <div
                            key={axis.label}
                            className="p-2.5 bg-bg-primary rounded-xl border border-border/40 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-[11px] gap-1">
                              <span className="text-text-secondary truncate">{axis.label}</span>
                              <span className="font-mono font-bold tabular-nums text-text-primary shrink-0">
                                {axis.val}/5
                              </span>
                            </div>
                            <div className="flex gap-1">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <div
                                  key={n}
                                  className={`h-1 flex-1 rounded-full ${
                                    n <= axis.val ? 'bg-accent' : 'bg-border/60'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Gemini Factor Rationale */}
                    {selectedFactor.evaluation_rationale && (
                      <div className="p-3.5 rounded-xl bg-bg-primary/70 border border-border/40 space-y-1">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-accent">
                          AI Explanation &amp; Factor Rationale
                        </div>
                        <p className="text-xs text-text-primary leading-relaxed">
                          {selectedFactor.evaluation_rationale}
                        </p>
                      </div>
                    )}

                    {/* Business Case Dual-Source Attribution & VE References (Enhanced Mode Only) */}
                    {bciState?.bciActive && selectedFactorAttribution && (
                      <div className="p-3.5 rounded-xl bg-bg-primary/70 border border-border/40 space-y-2">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
                          Business Case Attribution &amp; Reliability
                        </div>
                        <BciAttributionInline
                          attribution={selectedFactorAttribution}
                          showVeRefsToggle={false}
                        />
                        <p className="text-xs text-text-secondary leading-relaxed">
                          {selectedFactorAttribution.rationale}
                        </p>
                        {selectedFactorAttribution.veReferences.length > 0 && (
                          <div className="space-y-1.5 pt-1 border-t border-border/50">
                            <div className="text-[10px] font-mono text-text-secondary uppercase">
                              Matched VE Business Case References ({selectedFactorAttribution.veReferences.length})
                            </div>
                            {selectedFactorAttribution.veReferences.map((ref) => (
                              <div
                                key={ref.refId}
                                className="p-2 bg-bg-surface/60 border border-border/50 rounded-lg text-xs space-y-0.5"
                              >
                                <div className="font-mono text-[10px] text-accent">
                                  {ref.refId} · {ref.category}
                                  {ref.epistemicStatus ? ` · ${ref.epistemicStatus}` : ''}
                                </div>
                                <div className="text-text-primary">{ref.label}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Supporting & Contradicting Evidence */}
                    <div className="grid grid-cols-1 gap-3">
                      <div className="p-3.5 rounded-xl bg-bg-primary/70 border border-border/40 space-y-2">
                        <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5" />
                          <span>
                            Supporting Evidence ({selectedFactor.supporting_evidence_ids?.length || 0})
                          </span>
                        </div>
                        {(selectedFactor.supporting_evidence_ids || []).length === 0 ? (
                          <p className="text-xs text-text-secondary italic">
                            No direct supporting evidence records linked yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {(selectedFactor.supporting_evidence_ids || []).map((id, idx) => {
                              const ev = evidenceMap.get(id);
                              return (
                                <div
                                  key={`${id}-${idx}`}
                                  className="p-2.5 bg-bg-surface/60 border border-border/50 rounded-lg space-y-0.5"
                                >
                                  <div className="flex items-center justify-between text-[10px] font-mono text-emerald-400">
                                    <span className="inline-flex items-center gap-1">
                                      <CheckCircle2 className="h-3 w-3" />
                                      {ev?.evidence_object_id || id}
                                    </span>
                                    {ev && <span>Confidence: {ev.evidence_confidence}%</span>}
                                  </div>
                                  <p className="text-xs text-text-primary leading-relaxed">
                                    {ev?.evidence_statement || `Linked evidence ID: ${id}`}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {(selectedFactor.contradicting_evidence_ids || []).length > 0 && (
                        <div className="p-3.5 rounded-xl bg-bg-primary/70 border border-red-500/25 space-y-2">
                          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>
                              Contradicting Evidence ({selectedFactor.contradicting_evidence_ids?.length})
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            {(selectedFactor.contradicting_evidence_ids || []).map((id, idx) => {
                              const ev = evidenceMap.get(id);
                              return (
                                <div
                                  key={`${id}-${idx}`}
                                  className="p-2.5 bg-bg-surface/60 border border-red-500/25 rounded-lg space-y-0.5"
                                >
                                  <div className="text-[10px] font-mono text-red-400">
                                    {ev?.evidence_object_id || id}
                                  </div>
                                  <p className="text-xs text-text-primary leading-relaxed">
                                    {ev?.evidence_statement || `Contradicting record: ${id}`}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Compact Runtime Evidence Relationships & Approved KB Mappings */}
                    {(selectedRuntimeRelationships.length > 0 || selectedApprovedMappings.length > 0) && (
                      <div className="p-3.5 rounded-xl bg-bg-primary/70 border border-border/40 space-y-2.5">
                        {selectedRuntimeRelationships.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                              Runtime Evidence Relationships ({selectedRuntimeRelationships.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedRuntimeRelationships.map((rel) => {
                                const ev = evidenceMap.get(rel.evidence_instance_id);
                                return (
                                  <span
                                    key={rel.relationship_id}
                                    className="px-2 py-1 rounded-md bg-bg-surface border border-border text-[10px] font-mono text-text-secondary"
                                    title={ev?.evidence_statement || ''}
                                  >
                                    <strong className="text-accent">{ev?.evidence_object_id || rel.evidence_instance_id}</strong>{' '}
                                    · {rel.runtime_relationship} ({rel.runtime_polarity})
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {selectedApprovedMappings.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
                              Approved KB Evidence Mappings ({selectedApprovedMappings.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedApprovedMappings.map((m) => (
                                <span
                                  key={m.mappingId}
                                  className="px-2 py-1 rounded-md bg-bg-surface border border-border text-[10px] font-mono text-text-secondary"
                                >
                                  {m.evidenceObjectId} · {m.mappingStrength}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="flex items-center justify-between gap-3 pt-4 mt-2 border-t border-border/40 shrink-0">
                    <span className="text-[11px] font-mono uppercase text-text-secondary">
                      Priority: <strong className="text-text-primary">{selectedFactor.priority_level}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedFactor(null)}
                      className="px-5 py-2 bg-accent hover:bg-accent-hover text-black font-black uppercase text-xs rounded-xl transition-all cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default SWOTIntelligenceBoard;
