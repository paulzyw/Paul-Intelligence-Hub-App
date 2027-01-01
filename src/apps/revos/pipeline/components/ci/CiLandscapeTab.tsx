import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  CI_COMPETITOR_TYPES,
  CI_THREAT_TIERS,
  CiAmbiguousDiscoveryFlag,
  CiCompetitorInput,
  CiCompetitorRecord,
  CiCompetitorType,
  CiExcludedOwnEntity,
  CiOverallWorkspaceStatus,
  CiThreatTier
} from '../../../types/pipeline';
import {
  getCompetitorTypeShortLabel,
  getOverallStatusBadgeClass,
  getReviewStatusBadgeClass,
  getThreatTierBadgeClass
} from './ciStyles';

export interface CiLandscapeTabProps {
  competitors: CiCompetitorRecord[];
  ambiguousDiscoveryFlags?: CiAmbiguousDiscoveryFlag[];
  excludedOwnEntities?: CiExcludedOwnEntity[];
  landscapeSummary?: string | null;
  isCiActive: boolean;
  overallStatus?: CiOverallWorkspaceStatus | string | null;
  canEdit: boolean;
  busyAction: string | null;
  onDiscoverLandscape: () => Promise<void>;
  onResolveDiscoveryAmbiguity: (
    candidateName: string,
    resolution: 'confirm_competitor' | 'exclude_own_entity'
  ) => Promise<void>;
  onSaveCompetitor: (input: CiCompetitorInput) => Promise<void>;
  onToggleConfirmCompetitor: (competitor: CiCompetitorRecord) => Promise<void>;
  onDeleteCompetitor: (competitorId: string) => Promise<void>;
  onApproveCompetitor: (competitorId: string) => Promise<void>;
  onSelectForProfile: (competitorId: string) => void;
}

const EMPTY_FORM: CiCompetitorInput = {
  competitor_name: '',
  competitor_type: 'Direct Competitor',
  threat_tier: 'Primary',
  likelihood_score: 3,
  impact_score: 3,
  is_confirmed: true,
  notes: ''
};

export const CiLandscapeTab: React.FC<CiLandscapeTabProps> = ({
  competitors,
  ambiguousDiscoveryFlags = [],
  excludedOwnEntities = [],
  landscapeSummary,
  isCiActive,
  overallStatus,
  canEdit,
  busyAction,
  onDiscoverLandscape,
  onResolveDiscoveryAmbiguity,
  onSaveCompetitor,
  onToggleConfirmCompetitor,
  onDeleteCompetitor,
  onApproveCompetitor,
  onSelectForProfile
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CiCompetitorInput>(EMPTY_FORM);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showMatrix, setShowMatrix] = useState(true);

  const isBusy = Boolean(busyAction);

  const readinessStats = useMemo(() => {
    const confirmed = competitors.filter((c) => c.is_confirmed).length;
    const primaryOrCritical = competitors.filter(
      (c) =>
        c.threat_tier === 'Primary' ||
        ((c.likelihood_score ?? 0) * (c.impact_score ?? 0) >= 16)
    ).length;
    const stale = competitors.filter((c) => c.staleness_status === 'Requires Update').length;
    const typesCovered = new Set(competitors.map((c) => c.competitor_type)).size;
    return { confirmed, primaryOrCritical, stale, typesCovered };
  }, [competitors]);

  // Build 5x5 Threat Priority Matrix (Impact rows 5->1, Likelihood cols 1->5)
  const matrixMap = useMemo(() => {
    const map = new Map<string, CiCompetitorRecord[]>();
    for (const c of competitors) {
      const l = Math.min(5, Math.max(1, Number(c.likelihood_score) || 3));
      const i = Math.min(5, Math.max(1, Number(c.impact_score) || 3));
      const key = `${i}x${l}`;
      const list = map.get(key) || [];
      list.push(c);
      map.set(key, list);
    }
    return map;
  }, [competitors]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (comp: CiCompetitorRecord) => {
    setForm({
      id: comp.id,
      competitor_name: comp.competitor_name,
      competitor_type: comp.competitor_type,
      threat_tier: comp.threat_tier,
      likelihood_score: comp.likelihood_score ?? 3,
      impact_score: comp.impact_score ?? 3,
      is_confirmed: comp.is_confirmed,
      review_status: comp.review_status,
      notes: comp.notes ?? ''
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.competitor_name.trim()) return;
    await onSaveCompetitor({
      ...form,
      competitor_name: form.competitor_name.trim(),
      notes: form.notes?.trim() || null
    });
    setFormOpen(false);
    setForm(EMPTY_FORM);
  };

  const computedPriority =
    (Number(form.likelihood_score) || 0) * (Number(form.impact_score) || 0);

  const pendingAmbiguities = useMemo(
    () => ambiguousDiscoveryFlags.filter((f) => f.status === 'pending'),
    [ambiguousDiscoveryFlags]
  );

  return (
    <div className="pt-3 space-y-5">
      {/* Excluded Own Entities Info Banner */}
      {excludedOwnEntities.length > 0 && (
        <div className="p-3 rounded-xl bg-bg-primary border border-border text-xs text-text-secondary">
          <span className="font-semibold text-text-primary">
            Own-Entity Self-Exclusion Applied:{' '}
          </span>
          {excludedOwnEntities
            .map((e) => `${e.candidate_name} (${e.reason})`)
            .join(' · ')}
        </div>
      )}

      {/* Pending Ambiguous Entity Resolution Queue */}
      {pendingAmbiguities.length > 0 && (
        <div
          className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-3"
          data-testid="ci-ambiguity-resolution-panel"
        >
          <div className="flex items-start gap-2 text-xs text-amber-500">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Ambiguous Discovery Candidates Require Confirmation ({pendingAmbiguities.length})
              </div>
              <div className="text-[11px] text-text-secondary">
                These AI-discovered names partially overlap with your Our Company or Our Solution identity. Confirm whether each is an external competitor or exclude it as your own entity.
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {pendingAmbiguities.map((flag) => (
              <div
                key={flag.candidate_name}
                className="p-3 rounded-xl bg-bg-surface border border-border flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-text-primary">{flag.candidate_name}</span>
                    {flag.competitor_type && (
                      <span className="px-1.5 py-0.5 rounded bg-bg-primary border border-border text-[10px] text-text-secondary">
                        {flag.competitor_type}
                      </span>
                    )}
                    {flag.matched_value && (
                      <span className="text-[11px] text-amber-500">
                        Matched {flag.matched_target === 'our_solution' ? 'Our Solution' : 'Our Company'}: {flag.matched_value}
                      </span>
                    )}
                  </div>
                  {(flag.match_reason || flag.rationale) && (
                    <p className="text-[11px] text-text-secondary">
                      {flag.match_reason || flag.rationale}
                    </p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void onResolveDiscoveryAmbiguity(flag.candidate_name, 'exclude_own_entity')
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-border bg-bg-primary text-[11px] font-medium text-text-secondary hover:text-text-primary disabled:opacity-50 cursor-pointer"
                    >
                      Exclude Own Entity
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void onResolveDiscoveryAmbiguity(flag.candidate_name, 'confirm_competitor')
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-accent text-black text-[11px] font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      Confirm External Competitor
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-border/70 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">Competitive Landscape</h3>
          <p className="text-xs text-text-secondary">
            Track all six competitive classifications, prioritize threats by Likelihood × Impact, and confirm active competitors.
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={onDiscoverLandscape}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent/50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busyAction === 'discover' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-accent" />
              )}
              <span>AI Discover Landscape</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Competitor</span>
            </button>
          </div>
        )}
      </div>

      {/* Activation Readiness Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 rounded-xl bg-bg-primary border border-border space-y-1">
          <div className="text-[11px] text-text-secondary">Activation &amp; Status</div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`text-xs font-bold ${isCiActive ? 'text-emerald-500' : 'text-text-secondary'}`}>
              {isCiActive ? 'Active' : 'Inactive'}
            </span>
            {overallStatus && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${getOverallStatusBadgeClass(
                  overallStatus
                )}`}
              >
                {overallStatus}
              </span>
            )}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-bg-primary border border-border space-y-0.5">
          <div className="text-[11px] text-text-secondary">Confirmed Competitors</div>
          <div className="text-sm font-bold text-text-primary tabular-nums">
            {readinessStats.confirmed} / {competitors.length}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-bg-primary border border-border space-y-0.5">
          <div className="text-[11px] text-text-secondary">Primary / Critical Threats</div>
          <div className="text-sm font-bold text-rose-500 tabular-nums">
            {readinessStats.primaryOrCritical}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-bg-primary border border-border space-y-0.5">
          <div className="text-[11px] text-text-secondary">Classifications Covered</div>
          <div className="text-sm font-bold text-text-primary tabular-nums">
            {readinessStats.typesCovered} / 6
            {readinessStats.stale > 0 && (
              <span className="ml-2 text-[11px] font-medium text-amber-500">
                · {readinessStats.stale} stale
              </span>
            )}
          </div>
        </div>
      </div>

      {landscapeSummary && (
        <div className="p-3.5 rounded-xl bg-bg-primary border border-border text-xs text-text-secondary leading-relaxed">
          <span className="font-semibold text-text-primary">Landscape Summary: </span>
          {landscapeSummary}
        </div>
      )}

      {formOpen && canEdit && (
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-xl bg-bg-primary border border-accent/40 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-text-primary">
              {form.id ? 'Edit Competitor' : 'Add Competitor or Alternative'}
            </h4>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-text-secondary hover:text-text-primary cursor-pointer"
              aria-label="Close competitor form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium">Name</span>
              <input
                type="text"
                required
                value={form.competitor_name}
                onChange={(e) => setForm((p) => ({ ...p, competitor_name: e.target.value }))}
                placeholder="e.g., Acme Corp or Do Nothing"
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium">Classification</span>
              <select
                value={form.competitor_type}
                onChange={(e) =>
                  setForm((p) => ({ ...p, competitor_type: e.target.value as CiCompetitorType }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
              >
                {CI_COMPETITOR_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium">Threat Tier</span>
              <select
                value={form.threat_tier}
                onChange={(e) =>
                  setForm((p) => ({ ...p, threat_tier: e.target.value as CiThreatTier }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
              >
                {CI_THREAT_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs">
                <span className="text-text-secondary font-medium">Likelihood (1–5)</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={form.likelihood_score ?? 3}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      likelihood_score: Math.min(5, Math.max(1, Number(e.target.value) || 1))
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs tabular-nums focus:outline-none focus:border-accent"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-text-secondary font-medium">Impact (1–5)</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={form.impact_score ?? 3}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      impact_score: Math.min(5, Math.max(1, Number(e.target.value) || 1))
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs tabular-nums focus:outline-none focus:border-accent"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
            <label className="space-y-1 text-xs">
              <span className="text-text-secondary font-medium">Notes</span>
              <input
                type="text"
                value={form.notes ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Context on incumbent presence, buying center alignment, or observed positioning"
                className="w-full px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border text-text-primary text-xs focus:outline-none focus:border-accent"
              />
            </label>
            <div className="flex items-center gap-4 text-xs text-text-secondary pb-1">
              <span className="tabular-nums">
                Priority: <strong className="text-text-primary">{computedPriority}/25</strong>
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_confirmed)}
                  onChange={(e) => setForm((p) => ({ ...p, is_confirmed: e.target.checked }))}
                  className="accent-accent"
                />
                <span className="text-text-primary">Confirmed</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-3 py-1.5 text-xs rounded-lg border border-border text-text-secondary hover:text-text-primary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction === 'save_competitor'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-accent text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'save_competitor' && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              <span>{form.id ? 'Save Changes' : 'Create Competitor'}</span>
            </button>
          </div>
        </form>
      )}

      {competitors.length === 0 ? (
        <div className="p-6 rounded-xl border border-dashed border-border bg-bg-primary/40 text-center space-y-2">
          <p className="text-sm font-medium text-text-primary">No competitors mapped yet</p>
          <p className="text-xs text-text-secondary">
            Add competitors manually or run AI discovery to seed direct, substitute, incumbent, status quo, build-in-house, and emerging alternatives.
          </p>
        </div>
      ) : (
        <>
          {/* Competitor Registry Table */}
          <div className="overflow-x-auto custom-scrollbar-horizontal-neutral border border-border rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-bg-primary border-b border-border text-text-secondary">
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Competitor</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Classification</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Tier</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right">
                    Priority (L×I)
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Confirmed</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Review</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {competitors.map((comp) => {
                  const priority =
                    comp.threat_priority_score ??
                    ((comp.likelihood_score ?? 0) * (comp.impact_score ?? 0) || null);
                  const confirmingDelete = pendingDeleteId === comp.id;

                  return (
                    <tr key={comp.id} className="hover:bg-bg-primary/40 transition-colors">
                      <td className="py-2.5 px-3 min-w-[180px]">
                        <button
                          type="button"
                          onClick={() => onSelectForProfile(comp.id)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-semibold text-text-primary group-hover:text-accent transition-colors flex items-center gap-1.5">
                            <span>{comp.competitor_name}</span>
                            {comp.staleness_status === 'Requires Update' && (
                              <ShieldAlert
                                className="h-3.5 w-3.5 text-amber-500 shrink-0"
                                aria-label="Requires Update"
                              />
                            )}
                          </div>
                          {comp.notes && (
                            <div className="text-[11px] text-text-secondary truncate max-w-[260px]">
                              {comp.notes}
                            </div>
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                        {getCompetitorTypeShortLabel(comp.competitor_type)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium ${getThreatTierBadgeClass(
                            comp.threat_tier
                          )}`}
                        >
                          {comp.threat_tier}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap text-text-primary font-medium">
                        {priority !== null ? `${priority}/25` : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!canEdit || isBusy}
                          onClick={() => void onToggleConfirmCompetitor(comp)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                            comp.is_confirmed
                              ? 'bg-emerald-500/12 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20'
                              : 'bg-bg-primary text-text-secondary border-border hover:border-accent/40'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>{comp.is_confirmed ? 'Confirmed' : 'Unconfirmed'}</span>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium ${getReviewStatusBadgeClass(
                            comp.review_status
                          )}`}
                        >
                          {comp.review_status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {canEdit ? (
                          confirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-[11px] text-rose-500">Delete?</span>
                              <button
                                type="button"
                                disabled={busyAction === `delete_competitor_${comp.id}`}
                                onClick={async () => {
                                  await onDeleteCompetitor(comp.id);
                                  setPendingDeleteId(null);
                                }}
                                className="px-2 py-0.5 text-[11px] font-semibold rounded bg-rose-500 text-white cursor-pointer"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(null)}
                                className="px-2 py-0.5 text-[11px] rounded border border-border text-text-secondary cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              {comp.review_status !== 'User Approved' && (
                                <button
                                  type="button"
                                  title="Approve Competitor"
                                  disabled={isBusy}
                                  onClick={() => onApproveCompetitor(comp.id)}
                                  className="p-1 rounded hover:bg-bg-primary text-emerald-500 disabled:opacity-40 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Edit Competitor"
                                disabled={isBusy}
                                onClick={() => openEdit(comp)}
                                className="p-1 rounded hover:bg-bg-primary text-text-secondary hover:text-text-primary disabled:opacity-40 cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete Competitor"
                                disabled={isBusy}
                                onClick={() => setPendingDeleteId(comp.id)}
                                className="p-1 rounded hover:bg-bg-primary text-text-secondary hover:text-rose-500 disabled:opacity-40 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectForProfile(comp.id)}
                            className="text-xs text-accent hover:underline cursor-pointer"
                          >
                            View Profile
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 5x5 Threat Priority Matrix (Likelihood × Impact) */}
          <div className="p-4 rounded-xl bg-bg-primary border border-border space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-text-primary">
                  Threat Priority Matrix (Likelihood × Impact)
                </h4>
                <p className="text-[11px] text-text-secondary">
                  Scores 16–25 = Critical · 10–15 = High · 5–9 = Moderate · 1–4 = Low. Click a competitor to open its profile.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMatrix((p) => !p)}
                className="text-[11px] font-medium text-accent hover:underline cursor-pointer"
              >
                {showMatrix ? 'Hide Matrix' : 'Show Matrix'}
              </button>
            </div>

            {showMatrix && (
              <div className="overflow-x-auto custom-scrollbar-horizontal-neutral">
                <div className="min-w-[540px] grid grid-cols-[56px_repeat(5,minmax(0,1fr))] gap-1.5 text-[11px]">
                  {[5, 4, 3, 2, 1].map((impact) => (
                    <React.Fragment key={impact}>
                      <div className="flex items-center justify-end pr-2 font-mono text-text-secondary tabular-nums">
                        I:{impact}
                      </div>
                      {[1, 2, 3, 4, 5].map((likelihood) => {
                        const score = impact * likelihood;
                        const items = matrixMap.get(`${impact}x${likelihood}`) || [];
                        const toneClass =
                          score >= 16
                            ? 'bg-rose-500/12 border-rose-500/30'
                            : score >= 10
                              ? 'bg-amber-500/10 border-amber-500/25'
                              : score >= 5
                                ? 'bg-sky-500/8 border-sky-500/20'
                                : 'bg-bg-surface border-border/70';

                        return (
                          <div
                            key={`${impact}x${likelihood}`}
                            className={`min-h-[54px] p-1.5 rounded-lg border flex flex-col gap-1 ${toneClass}`}
                          >
                            <span className="text-[10px] font-mono text-text-secondary tabular-nums self-end leading-none">
                              {score}
                            </span>
                            {items.map((comp) => (
                              <button
                                key={comp.id}
                                type="button"
                                onClick={() => onSelectForProfile(comp.id)}
                                className="px-1.5 py-0.5 rounded bg-bg-surface/90 border border-border text-[10px] font-semibold text-text-primary hover:border-accent hover:text-accent truncate text-left cursor-pointer"
                                title={`${comp.competitor_name} (L${likelihood}×I${impact}=${score})`}
                              >
                                {comp.competitor_name}
                              </button>
                            ))}
                          </div>
                        );
                      })}
                    </React.Fragment>
                  ))}
                  <div />
                  {[1, 2, 3, 4, 5].map((likelihood) => (
                    <div
                      key={`l-${likelihood}`}
                      className="text-center font-mono text-text-secondary tabular-nums pt-0.5"
                    >
                      L:{likelihood}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
