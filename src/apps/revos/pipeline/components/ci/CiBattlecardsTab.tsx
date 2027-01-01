import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X
} from 'lucide-react';
import {
  CiBattlecardRecord,
  CiCompetitorRecord,
  CiEvidenceRecord
} from '../../../types/pipeline';
import {
  formatCiDate,
  formatFramingBlock,
  getReviewStatusBadgeClass
} from './ciStyles';

export interface CiBattlecardsTabProps {
  competitors: CiCompetitorRecord[];
  battlecards: CiBattlecardRecord[];
  evidence: CiEvidenceRecord[];
  selectedCompetitorId: string | null;
  onSelectCompetitor: (id: string) => void;
  canEdit: boolean;
  busyAction: string | null;
  onGenerateBattlecard: (competitorId: string, overwriteUserEdits?: boolean) => Promise<void>;
  onRefreshStaleBattlecards: (overwriteUserEdits?: boolean) => Promise<void>;
  onApproveBattlecard: (battlecardId: string) => Promise<void>;
}

function toStringList(items?: unknown[]): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
    .filter(Boolean);
}

export const CiBattlecardsTab: React.FC<CiBattlecardsTabProps> = ({
  competitors,
  battlecards,
  evidence,
  selectedCompetitorId,
  onSelectCompetitor,
  canEdit,
  busyAction,
  onGenerateBattlecard,
  onRefreshStaleBattlecards,
  onApproveBattlecard
}) => {
  const activeCompetitor = useMemo(
    () => competitors.find((c) => c.id === selectedCompetitorId) || competitors[0] || null,
    [competitors, selectedCompetitorId]
  );

  const activeBattlecard = useMemo(() => {
    if (!activeCompetitor) return null;
    return battlecards.find((b) => b.competitor_id === activeCompetitor.id) || null;
  }, [battlecards, activeCompetitor]);

  const staleCount = useMemo(
    () => battlecards.filter((b) => b.staleness_status === 'Requires Update').length,
    [battlecards]
  );

  const linkedEvidence = useMemo(() => {
    if (!activeBattlecard) return [];
    const ids = new Set(activeBattlecard.evidence_ids || []);
    if (ids.size > 0) {
      return evidence.filter((e) => ids.has(e.id));
    }
    return activeCompetitor
      ? evidence.filter((e) => e.competitor_id === activeCompetitor.id)
      : [];
  }, [activeBattlecard, evidence, activeCompetitor]);

  const [copied, setCopied] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState<null | { mode: 'single' | 'stale' }>(null);
  const [overwriteEdits, setOverwriteEdits] = useState(false);

  useEffect(() => {
    if (!confirmRegen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmRegen(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmRegen]);

  if (competitors.length === 0) {
    return (
      <div className="pt-3">
        <div className="p-6 rounded-xl border border-dashed border-border bg-bg-primary/40 text-center text-xs text-text-secondary">
          Add competitors in <strong className="text-text-primary">Competitive Landscape</strong> to generate battlecards.
        </div>
      </div>
    );
  }

  const payload = activeBattlecard?.battlecard_payload || {};
  const isStatusQuo = activeCompetitor?.competitor_type === 'Status Quo / No Decision';
  const isBuildInHouse =
    activeCompetitor?.competitor_type === 'Internal / Build-in-House Alternative';
  const costOfInactionText = formatFramingBlock(payload.cost_of_inaction_framing);
  const buildVsBuyText = formatFramingBlock(payload.build_vs_buy_framing);
  const isBusy = Boolean(busyAction);
  const isStale = activeBattlecard?.staleness_status === 'Requires Update';

  // Normalize canonical CI-P06 keys with graceful fallback to legacy keys
  const summaryOverview = payload.competitor_overview || payload.executive_summary || '';
  const ourAdvantages =
    toStringList(payload.our_competitive_advantages).length > 0
      ? payload.our_competitive_advantages
      : payload.where_we_win;
  const compVulnerabilities =
    toStringList(payload.competitor_vulnerabilities).length > 0
      ? payload.competitor_vulnerabilities
      : payload.competitor_weaknesses;
  const trapQuestions =
    toStringList(payload.trap_questions).length > 0
      ? payload.trap_questions
      : payload.landmines_to_set;
  const proofPoints =
    toStringList(payload.proof_points).length > 0
      ? payload.proof_points
      : payload.proof_points_required;
  const infoGaps =
    toStringList(payload.information_gaps).length > 0
      ? payload.information_gaps
      : payload.unknown_gaps;
  const compPositioning = payload.competitive_positioning || {};
  const hasPositioningBreakdown =
    toStringList(compPositioning.company_level_advantages).length > 0 ||
    toStringList(compPositioning.solution_level_advantages).length > 0 ||
    toStringList(compPositioning.combined_advantages).length > 0;

  const handleCopyMarkdown = async () => {
    if (!activeCompetitor || !activeBattlecard) return;
    const sections: string[] = [
      `# ${payload.battlecard_title || `Battlecard: ${activeCompetitor.competitor_name} (${activeCompetitor.competitor_type})`}`,
      payload.executive_summary ? `\n## Executive Summary\n${payload.executive_summary}` : '',
      payload.competitor_overview ? `\n## Competitor Overview\n${payload.competitor_overview}` : '',
      payload.why_customer_considers_them
        ? `\n## Why Customer Considers Them\n${payload.why_customer_considers_them}`
        : '',
      payload.threat_summary ? `\n## Threat Summary\n${payload.threat_summary}` : '',
      costOfInactionText ? `\n## Cost of Inaction Framing\n${costOfInactionText}` : '',
      buildVsBuyText ? `\n## Build vs. Buy Framing\n${buildVsBuyText}` : ''
    ];
    const listMap: Array<[string, unknown[] | undefined]> = [
      ['Our Competitive Advantages (Where We Win)', ourAdvantages],
      ['Company-Level Advantages', compPositioning.company_level_advantages],
      ['Solution-Level Advantages', compPositioning.solution_level_advantages],
      ['Combined Advantages', compPositioning.combined_advantages],
      ['Where We Are Vulnerable', payload.where_we_are_vulnerable],
      ['Key Differentiators', payload.key_differentiators],
      ['Competitor Strengths', payload.competitor_strengths],
      ['Competitor Vulnerabilities', compVulnerabilities],
      ['Likely Competitor Arguments', payload.likely_competitor_arguments],
      ['Recommended Counterarguments', payload.recommended_counterarguments],
      ['SWOT-Based Responses', payload.swot_based_responses],
      ['Customer-Facing Messages', payload.customer_facing_messages],
      ['Discovery Questions', payload.discovery_questions],
      ['Trap Questions & Landmines', trapQuestions],
      ['Landmines to Defuse', payload.landmines_to_defuse],
      ['Proof Points', proofPoints],
      ['Evidence Requirements', payload.evidence_requirements],
      ['Validation Requirements', payload.validation_requirements],
      ['Recommended Sales Actions', payload.recommended_sales_actions],
      ['Information Gaps', infoGaps]
    ];
    for (const [title, items] of listMap) {
      const clean = toStringList(items);
      if (clean.length > 0) {
        sections.push(`\n## ${title}\n${clean.map((i) => `- ${i}`).join('\n')}`);
      }
    }
    if (Array.isArray(payload.objection_handling) && payload.objection_handling.length > 0) {
      sections.push(
        `\n## Objection Handling\n${payload.objection_handling
          .map((item) =>
            typeof item === 'string'
              ? `- ${item}`
              : `- **${item.objection || 'Objection'}**: ${item.response || ''}`
          )
          .join('\n')}`
      );
    }

    try {
      await navigator.clipboard.writeText(sections.filter(Boolean).join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleConfirmRegen = async () => {
    const mode = confirmRegen?.mode;
    setConfirmRegen(null);
    if (!mode || !activeCompetitor) return;
    if (mode === 'single') {
      await onGenerateBattlecard(activeCompetitor.id, overwriteEdits);
    } else {
      await onRefreshStaleBattlecards(overwriteEdits);
    }
  };

  return (
    <div className="pt-3 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <select
            value={activeCompetitor?.id || ''}
            onChange={(e) => onSelectCompetitor(e.target.value)}
            aria-label="Select competitor battlecard"
            className="px-3 py-1.5 rounded-lg bg-bg-primary border border-border text-text-primary text-xs font-semibold focus:outline-none focus:border-accent"
          >
            {competitors.map((c) => {
              const bc = battlecards.find((b) => b.competitor_id === c.id);
              const suffix = bc
                ? bc.staleness_status === 'Requires Update'
                  ? ' · Needs Update'
                  : ' · Ready'
                : ' · Missing';
              return (
                <option key={c.id} value={c.id}>
                  {c.competitor_name} ({c.competitor_type}){suffix}
                </option>
              );
            })}
          </select>

          {activeBattlecard && (
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${getReviewStatusBadgeClass(
                activeBattlecard.review_status
              )}`}
            >
              {activeBattlecard.review_status}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeBattlecard && (
            <>
              <button
                type="button"
                onClick={() => void handleCopyMarkdown()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-secondary hover:text-text-primary hover:border-accent/40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-secondary hover:text-text-primary hover:border-accent/40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
            </>
          )}

          {canEdit && activeCompetitor && (
            <>
              {staleCount > 0 && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setOverwriteEdits(false);
                    setConfirmRegen({ mode: 'stale' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/15 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {busyAction === 'refresh_stale_battlecards' ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span className="tabular-nums">Refresh Stale ({staleCount})</span>
                </button>
              )}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  if (activeBattlecard) {
                    setOverwriteEdits(false);
                    setConfirmRegen({ mode: 'single' });
                  } else {
                    void onGenerateBattlecard(activeCompetitor.id, false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {busyAction === `battlecard_${activeCompetitor.id}` ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                )}
                <span>{activeBattlecard ? 'Regenerate' : 'Generate Battlecard'}</span>
              </button>
              {activeBattlecard?.id && activeBattlecard.review_status !== 'User Approved' && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onApproveBattlecard(activeBattlecard.id!)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Approve</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Explicit Requires Update Staleness Banner */}
      {isStale && activeBattlecard && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2 text-amber-500">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">Requires Update — Underlying Intelligence Changed</div>
              <div className="text-text-secondary">
                {Array.isArray(activeBattlecard.stale_reasons) &&
                activeBattlecard.stale_reasons.length > 0
                  ? activeBattlecard.stale_reasons.join('; ')
                  : 'Upstream profiles, evidence, comparison scores, or Competitive SWOT were updated since this battlecard was generated.'}
              </div>
            </div>
          </div>
          {canEdit && activeCompetitor && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setOverwriteEdits(false);
                setConfirmRegen({ mode: 'single' });
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-bold text-xs hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Refresh Battlecard
            </button>
          )}
        </div>
      )}

      {!activeBattlecard ? (
        <div className="p-6 rounded-xl border border-dashed border-border bg-bg-primary/40 text-center space-y-2">
          <p className="text-sm font-medium text-text-primary">
            No battlecard generated for {activeCompetitor?.competitor_name}
          </p>
          <p className="text-xs text-text-secondary">
            {isStatusQuo
              ? 'Generating this battlecard will automatically include Cost-of-Inaction framing.'
              : isBuildInHouse
                ? 'Generating this battlecard will automatically include Build-vs-Buy framing.'
                : 'Generate a battlecard grounded in your company/solution profiles, competitor profile, evidence ledger, dual comparison matrix, and Competitive SWOT.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3 print:text-black">
          {/* Positioning & Overview */}
          <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary tabular-nums">
              <span className="font-semibold text-text-primary uppercase tracking-wide">
                {payload.battlecard_title || `Positioning & Overview — ${activeCompetitor?.competitor_name}`}
              </span>
              <span>
                v{activeBattlecard.version_number ?? 1} ·{' '}
                {formatCiDate(activeBattlecard.generated_at || activeBattlecard.updated_at)}
              </span>
            </div>
            {summaryOverview && (
              <p className="text-xs text-text-primary leading-relaxed">{summaryOverview}</p>
            )}
            {payload.competitor_overview &&
              payload.executive_summary &&
              payload.competitor_overview !== payload.executive_summary && (
                <p className="text-xs text-text-secondary leading-relaxed">
                  {payload.executive_summary}
                </p>
              )}
            {(payload.why_customer_considers_them || payload.threat_summary) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-border/60 text-xs">
                {payload.why_customer_considers_them && (
                  <div>
                    <span className="font-semibold text-text-primary">Why Customer Considers Them: </span>
                    <span className="text-text-secondary">{payload.why_customer_considers_them}</span>
                  </div>
                )}
                {payload.threat_summary && (
                  <div>
                    <span className="font-semibold text-rose-500">Threat Summary: </span>
                    <span className="text-text-secondary">{payload.threat_summary}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Automatic Special Framing for Status Quo & Build-in-House */}
          {(isStatusQuo || costOfInactionText) && (
            <div className="p-4 rounded-xl bg-amber-500/8 border border-amber-500/30 space-y-1">
              <h4 className="text-xs font-bold text-amber-500">Cost of Inaction Framing</h4>
              <p className="text-xs text-text-primary whitespace-pre-line leading-relaxed">
                {costOfInactionText ||
                  'No Cost-of-Inaction framing generated yet. Regenerate this Status Quo battlecard to populate it.'}
              </p>
            </div>
          )}

          {(isBuildInHouse || buildVsBuyText) && (
            <div className="p-4 rounded-xl bg-sky-500/8 border border-sky-500/30 space-y-1">
              <h4 className="text-xs font-bold text-sky-500">Build vs. Buy Framing</h4>
              <p className="text-xs text-text-primary whitespace-pre-line leading-relaxed">
                {buildVsBuyText ||
                  'No Build-vs-Buy framing generated yet. Regenerate this Internal Alternative battlecard to populate it.'}
              </p>
            </div>
          )}

          {/* Company-Level vs Solution-Level vs Combined Positioning */}
          {hasPositioningBreakdown && (
            <div className="p-4 rounded-xl bg-bg-primary border border-accent/30 space-y-2.5">
              <h4 className="text-xs font-semibold text-accent uppercase tracking-wide">
                Competitive Positioning Breakdown
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <BattlecardListBox
                  title="Company-Level Advantages"
                  items={compPositioning.company_level_advantages}
                  tone="positive"
                />
                <BattlecardListBox
                  title="Solution-Level Advantages"
                  items={compPositioning.solution_level_advantages}
                  tone="positive"
                />
                <BattlecardListBox
                  title="Combined Advantages"
                  items={compPositioning.combined_advantages}
                  tone="positive"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <BattlecardListBox
              title="Our Competitive Advantages (Where We Win)"
              items={ourAdvantages}
              tone="positive"
            />
            <BattlecardListBox
              title="Where We Are Vulnerable"
              items={payload.where_we_are_vulnerable}
              tone="warning"
            />
            <BattlecardListBox title="Competitor Strengths" items={payload.competitor_strengths} />
            <BattlecardListBox
              title="Competitor Vulnerabilities"
              items={compVulnerabilities}
            />
            <BattlecardListBox
              title="Likely Competitor Arguments"
              items={payload.likely_competitor_arguments}
              tone="warning"
            />
            <BattlecardListBox
              title="Recommended Counterarguments"
              items={payload.recommended_counterarguments}
              tone="positive"
            />
            <BattlecardListBox
              title="SWOT-Based Responses"
              items={payload.swot_based_responses}
            />
            <BattlecardListBox
              title="Customer-Facing Messages"
              items={payload.customer_facing_messages}
            />
            <BattlecardListBox title="Key Differentiators" items={payload.key_differentiators} />
            <BattlecardListBox
              title="Discovery Questions"
              items={payload.discovery_questions}
            />
            <BattlecardListBox title="Trap Questions & Landmines" items={trapQuestions} />
            <BattlecardListBox title="Landmines to Defuse" items={payload.landmines_to_defuse} />
            <BattlecardListBox
              title="Recommended Sales Actions"
              items={payload.recommended_sales_actions}
            />
            <BattlecardListBox
              title="Information Gaps"
              items={infoGaps}
              tone="warning"
            />
          </div>

          {(toStringList(payload.evidence_requirements).length > 0 ||
            toStringList(payload.validation_requirements).length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <BattlecardListBox
                title="Evidence Requirements"
                items={payload.evidence_requirements}
              />
              <BattlecardListBox
                title="Validation Requirements"
                items={payload.validation_requirements}
              />
            </div>
          )}

          {Array.isArray(payload.objection_handling) && payload.objection_handling.length > 0 && (
            <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-2">
              <h4 className="text-xs font-semibold text-text-primary">Objection Handling</h4>
              <div className="space-y-2">
                {payload.objection_handling.map((item, idx) => (
                  <div
                    key={idx}
                    className="text-xs border-t border-border/60 first:border-t-0 pt-2 first:pt-0"
                  >
                    {typeof item === 'string' ? (
                      <p className="text-text-secondary">{item}</p>
                    ) : (
                      <>
                        <p className="font-semibold text-text-primary">{item.objection}</p>
                        <p className="text-text-secondary mt-0.5">{item.response}</p>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Proof Evidence Links */}
          {(toStringList(proofPoints).length > 0 || linkedEvidence.length > 0) && (
            <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-2.5">
              <h4 className="text-xs font-semibold text-text-primary">Proof Points &amp; Evidence Links</h4>
              {toStringList(proofPoints).length > 0 && (
                <ul className="list-disc list-inside space-y-1 text-xs text-text-secondary">
                  {toStringList(proofPoints).map((p, idx) => (
                    <li key={idx}>{p}</li>
                  ))}
                </ul>
              )}
              {linkedEvidence.length > 0 && (
                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <div className="text-[11px] font-medium text-text-secondary">
                    Linked Evidence Ledger Records ({linkedEvidence.length})
                  </div>
                  {linkedEvidence.map((ev) => (
                    <div key={ev.id} className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-1.5 py-0.5 rounded border border-accent/40 bg-accent/10 font-mono text-[10px] font-bold text-accent">
                        {ev.evidence_tier}
                      </span>
                      <span className="text-text-primary font-medium">{ev.title}</span>
                      {ev.source_reference && (
                        <span className="text-text-secondary text-[11px] truncate max-w-[260px]">
                          ({ev.source_reference})
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* In-Component Regeneration Confirmation Modal (portaled to body to prevent stacking-context freeze) */}
      {confirmRegen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ci-regen-bc-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setConfirmRegen(null);
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-bg-surface border border-border p-5 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <h3 id="ci-regen-bc-modal-title" className="text-sm font-bold text-text-primary">
                  {confirmRegen.mode === 'stale'
                    ? `Refresh ${staleCount} Stale Battlecard(s)?`
                    : `Regenerate ${activeCompetitor?.competitor_name} Battlecard?`}
                </h3>
                <button
                  type="button"
                  onClick={() => setConfirmRegen(null)}
                  aria-label="Close regeneration modal"
                  className="text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-text-secondary leading-relaxed">
                This will regenerate battlecard content using the latest competitor profile, verified evidence, and comparison matrix scores.
              </p>
              <label className="flex items-start gap-2.5 text-xs text-text-primary cursor-pointer p-2.5 rounded-lg bg-bg-primary border border-border">
                <input
                  type="checkbox"
                  checked={overwriteEdits}
                  onChange={(e) => setOverwriteEdits(e.target.checked)}
                  className="mt-0.5 accent-accent"
                />
                <span>
                  Overwrite saved user edits (leave unchecked to preserve manual customizations)
                </span>
              </label>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmRegen(null)}
                  className="px-3.5 py-2 text-xs font-medium rounded-xl border border-border text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmRegen()}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bg-accent text-black hover:opacity-90 cursor-pointer"
                >
                  Confirm Refresh
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

const BattlecardListBox: React.FC<{
  title: string;
  items?: unknown[];
  tone?: 'default' | 'positive' | 'warning';
}> = ({ title, items, tone = 'default' }) => {
  const clean = toStringList(items);
  if (clean.length === 0) return null;

  const headingClass =
    tone === 'positive'
      ? 'text-emerald-500'
      : tone === 'warning'
        ? 'text-amber-500'
        : 'text-text-primary';

  return (
    <div className="p-3.5 rounded-xl bg-bg-primary border border-border space-y-1.5">
      <h4 className={`text-xs font-semibold ${headingClass}`}>{title}</h4>
      <ul className="list-disc list-inside space-y-1 text-xs text-text-secondary leading-relaxed">
        {clean.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
};
