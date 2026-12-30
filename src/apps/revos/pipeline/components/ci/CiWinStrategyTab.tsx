import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Crosshair,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target
} from 'lucide-react';
import {
  CiIntegrationEligibility,
  CiSnapshotRecord,
  CiWinStrategyAction,
  CiWinStrategyRecord
} from '../../../types/pipeline';
import {
  formatCiDate,
  getOverallStatusBadgeClass,
  getReviewStatusBadgeClass
} from './ciStyles';

export interface CiSyncedActionPreview {
  action_id?: string;
  action_description?: string;
  priority?: string;
  action_owner?: string;
}

export interface CiWinStrategyTabProps {
  winStrategy: CiWinStrategyRecord | null;
  eligibility: CiIntegrationEligibility | null;
  snapshots: CiSnapshotRecord[];
  competitorCount: number;
  canEdit: boolean;
  busyAction: string | null;
  syncFeedback?: string | null;
  lastSyncedActions?: CiSyncedActionPreview[];
  onGenerateWinStrategy: () => Promise<void>;
  onApproveWinStrategy: (winStrategyId: string) => Promise<void>;
  onSyncActionsToPipeline: () => Promise<void>;
}

function getPriorityBadgeClass(priority?: string): string {
  const p = String(priority || '').toUpperCase();
  if (p.includes('CRIT')) return 'bg-rose-500/12 text-rose-500 border-rose-500/30';
  if (p.includes('HIGH')) return 'bg-amber-500/12 text-amber-500 border-amber-500/30';
  if (p.includes('MED')) return 'bg-sky-500/12 text-sky-500 border-sky-500/30';
  return 'bg-bg-surface text-text-secondary border-border';
}

function getStanceBadgeClass(stance?: string): string {
  const s = String(stance || '').toLowerCase();
  if (s.includes('lead') || s.includes('advantag') || s.includes('strong') || s.includes('favorable')) {
    return 'bg-emerald-500/12 text-emerald-500 border-emerald-500/30';
  }
  if (s.includes('trail') || s.includes('behind') || s.includes('at risk') || s.includes('vulnerab')) {
    return 'bg-rose-500/12 text-rose-500 border-rose-500/30';
  }
  return 'bg-amber-500/12 text-amber-500 border-amber-500/30';
}

export const CiWinStrategyTab: React.FC<CiWinStrategyTabProps> = ({
  winStrategy,
  eligibility,
  snapshots,
  competitorCount,
  canEdit,
  busyAction,
  syncFeedback,
  lastSyncedActions = [],
  onGenerateWinStrategy,
  onApproveWinStrategy,
  onSyncActionsToPipeline
}) => {
  const payload = winStrategy?.win_strategy_payload || {};
  const isBusy = Boolean(busyAction);
  const isStale = winStrategy?.staleness_status === 'Requires Update';

  // Backend returns `included` & `exclusion_reason`; legacy types used `eligible` & `reason`.
  const isGateEligible = Boolean(eligibility?.eligible ?? eligibility?.included);
  const gateReason = eligibility?.reason || eligibility?.exclusion_reason || '';
  const gateStatus = eligibility?.workspace_status || '';
  const isGateRequiresUpdate = gateStatus === 'Requires Update' || Boolean(eligibility?.has_stale_inputs);
  const hasUsableBattlecards =
    Number(eligibility?.usable_counts?.battlecards ?? 0) > 0 ||
    (Array.isArray(eligibility?.battlecards_payload) && eligibility.battlecards_payload.length > 0);

  // Normalize canonical CI-P07 fields with graceful fallback to legacy keys
  const thesisText =
    payload.competitive_win_strategy_summary || payload.executive_win_thesis || '';
  const situationText = payload.competitive_situation || '';
  const primaryThreatText = payload.primary_competitive_threat || '';
  const positionObj = payload.our_competitive_position || null;
  const decisionPriorities = Array.isArray(payload.customer_decision_priorities)
    ? payload.customer_decision_priorities
    : [];
  const differentiators =
    Array.isArray(payload.priority_differentiators) && payload.priority_differentiators.length > 0
      ? payload.priority_differentiators
      : payload.offensive_plays;
  const threats =
    Array.isArray(payload.priority_threats) && payload.priority_threats.length > 0
      ? payload.priority_threats
      : payload.defensive_plays;
  const responseStrategies =
    Array.isArray(payload.competitive_response_strategies) &&
    payload.competitive_response_strategies.length > 0
      ? payload.competitive_response_strategies
      : payload.primary_battlegrounds;
  const riskMitigations =
    Array.isArray(payload.risk_mitigation_actions) && payload.risk_mitigation_actions.length > 0
      ? payload.risk_mitigation_actions
      : payload.key_risks_and_contingencies;
  const actions: CiWinStrategyAction[] =
    Array.isArray(payload.recommended_sales_actions) && payload.recommended_sales_actions.length > 0
      ? payload.recommended_sales_actions
      : Array.isArray(payload.recommended_actions)
        ? payload.recommended_actions
        : [];
  const intelligenceGaps =
    Array.isArray(payload.outstanding_intelligence_gaps) &&
    payload.outstanding_intelligence_gaps.length > 0
      ? payload.outstanding_intelligence_gaps
      : payload.unknown_gaps;
  const strategicLimitations = Array.isArray(payload.strategic_limitations)
    ? payload.strategic_limitations
    : [];
  const overallConfidence =
    typeof payload.overall_confidence === 'number' && payload.overall_confidence >= 1
      ? Math.min(5, Math.round(payload.overall_confidence))
      : null;

  return (
    <div className="pt-3 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-text-primary">Competitive Win Strategy</h3>
            {winStrategy && (
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${getReviewStatusBadgeClass(
                  winStrategy.review_status
                )}`}
              >
                {winStrategy.review_status}
              </span>
            )}
            {isStale && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/12 text-amber-500 border border-amber-500/30">
                <ShieldAlert className="h-3 w-3 shrink-0" />
                <span>Requires Update</span>
              </span>
            )}
          </div>
          <p className="text-xs text-text-secondary">
            Consolidated multi-competitor win thesis, threat neutralization plays, prioritized next actions, and PA integration gate.
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy || competitorCount === 0}
              onClick={onGenerateWinStrategy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyAction === 'generate_win_strategy' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-accent" />
              )}
              <span>{winStrategy ? 'Regenerate Strategy' : 'Generate Win Strategy'}</span>
            </button>
            <button
              type="button"
              disabled={isBusy || (!winStrategy && !hasUsableBattlecards)}
              onClick={onSyncActionsToPipeline}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent/50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyAction === 'sync_pa' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5 text-accent" />
              )}
              <span>Sync Actions to Pipeline</span>
            </button>
            {winStrategy?.id && winStrategy.review_status !== 'User Approved' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onApproveWinStrategy(winStrategy.id!)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approve</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Explicit Staleness Banner */}
      {isStale && winStrategy && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2 text-amber-500">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">Win Strategy Requires Update</div>
              <div className="text-text-secondary">
                {Array.isArray(winStrategy.stale_reasons) && winStrategy.stale_reasons.length > 0
                  ? winStrategy.stale_reasons.join('; ')
                  : 'Upstream competitors, evidence, scores, or battlecards changed since this win strategy was generated.'}
              </div>
            </div>
          </div>
          {canEdit && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onGenerateWinStrategy}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-bold text-xs hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Refresh Strategy
            </button>
          )}
        </div>
      )}

      {syncFeedback && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 text-emerald-500 font-semibold">
            <span>{syncFeedback}</span>
            {lastSyncedActions.length > 0 && (
              <span className="text-[11px] font-normal text-text-secondary">
                Live in Pipeline Assessment → Winning Strategy &amp; Actions
              </span>
            )}
          </div>
          {lastSyncedActions.length > 0 && (
            <ul className="space-y-1 border-t border-emerald-500/20 pt-2">
              {lastSyncedActions.map((act, idx) => (
                <li
                  key={act.action_id || idx}
                  className="flex items-start justify-between gap-2 text-[11px] text-text-primary"
                >
                  <span className="min-w-0">• {act.action_description}</span>
                  <span className="text-text-secondary shrink-0 whitespace-nowrap">
                    {[act.priority, act.action_owner].filter(Boolean).join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* PA Integration Gate Readiness */}
      {eligibility && (
        <div className="p-3.5 rounded-xl bg-bg-primary border border-border space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${
                  isGateEligible ? 'text-emerald-500' : 'text-text-secondary'
                }`}
              />
              <div className="min-w-0">
                <span className="font-semibold text-text-primary">
                  Pipeline Assessment Integration Gate:{' '}
                </span>
                <span
                  className={
                    isGateEligible ? 'text-emerald-500 font-semibold' : 'text-text-secondary font-medium'
                  }
                >
                  {isGateEligible ? 'Eligible (Will Inject on Next Run)' : 'Excluded'}
                </span>
                {gateReason && !isGateEligible && (
                  <span className="text-text-secondary"> — {gateReason}</span>
                )}
              </div>
            </div>
            {gateStatus && (
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${getOverallStatusBadgeClass(
                  gateStatus
                )}`}
              >
                {gateStatus}
              </span>
            )}
          </div>

          {isGateRequiresUpdate && (
            <p className="text-[11px] text-amber-500 leading-relaxed pl-6">
              One or more upstream CI items changed (profiles, evidence, comparison scores, battlecards, or win strategy). To clear <strong className="font-semibold">Requires Update</strong>: approve updated profiles/scores, click <strong className="font-semibold">Refresh Stale</strong> in Battlecards, then click <strong className="font-semibold">Regenerate Strategy</strong> here.
            </p>
          )}
        </div>
      )}

      {!winStrategy ? (
        <div className="p-6 rounded-xl border border-dashed border-border bg-bg-primary/40 text-center text-xs text-text-secondary">
          Generate a Competitive Win Strategy once your key competitors and battlecards are mapped.
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Executive Win Thesis Hero Banner */}
          <div className="p-4 sm:p-5 rounded-xl bg-bg-primary border border-accent/35 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-accent uppercase tracking-wide">
                  <Target className="h-3.5 w-3.5" />
                  Executive Win Thesis
                </span>
                {positionObj?.overall_stance && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${getStanceBadgeClass(
                      positionObj.overall_stance
                    )}`}
                  >
                    Stance: {positionObj.overall_stance}
                  </span>
                )}
                {overallConfidence !== null && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-medium border border-border bg-bg-surface text-text-secondary tabular-nums">
                    Confidence: {overallConfidence}/5
                  </span>
                )}
              </div>
              <span className="text-text-secondary tabular-nums">
                v{winStrategy.version_number ?? 1} ·{' '}
                {formatCiDate(winStrategy.generated_at || winStrategy.updated_at)}
              </span>
            </div>
            {thesisText && (
              <p className="text-sm text-text-primary leading-relaxed font-medium">
                {thesisText}
              </p>
            )}
            {situationText && (
              <p className="text-xs text-text-secondary leading-relaxed pt-1 border-t border-border/60">
                <strong className="text-text-primary font-semibold">Deal Situation: </strong>
                {situationText}
              </p>
            )}
          </div>

          {/* Primary Competitive Threat + Competitive Positioning */}
          {(primaryThreatText || payload.competitive_positioning) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {primaryThreatText && (
                <div className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/25 space-y-1.5">
                  <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-500">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Primary Competitive Threat
                  </h4>
                  <p className="text-xs text-text-primary leading-relaxed">{primaryThreatText}</p>
                </div>
              )}
              {payload.competitive_positioning && (
                <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-1.5">
                  <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                    <Compass className="h-3.5 w-3.5 text-accent shrink-0" />
                    Competitive Positioning
                  </h4>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {payload.competitive_positioning}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Our Competitive Position: Strongest Anchors vs Critical Vulnerabilities */}
          {positionObj &&
            ((positionObj.strongest_anchors?.length ?? 0) > 0 ||
              (positionObj.critical_vulnerabilities?.length ?? 0) > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <StrategyListCard
                  title="Strongest Win Anchors"
                  items={positionObj.strongest_anchors}
                  tone="positive"
                />
                <StrategyListCard
                  title="Critical Vulnerabilities to Protect"
                  items={positionObj.critical_vulnerabilities}
                  tone="warning"
                />
              </div>
            )}

          {/* Core Strategic Grids */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <StrategyListCard
              title="Customer Decision Priorities"
              items={decisionPriorities}
            />
            <StrategyListCard
              title="Priority Differentiators"
              items={differentiators}
              tone="positive"
            />
            <StrategyListCard
              title="Priority Threats"
              items={threats}
              tone="warning"
            />
            <StrategyListCard
              title="Competitive Response Strategies"
              items={responseStrategies}
            />
            <StrategyListCard
              title="Stakeholder Alignment Plan"
              items={payload.stakeholder_alignment_plan}
            />
            <StrategyListCard
              title="Proof & Validation Plan"
              items={payload.proof_and_validation_plan}
            />
          </div>

          {/* Status Quo Defeat & Build-vs-Buy Counter Plans */}
          {(payload.status_quo_defeat_plan || payload.build_vs_buy_counter_plan) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {payload.status_quo_defeat_plan && (
                <div className="p-4 rounded-xl bg-amber-500/6 border border-amber-500/25 space-y-1.5">
                  <h4 className="text-xs font-semibold text-amber-500">
                    Status Quo / No-Decision Defeat Plan
                  </h4>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {payload.status_quo_defeat_plan}
                  </p>
                </div>
              )}
              {payload.build_vs_buy_counter_plan && (
                <div className="p-4 rounded-xl bg-sky-500/6 border border-sky-500/25 space-y-1.5">
                  <h4 className="text-xs font-semibold text-sky-500">
                    Build-vs-Buy Counter-Plan
                  </h4>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {payload.build_vs_buy_counter_plan}
                  </p>
                </div>
              )}
            </div>
          )}

          {payload.pricing_and_commercial_strategy && (
            <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-1.5">
              <h4 className="text-xs font-semibold text-text-primary">
                Pricing &amp; Commercial Strategy
              </h4>
              <p className="text-xs text-text-secondary leading-relaxed">
                {payload.pricing_and_commercial_strategy}
              </p>
            </div>
          )}

          {riskMitigations && riskMitigations.length > 0 && (
            <StrategyListCard title="Risk Mitigation & Contingencies" items={riskMitigations} />
          )}

          {/* Execution Action Plan (canonical recommended_sales_actions) */}
          {actions.length > 0 && (
            <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                  <Crosshair className="h-3.5 w-3.5 text-accent" />
                  Prioritized Execution Playbook ({actions.length})
                </h4>
                <span className="text-[11px] text-text-secondary">
                  Click <strong className="text-text-primary">Sync Actions to Pipeline</strong> to push into Pipeline Actions
                </span>
              </div>
              <div className="divide-y divide-border/70">
                {actions.map((act, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-text-primary font-semibold min-w-0 flex-1 leading-snug">
                        {act.action}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {act.priority && (
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${getPriorityBadgeClass(
                              act.priority
                            )}`}
                          >
                            {act.priority}
                          </span>
                        )}
                        {act.timeframe && (
                          <span className="px-2 py-0.5 rounded-md border border-border bg-bg-surface text-[10px] text-text-secondary tabular-nums">
                            {act.timeframe}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-secondary">
                      {act.target_competitor && (
                        <span>
                          <strong className="text-text-primary font-medium">Target:</strong>{' '}
                          {act.target_competitor}
                        </span>
                      )}
                      {act.owner_role && (
                        <span>
                          <strong className="text-text-primary font-medium">Owner:</strong>{' '}
                          {act.owner_role}
                        </span>
                      )}
                    </div>
                    {act.strategic_rationale && (
                      <p className="text-[11px] text-text-secondary leading-relaxed">
                        <strong className="text-text-primary font-medium">Rationale: </strong>
                        {act.strategic_rationale}
                      </p>
                    )}
                    {act.expected_outcome && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 leading-relaxed">
                        <strong>Expected Outcome: </strong>
                        {act.expected_outcome}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Intelligence Gaps & Strategic Limitations */}
          {((intelligenceGaps && intelligenceGaps.length > 0) || strategicLimitations.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <StrategyListCard
                title="Outstanding Intelligence Gaps"
                items={intelligenceGaps}
                tone="warning"
              />
              <StrategyListCard
                title="Strategic Caveats & Limitations"
                items={strategicLimitations}
              />
            </div>
          )}
        </div>
      )}

      {/* Snapshot History */}
      {snapshots.length > 0 && (
        <div className="pt-2 border-t border-border/70 space-y-2">
          <h4 className="text-xs font-semibold text-text-primary">
            Assessment CI Snapshot History
          </h4>
          <div className="divide-y divide-border/70 border border-border rounded-xl bg-bg-primary max-h-[220px] overflow-y-auto custom-scrollbar-vertical">
            {snapshots.slice(0, 10).map((snap) => (
              <div
                key={snap.id}
                className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="text-text-primary font-medium tabular-nums">
                  {formatCiDate(snap.captured_at || snap.created_at)}
                </span>
                <span className="text-text-secondary truncate">
                  {snap.assessment_id ? `Assessment ${snap.assessment_id.slice(0, 12)}` : 'Snapshot'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${getOverallStatusBadgeClass(
                    snap.overall_status
                  )}`}
                >
                  {snap.overall_status || 'Recorded'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const StrategyListCard: React.FC<{
  title: string;
  items?: unknown[];
  tone?: 'default' | 'positive' | 'warning';
}> = ({ title, items, tone = 'default' }) => {
  const clean = Array.isArray(items)
    ? items.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).filter(Boolean)
    : [];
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
        {clean.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    </div>
  );
};
