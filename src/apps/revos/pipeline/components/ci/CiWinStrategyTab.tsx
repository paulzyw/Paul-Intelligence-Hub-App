import React from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import {
  CiIntegrationEligibility,
  CiSnapshotRecord,
  CiWinStrategyRecord
} from '../../../types/pipeline';
import {
  formatCiDate,
  getOverallStatusBadgeClass,
  getReviewStatusBadgeClass
} from './ciStyles';

export interface CiWinStrategyTabProps {
  winStrategy: CiWinStrategyRecord | null;
  eligibility: CiIntegrationEligibility | null;
  snapshots: CiSnapshotRecord[];
  competitorCount: number;
  canEdit: boolean;
  busyAction: string | null;
  syncFeedback?: string | null;
  onGenerateWinStrategy: () => Promise<void>;
  onApproveWinStrategy: (winStrategyId: string) => Promise<void>;
  onSyncActionsToPipeline: () => Promise<void>;
}

export const CiWinStrategyTab: React.FC<CiWinStrategyTabProps> = ({
  winStrategy,
  eligibility,
  snapshots,
  competitorCount,
  canEdit,
  busyAction,
  syncFeedback,
  onGenerateWinStrategy,
  onApproveWinStrategy,
  onSyncActionsToPipeline
}) => {
  const payload = winStrategy?.win_strategy_payload || {};
  const isBusy = Boolean(busyAction);
  const isStale = winStrategy?.staleness_status === 'Requires Update';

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
            Consolidated multi-competitor win thesis, stakeholder counter-strategy, concrete next actions, and PA integration gate.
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
              disabled={isBusy || (!winStrategy && !eligibility?.usable_counts?.battlecards)}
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
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-500">
          {syncFeedback}
        </div>
      )}

      {/* PA Integration Gate Readiness */}
      {eligibility && (
        <div className="p-3.5 rounded-xl bg-bg-primary border border-border flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck
              className={`h-4 w-4 shrink-0 ${
                eligibility.eligible ? 'text-emerald-500' : 'text-text-secondary'
              }`}
            />
            <div className="min-w-0">
              <span className="font-semibold text-text-primary">
                Pipeline Assessment Integration Gate:{' '}
              </span>
              <span className={eligibility.eligible ? 'text-emerald-500 font-medium' : 'text-text-secondary'}>
                {eligibility.eligible ? 'Eligible (Will Inject on Next Run)' : 'Excluded'}
              </span>
              {eligibility.reason && !eligibility.eligible && (
                <span className="text-text-secondary"> — {eligibility.reason}</span>
              )}
            </div>
          </div>
          {eligibility.workspace_status && (
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${getOverallStatusBadgeClass(
                eligibility.workspace_status
              )}`}
            >
              {eligibility.workspace_status}
            </span>
          )}
        </div>
      )}

      {!winStrategy ? (
        <div className="p-6 rounded-xl border border-dashed border-border bg-bg-primary/40 text-center text-xs text-text-secondary">
          Generate a Competitive Win Strategy once your key competitors and battlecards are mapped.
        </div>
      ) : (
        <div className="space-y-3">
          {payload.executive_win_thesis && (
            <div className="p-4 rounded-xl bg-bg-primary border border-accent/35 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-text-secondary tabular-nums">
                <span className="font-semibold text-accent uppercase tracking-wide">
                  Consolidated Multi-Competitor Win Thesis
                </span>
                <span>
                  v{winStrategy.version_number ?? 1} ·{' '}
                  {formatCiDate(winStrategy.generated_at || winStrategy.updated_at)}
                </span>
              </div>
              <p className="text-xs text-text-primary leading-relaxed">
                {payload.executive_win_thesis}
              </p>
            </div>
          )}

          {payload.competitive_positioning && (
            <div className="p-3.5 rounded-xl bg-bg-primary border border-border space-y-1">
              <h4 className="text-xs font-semibold text-text-primary">Competitive Positioning</h4>
              <p className="text-xs text-text-secondary leading-relaxed">
                {payload.competitive_positioning}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <StrategyListCard title="Primary Battlegrounds" items={payload.primary_battlegrounds} />
            <StrategyListCard title="Top Threats & Defensive Plays" items={payload.defensive_plays} />
            <StrategyListCard title="Offensive Plays" items={payload.offensive_plays} />
            <StrategyListCard
              title="Buyer-Priority & Stakeholder Counter-Strategy"
              items={payload.stakeholder_alignment_plan}
            />
            <StrategyListCard
              title="Proof & Validation Plan"
              items={payload.proof_and_validation_plan}
            />
            <StrategyListCard
              title="Key Risks & Contingencies"
              items={payload.key_risks_and_contingencies}
            />
          </div>

          {payload.pricing_and_commercial_strategy && (
            <div className="p-3.5 rounded-xl bg-bg-primary border border-border space-y-1">
              <h4 className="text-xs font-semibold text-text-primary">
                Pricing &amp; Commercial Strategy
              </h4>
              <p className="text-xs text-text-secondary leading-relaxed">
                {payload.pricing_and_commercial_strategy}
              </p>
            </div>
          )}

          {Array.isArray(payload.recommended_actions) && payload.recommended_actions.length > 0 && (
            <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-2">
              <h4 className="text-xs font-semibold text-text-primary">Concrete Next Actions</h4>
              <div className="space-y-2">
                {payload.recommended_actions.map((act, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-start justify-between gap-2 text-xs border-t border-border/60 first:border-t-0 pt-2 first:pt-0"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-text-primary font-medium">{act.action}</p>
                      {act.expected_outcome && (
                        <p className="text-[11px] text-text-secondary">{act.expected_outcome}</p>
                      )}
                    </div>
                    <span className="text-[11px] text-text-secondary whitespace-nowrap shrink-0">
                      {[act.priority, act.owner_role, act.timeframe].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                ))}
              </div>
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

const StrategyListCard: React.FC<{ title: string; items?: unknown[] }> = ({ title, items }) => {
  const clean = Array.isArray(items)
    ? items.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).filter(Boolean)
    : [];
  if (clean.length === 0) return null;

  return (
    <div className="p-3.5 rounded-xl bg-bg-primary border border-border space-y-1.5">
      <h4 className="text-xs font-semibold text-text-primary">{title}</h4>
      <ul className="list-disc list-inside space-y-1 text-xs text-text-secondary leading-relaxed">
        {clean.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    </div>
  );
};
