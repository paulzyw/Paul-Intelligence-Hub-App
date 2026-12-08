import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  PieChart,
  Plus,
  RefreshCw,
  Target,
  TrendingUp,
  UserCheck
} from 'lucide-react';
import { useRevOS } from '../context/RevOSContext';
import { subscribeRevOSOrgChange, subscribeRevOSUserChange } from '../utils/userIsolation';
import { getRevOSRoleDisplayLabel } from '../../../lib/roleLabels';
import {
  RevOSVisibilityContext,
  RevOSVisibilityScope,
  VISIBILITY_SCOPE_OPTIONS,
  clampVisibilityScope,
  getDefaultVisibilityScope,
  loadRevOSVisibilityContext
} from '../utils/visibilityScope';
import {
  ActivityEngine,
  EngineBranchResult,
  GtmosDashboardData,
  LeadsDashboardData,
  PipelineDashboardData,
  PipelineOngoingItem,
  RevOSDashboardSnapshot,
  buildRecentActivities,
  fetchGtmosDashboardBranch,
  fetchLeadsDashboardBranch,
  fetchPipelineDashboardBranch,
  fetchRevOSDashboardSnapshot,
  formatCompactCurrency,
  getCachedRevOSDashboardSnapshot,
  resolveDashboardAdoptionState
} from './services/revosDashboardService';
import {
  EngineCardError,
  EngineCardSkeleton,
  OngoingListSkeleton
} from './components/DashboardSkeleton';
import { SqlOpportunityQuickModal } from './components/SqlOpportunityQuickModal';
import { GeminiUsageTelemetryBar } from './components/GeminiUsageTelemetryBar';
import {
  GeminiUsageSnapshot,
  createEmptyGeminiUsageSnapshot,
  fetchMyGeminiUsageSnapshot
} from './services/geminiUsageService';

function formatRelativeTime(isoString?: string): string {
  if (!isoString) return 'Recently';
  const ts = new Date(isoString).getTime();
  if (!Number.isFinite(ts) || ts <= 0) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getWinabilityBadgeClasses(score: number | null): string {
  if (score === null) {
    return 'bg-bg-primary text-text-secondary border-border';
  }
  if (score >= 75) {
    return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25';
  }
  if (score >= 55) {
    return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25';
  }
  return 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25';
}

function getPipelineHealthBadge(health: PipelineOngoingItem['healthStatus']): {
  label: string;
  classes: string;
} {
  switch (health) {
    case 'CRITICAL':
      return {
        label: 'Critical',
        classes: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25'
      };
    case 'AT_RISK':
      return {
        label: 'At Risk',
        classes: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25'
      };
    case 'MODERATE':
      return {
        label: 'Moderate',
        classes: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
      };
    case 'HEALTHY':
    case 'STRONG':
      return {
        label: health === 'STRONG' ? 'Strong' : 'Healthy',
        classes: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
      };
    default:
      return {
        label: 'Unassessed',
        classes: 'bg-bg-primary text-text-secondary border-border'
      };
  }
}

function getEngineActivityBadge(engine: ActivityEngine): { label: string; classes: string } {
  switch (engine) {
    case 'gtmos':
      return {
        label: 'GTMOS',
        classes: 'bg-accent/10 text-accent border-accent/25'
      };
    case 'leads':
      return {
        label: 'Leads',
        classes: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
      };
    case 'pipeline':
      return {
        label: 'Pipeline',
        classes: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
      };
  }
}

export const RevOSDashboardPage: React.FC = () => {
  const { profile, org, subscription, orgRoleKeys } = useRevOS();
  const navigate = useNavigate();

  const [visibilityCtx, setVisibilityCtx] = useState<RevOSVisibilityContext | null>(null);
  const [visibilityScope, setVisibilityScope] = useState<RevOSVisibilityScope>(() =>
    getDefaultVisibilityScope(orgRoleKeys)
  );
  const [snapshot, setSnapshot] = useState<RevOSDashboardSnapshot | null>(() =>
    profile?.id ? getCachedRevOSDashboardSnapshot(profile.id, org?.id ?? null) : null
  );
  const [loading, setLoading] = useState<boolean>(() =>
    profile?.id ? getCachedRevOSDashboardSnapshot(profile.id, org?.id ?? null) === null : true
  );
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [retryingEngine, setRetryingEngine] = useState<ActivityEngine | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState<boolean>(false);
  const [sqlModalOpen, setSqlModalOpen] = useState<boolean>(false);
  const [showAllActivities, setShowAllActivities] = useState<boolean>(false);
  const [geminiUsage, setGeminiUsage] = useState<GeminiUsageSnapshot>(() =>
    createEmptyGeminiUsageSnapshot(profile?.id ?? null)
  );
  const [geminiUsageLoading, setGeminiUsageLoading] = useState<boolean>(true);

  const createMenuRef = useRef<HTMLDivElement>(null);
  const visibilityCtxRef = useRef<RevOSVisibilityContext | null>(null);
  const visibilityScopeRef = useRef<RevOSVisibilityScope>(visibilityScope);
  visibilityCtxRef.current = visibilityCtx;
  visibilityScopeRef.current = visibilityScope;

  const loadGeminiUsage = useCallback(
    async (explicitUserId?: string | null) => {
      try {
        const nextUsage = await fetchMyGeminiUsageSnapshot(
          explicitUserId === undefined ? profile?.id ?? null : explicitUserId,
          new Date(),
          org?.id ?? null
        );
        setGeminiUsage(nextUsage);
      } finally {
        setGeminiUsageLoading(false);
      }
    },
    [profile?.id, org?.id]
  );

  const resolveCurrentScopeAndContext = useCallback(
    async (overrideScope?: RevOSVisibilityScope, overrideCtx?: RevOSVisibilityContext | null) => {
      let ctx = overrideCtx !== undefined ? overrideCtx : visibilityCtxRef.current;
      if (
        profile?.id &&
        org?.id &&
        (!ctx || ctx.userId !== profile.id || ctx.organizationId !== org.id)
      ) {
        ctx = await loadRevOSVisibilityContext({
          userId: profile.id,
          organizationId: org.id,
          roleKeys: orgRoleKeys
        });
        setVisibilityCtx(ctx);
        visibilityCtxRef.current = ctx;
      }

      const candidateScope = overrideScope ?? visibilityScopeRef.current;
      const effectiveScope = ctx
        ? clampVisibilityScope(candidateScope, ctx.allowedScopes, ctx.defaultScope)
        : candidateScope;

      if (ctx && effectiveScope !== visibilityScopeRef.current && overrideScope === undefined) {
        setVisibilityScope(effectiveScope);
        visibilityScopeRef.current = effectiveScope;
      }

      return { ctx, effectiveScope };
    },
    [profile?.id, org?.id, orgRoleKeys]
  );

  const loadDashboard = useCallback(
    async (
      background = false,
      overrideScope?: RevOSVisibilityScope,
      overrideCtx?: RevOSVisibilityContext | null
    ) => {
      if (background) {
        setIsRefreshing(true);
      } else {
        setLoading((prev) => prev || true);
      }
      try {
        const { ctx, effectiveScope } = await resolveCurrentScopeAndContext(
          overrideScope,
          overrideCtx
        );
        const [next] = await Promise.all([
          fetchRevOSDashboardSnapshot({ scope: effectiveScope, visibilityCtx: ctx }),
          loadGeminiUsage()
        ]);
        setSnapshot(next);
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [loadGeminiUsage, resolveCurrentScopeAndContext]
  );

  useEffect(() => {
    let active = true;
    const bootstrapScopeAndLoad = async () => {
      if (profile?.id && org?.id) {
        const ctx = await loadRevOSVisibilityContext({
          userId: profile.id,
          organizationId: org.id,
          roleKeys: orgRoleKeys
        });
        if (!active) return;
        setVisibilityCtx(ctx);
        visibilityCtxRef.current = ctx;
        const nextScope = ctx
          ? clampVisibilityScope(ctx.defaultScope, ctx.allowedScopes, ctx.defaultScope)
          : getDefaultVisibilityScope(orgRoleKeys);
        setVisibilityScope(nextScope);
        visibilityScopeRef.current = nextScope;
        await loadDashboard(Boolean(getCachedRevOSDashboardSnapshot(profile.id, org.id, nextScope)), nextScope, ctx);
      } else {
        setVisibilityCtx(null);
        visibilityCtxRef.current = null;
        await loadDashboard(Boolean(snapshot));
      }
    };

    bootstrapScopeAndLoad();

    const unsubUser = subscribeRevOSUserChange((nextUserId) => {
      setSnapshot(null);
      setVisibilityCtx(null);
      visibilityCtxRef.current = null;
      setLoading(true);
      setGeminiUsage(createEmptyGeminiUsageSnapshot(nextUserId));
      setGeminiUsageLoading(true);
      loadDashboard(false, undefined, null);
    });

    const unsubOrg = subscribeRevOSOrgChange(() => {
      setSnapshot(null);
      setVisibilityCtx(null);
      visibilityCtxRef.current = null;
      setLoading(true);
      setGeminiUsageLoading(true);
      loadDashboard(false, undefined, null);
    });

    const handleWorkspaceUpdate = () => {
      loadDashboard(true);
    };

    const handleFocus = () => {
      loadDashboard(true);
    };

    const usagePollTimer =
      typeof window !== 'undefined'
        ? window.setInterval(() => {
            if (document.visibilityState === 'visible') {
              loadGeminiUsage();
            }
          }, 20000)
        : undefined;

    if (typeof window !== 'undefined') {
      window.addEventListener('gtmos_projects_updated', handleWorkspaceUpdate);
      window.addEventListener('pipeline_portfolio_updated', handleWorkspaceUpdate);
      window.addEventListener('pipeline_cache_invalidated', handleWorkspaceUpdate);
      window.addEventListener('opportunity_form_updated', handleWorkspaceUpdate);
      window.addEventListener('opportunity_qualification_updated', handleWorkspaceUpdate);
      window.addEventListener('lead_promoted_to_sql', handleWorkspaceUpdate);
      window.addEventListener('sql_qualification_updated', handleWorkspaceUpdate);
      window.addEventListener('focus', handleFocus);
    }

    return () => {
      active = false;
      unsubUser();
      unsubOrg();
      if (usagePollTimer !== undefined && typeof window !== 'undefined') {
        window.clearInterval(usagePollTimer);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('gtmos_projects_updated', handleWorkspaceUpdate);
        window.removeEventListener('pipeline_portfolio_updated', handleWorkspaceUpdate);
        window.removeEventListener('pipeline_cache_invalidated', handleWorkspaceUpdate);
        window.removeEventListener('opportunity_form_updated', handleWorkspaceUpdate);
        window.removeEventListener('opportunity_qualification_updated', handleWorkspaceUpdate);
        window.removeEventListener('lead_promoted_to_sql', handleWorkspaceUpdate);
        window.removeEventListener('sql_qualification_updated', handleWorkspaceUpdate);
        window.removeEventListener('focus', handleFocus);
      }
    };
  }, [profile?.id, org?.id]);

  const handleVisibilityScopeChange = (nextScope: RevOSVisibilityScope) => {
    const ctx = visibilityCtxRef.current;
    const clamped = ctx
      ? clampVisibilityScope(nextScope, ctx.allowedScopes, ctx.defaultScope)
      : nextScope;
    setVisibilityScope(clamped);
    visibilityScopeRef.current = clamped;
    loadDashboard(true, clamped, ctx);
  };

  useEffect(() => {
    if (!createMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target as Node)) {
        setCreateMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCreateMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [createMenuOpen]);

  const handleRetryEngine = async (engine: ActivityEngine) => {
    if (!profile?.id) return;
    setRetryingEngine(engine);
    try {
      const { ctx, effectiveScope } = await resolveCurrentScopeAndContext();
      const branchOpts = { scope: effectiveScope, visibilityCtx: ctx };
      let updatedBranch: EngineBranchResult<any>;
      if (engine === 'gtmos') {
        updatedBranch = await fetchGtmosDashboardBranch(profile.id, branchOpts);
      } else if (engine === 'leads') {
        updatedBranch = await fetchLeadsDashboardBranch(profile.id, branchOpts);
      } else {
        updatedBranch = await fetchPipelineDashboardBranch(profile.id, branchOpts);
      }

      setSnapshot((prev) => {
        if (!prev) return prev;
        const nextBranches = {
          gtmos: engine === 'gtmos' ? (updatedBranch as EngineBranchResult<GtmosDashboardData>) : prev.gtmos,
          leads: engine === 'leads' ? (updatedBranch as EngineBranchResult<LeadsDashboardData>) : prev.leads,
          pipeline:
            engine === 'pipeline'
              ? (updatedBranch as EngineBranchResult<PipelineDashboardData>)
              : prev.pipeline
        };
        return {
          ...prev,
          fetchedAt: new Date().toISOString(),
          ...nextBranches,
          adoptionState: resolveDashboardAdoptionState(nextBranches),
          recentActivities: buildRecentActivities(nextBranches, 15)
        };
      });
    } finally {
      setRetryingEngine(null);
    }
  };

  const gtmos = snapshot?.gtmos;
  const leads = snapshot?.leads;
  const pipeline = snapshot?.pipeline;

  const gtmosData = gtmos?.status === 'ready' ? gtmos.data : null;
  const leadsData = leads?.status === 'ready' ? leads.data : null;
  const pipelineData = pipeline?.status === 'ready' ? pipeline.data : null;

  const hasAnyGtmos = (gtmosData?.totalStrategies ?? 0) > 0;
  const hasAnyLeads = (leadsData?.totalLeads ?? 0) > 0;
  const hasAnyPipeline = (pipelineData?.totalOpportunities ?? 0) > 0;
  const hasAnyData = hasAnyGtmos || hasAnyLeads || hasAnyPipeline;
  const eligibleSqlLeads = leadsData?.eligibleSqlLeads ?? [];

  const recentActivities = snapshot?.recentActivities ?? [];
  const visibleActivities = showAllActivities ? recentActivities : recentActivities.slice(0, 6);

  const handleQualifyLeadAsOpportunity = () => {
    if (eligibleSqlLeads.length === 1) {
      navigate(eligibleSqlLeads[0].targetUrl);
      return;
    }
    setSqlModalOpen(true);
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6 sm:space-y-8">
      {/* Zone 1: Header & Global Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] sm:text-xs font-mono font-bold uppercase tracking-[0.2em] text-accent">
              RevOS Command Center
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-accent/10 border border-accent/20 text-[10px] font-bold uppercase tracking-wider text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
              Role: {getRevOSRoleDisplayLabel(profile?.role, 'Free Account')}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
            RevOS Intelligence Dashboard
          </h1>
          <p className="text-text-secondary text-xs sm:text-sm">
            {org
              ? `${org.org_type === 'Enterprise' ? 'Enterprise' : 'Personal'}: ${org.name}${
                  org.org_type === 'Enterprise' && subscription
                    ? ` · Pool ${subscription.org_ai_credits_used.toLocaleString()}/${subscription.org_ai_credit_pool.toLocaleString()} credits`
                    : ''
                }`
              : 'Personal Workspace'}{' '}
            · Cross-engine operational visibility across GTMOS, Leads, and Pipeline.
          </p>
        </div>

        <div className="flex flex-col lg:items-end gap-2.5 shrink-0">
          <GeminiUsageTelemetryBar usage={geminiUsage} loading={geminiUsageLoading} />

          <div className="flex flex-wrap items-center gap-2.5">
            {org?.org_type === 'Enterprise' && visibilityCtx && visibilityCtx.allowedScopes.length > 1 && (
              <div className="flex items-center gap-2 bg-bg-surface border border-border rounded-xl px-3 py-2 shadow-sm">
                <span className="text-[10px] font-mono font-bold text-text-secondary uppercase whitespace-nowrap">
                  Team View:
                </span>
                <select
                  value={visibilityScope}
                  onChange={(e) => handleVisibilityScopeChange(e.target.value as RevOSVisibilityScope)}
                  disabled={loading || isRefreshing}
                  className="bg-transparent text-text-primary font-sans text-xs font-bold focus:outline-none cursor-pointer pr-1 disabled:opacity-50"
                  aria-label="RevOS Dashboard Hierarchy Scope"
                >
                  {VISIBILITY_SCOPE_OPTIONS.filter((opt) =>
                    visibilityCtx.allowedScopes.includes(opt.value)
                  ).map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-bg-surface text-text-primary font-medium">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {snapshot?.fetchedAt && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-text-secondary mr-1">
                <Clock className="h-3.5 w-3.5 text-text-secondary/70" />
                Synced {formatRelativeTime(snapshot.fetchedAt)}
              </span>
            )}

            <button
              type="button"
              onClick={() => loadDashboard(true)}
              disabled={loading || isRefreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-bg-surface hover:border-accent/40 text-text-primary text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            aria-label="Refresh dashboard data"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-accent ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Refreshing' : 'Refresh'}</span>
          </button>

          <div className="relative" ref={createMenuRef}>
            <button
              type="button"
              onClick={() => setCreateMenuOpen((prev) => !prev)}
              aria-expanded={createMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 active:scale-[0.99] transition-all shadow-md shadow-accent/15 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create New</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${createMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {createMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-2xl border border-border bg-bg-surface shadow-2xl p-1.5 z-40 animate-in fade-in zoom-in-95 duration-150"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    navigate('/product/revos/gtmos?create=true');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-accent/10 text-left transition-colors group cursor-pointer"
                >
                  <div className="p-2 rounded-lg bg-accent/10 border border-accent/20 text-accent shrink-0">
                    <Target className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
                      Create New GTM Strategy
                    </div>
                    <div className="text-[11px] text-text-secondary truncate">
                      Initialize blueprint in GTMOS
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    navigate('/product/revos/leads?action=add_lead');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-accent/10 text-left transition-colors group cursor-pointer"
                >
                  <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                    <UserCheck className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
                      Add New Lead
                    </div>
                    <div className="text-[11px] text-text-secondary truncate">
                      Evaluate lead in Lead Qualification
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    navigate('/product/revos/pipeline?create=true');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-accent/10 text-left transition-colors group cursor-pointer"
                >
                  <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                    <PieChart className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
                      Create New Opportunity
                    </div>
                    <div className="text-[11px] text-text-secondary truncate">
                      Launch direct pipeline assessment
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
          </div>
        </div>
      </div>

      {/* Zone 2: Executive KPI Summary Row (3 Independent Engine Cards) */}
      <section aria-label="Engine Summaries" className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        {/* Card 1: GTM Strategy Overview */}
        {loading && !snapshot ? (
          <EngineCardSkeleton label="GTM Strategy Overview" />
        ) : gtmos && gtmos.status !== 'ready' ? (
          <EngineCardError
            title="GTM Strategy (GTMOS)"
            status={gtmos.status}
            message={gtmos.errorMessage}
            onRetry={() => handleRetryEngine('gtmos')}
            retrying={retryingEngine === 'gtmos'}
          />
        ) : !hasAnyGtmos ? (
          <div className="p-5 sm:p-6 rounded-2xl border border-dashed border-border bg-bg-surface flex flex-col justify-between min-h-[196px]">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                  GTMOS Engine
                </span>
                <div className="p-2 rounded-xl bg-accent/10 border border-accent/20 text-accent">
                  <Compass className="h-4 w-4" />
                </div>
              </div>
              <h2 className="text-base font-bold text-text-primary">Build Your GTM Strategy</h2>
              <p className="text-xs text-text-secondary leading-relaxed">
                Structure market segments, ICP profiles, execution roadmaps, and revenue decomposition in GTMOS.
              </p>
            </div>
            <div className="pt-4 mt-4 border-t border-border/60 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate('/product/revos/gtmos?create=true')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-all cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Create GTM Strategy
              </button>
              <Link
                to="/product/revos/gtmos"
                className="text-xs font-bold text-text-secondary hover:text-accent transition-colors"
              >
                Explore →
              </Link>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface hover:border-accent/35 transition-all flex flex-col justify-between min-h-[196px]">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                  GTM Strategy Overview
                </span>
                <div className="p-2 rounded-xl bg-accent/10 border border-accent/20 text-accent">
                  <Target className="h-4 w-4" />
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-3xl font-black tracking-tight text-text-primary tabular-nums">
                    {gtmosData!.activeStrategies}
                  </div>
                  <div className="text-xs text-text-secondary font-medium">
                    Active {gtmosData!.activeStrategies === 1 ? 'Strategy' : 'Strategies'}
                  </div>
                </div>

                {gtmosData!.needsAttentionCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
                    <AlertTriangle className="h-3 w-3" />
                    {gtmosData!.needsAttentionCount} Attention
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
                    <CheckCircle2 className="h-3 w-3" />
                    On Track
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="px-3 py-2 rounded-xl bg-bg-primary/60 border border-border/70">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">Need Attention</div>
                  <div className="text-sm font-bold text-text-primary tabular-nums">
                    {gtmosData!.needsAttentionCount}
                  </div>
                </div>
                <div className="px-3 py-2 rounded-xl bg-bg-primary/60 border border-border/70">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">Avg. Readiness</div>
                  <div className="text-sm font-bold text-text-primary tabular-nums">
                    {gtmosData!.averageReadinessScore !== null
                      ? `${gtmosData!.averageReadinessScore}%`
                      : '--'}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3.5 mt-4 border-t border-border/60 flex items-center justify-between gap-2">
              <span className="text-[11px] text-text-secondary tabular-nums">
                {gtmosData!.totalStrategies} in GTM Strategy List
              </span>
              <Link
                to="/product/revos/gtmos"
                className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
              >
                Open GTMOS
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* Card 2: Lead Qualification Summary */}
        {loading && !snapshot ? (
          <EngineCardSkeleton label="Lead Qualification Summary" />
        ) : leads && leads.status !== 'ready' ? (
          <EngineCardError
            title="Lead Qualification"
            status={leads.status}
            message={leads.errorMessage}
            onRetry={() => handleRetryEngine('leads')}
            retrying={retryingEngine === 'leads'}
          />
        ) : !hasAnyLeads ? (
          <div className="p-5 sm:p-6 rounded-2xl border border-dashed border-border bg-bg-surface flex flex-col justify-between min-h-[196px]">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Lead Qualification
                </span>
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <UserCheck className="h-4 w-4" />
                </div>
              </div>
              <h2 className="text-base font-bold text-text-primary">Start Lead Qualification</h2>
              <p className="text-xs text-text-secondary leading-relaxed">
                Evaluate inbound & outbound prospects across Fit, Intent, Engagement, and Timing into qualified SQLs.
              </p>
            </div>
            <div className="pt-4 mt-4 border-t border-border/60 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate('/product/revos/leads?action=add_lead')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-all cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add First Lead
              </button>
              <Link
                to="/product/revos/leads"
                className="text-xs font-bold text-text-secondary hover:text-accent transition-colors"
              >
                Explore →
              </Link>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface hover:border-accent/35 transition-all flex flex-col justify-between min-h-[196px]">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Lead Qualification Summary
                </span>
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <UserCheck className="h-4 w-4" />
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-3xl font-black tracking-tight text-text-primary tabular-nums">
                    {leadsData!.activeLeadsCount}
                  </div>
                  <div className="text-xs text-text-secondary font-medium">
                    Active Leads Under Qualification
                  </div>
                </div>

                {leadsData!.mqlToSqlRate !== null && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent/10 border border-accent/25 text-accent text-[11px] font-bold tabular-nums">
                    {leadsData!.mqlToSqlRate}% MQL→SQL
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="px-2.5 py-2 rounded-xl bg-bg-primary/60 border border-border/70">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">MQLs</div>
                  <div className="text-sm font-bold text-text-primary tabular-nums">
                    {leadsData!.mqlCount}
                  </div>
                </div>
                <div className="px-2.5 py-2 rounded-xl bg-bg-primary/60 border border-border/70">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">SQLs</div>
                  <div className="text-sm font-bold text-text-primary tabular-nums">
                    {leadsData!.sqlCount}
                  </div>
                </div>
                <div className="px-2.5 py-2 rounded-xl bg-bg-primary/60 border border-border/70">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">Opportunity</div>
                  <div className="text-sm font-bold text-text-primary tabular-nums">
                    {leadsData!.convertedOpportunitiesCount}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3.5 mt-4 border-t border-border/60 flex items-center justify-between gap-2">
              <span className="text-[11px] text-text-secondary tabular-nums">
                {leadsData!.totalLeads} total lead{leadsData!.totalLeads === 1 ? '' : 's'}
              </span>
              <Link
                to="/product/revos/leads?tab=lead_canvas"
                className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
              >
                Open Lead Canvas
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* Card 3: Pipeline Assessment Summary */}
        {loading && !snapshot ? (
          <EngineCardSkeleton label="Pipeline Assessment Summary" />
        ) : pipeline && pipeline.status !== 'ready' ? (
          <EngineCardError
            title="Pipeline Assessment"
            status={pipeline.status}
            message={pipeline.errorMessage}
            onRetry={() => handleRetryEngine('pipeline')}
            retrying={retryingEngine === 'pipeline'}
          />
        ) : !hasAnyPipeline ? (
          <div className="p-5 sm:p-6 rounded-2xl border border-dashed border-border bg-bg-surface flex flex-col justify-between min-h-[196px]">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Pipeline Assessment
                </span>
                <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
                  <PieChart className="h-4 w-4" />
                </div>
              </div>
              <h2 className="text-base font-bold text-text-primary">Assess Your Pipeline</h2>
              <p className="text-xs text-text-secondary leading-relaxed">
                Score active deals across PSDF dimensions, inspect SWOT signals, and surface risk-adjusted winability.
              </p>
            </div>
            <div className="pt-4 mt-4 border-t border-border/60 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate('/product/revos/pipeline?create=true')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-black text-xs font-extrabold hover:opacity-90 transition-all cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Opportunity
              </button>
              <Link
                to="/product/revos/pipeline?tab=dashboard"
                className="text-xs font-bold text-text-secondary hover:text-accent transition-colors"
              >
                Explore →
              </Link>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface hover:border-accent/35 transition-all flex flex-col justify-between min-h-[196px]">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Pipeline Assessment Summary
                </span>
                <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-3xl font-black tracking-tight text-text-primary tabular-nums">
                    {pipelineData!.averageWinability !== null
                      ? `${pipelineData!.averageWinability}%`
                      : '--'}
                  </div>
                  <div className="text-xs text-text-secondary font-medium">
                    Avg. Active Winability ({pipelineData!.assessedActiveCount} assessed)
                  </div>
                </div>

                {pipelineData!.highRiskCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-[11px] font-bold tabular-nums">
                    <AlertTriangle className="h-3 w-3" />
                    {pipelineData!.highRiskCount} High Risk
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
                    0 High Risk
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="px-3 py-2 rounded-xl bg-bg-primary/60 border border-border/70 min-w-0">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">
                    Active Value
                  </div>
                  <div
                    className="text-sm font-bold text-text-primary tabular-nums truncate"
                    title={
                      pipelineData!.hasMixedCurrencies
                        ? pipelineData!.currencyBreakdown
                            .map((b) => `${formatCompactCurrency(b.totalValue, b.currency)} (${b.currency})`)
                            .join(' · ')
                        : undefined
                    }
                  >
                    {pipelineData!.hasMixedCurrencies
                      ? 'Multi-currency'
                      : formatCompactCurrency(
                          pipelineData!.totalPipelineValue,
                          pipelineData!.currency || 'USD'
                        )}
                  </div>
                </div>

                <div className="px-3 py-2 rounded-xl bg-bg-primary/60 border border-border/70">
                  <div className="text-[10px] font-mono uppercase text-text-secondary">
                    Active Deals
                  </div>
                  <div className="text-sm font-bold text-text-primary tabular-nums">
                    {pipelineData!.activeOpportunitiesCount}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3.5 mt-4 border-t border-border/60 flex items-center justify-between gap-2">
              <span className="text-[11px] text-text-secondary tabular-nums">
                {pipelineData!.closedWonCount > 0 || pipelineData!.closedLostCount > 0
                  ? `${pipelineData!.closedWonCount} won · ${pipelineData!.closedLostCount} lost`
                  : `${pipelineData!.totalOpportunities} total opportunit${
                      pipelineData!.totalOpportunities === 1 ? 'y' : 'ies'
                    }`}
              </span>
              <Link
                to="/product/revos/pipeline"
                className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
              >
                Open Pipeline Canvas
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Zone 3: Conditional Ongoing Activities & Attention Needed */}
      {loading && !snapshot ? (
        <section aria-label="Loading active workspaces">
          <OngoingListSkeleton />
        </section>
      ) : hasAnyData ? (
        <section aria-label="Ongoing Work and Attention Needed" className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
                Ongoing Work &amp; Attention Needed
              </h2>
              <p className="text-xs text-text-secondary">
                Prioritized active records across your RevOS engines — jump right back in.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
            {/* GTMOS Ongoing Panel */}
            {hasAnyGtmos && gtmosData && (
              <div className="p-4 sm:p-5 rounded-2xl border border-border bg-bg-surface flex flex-col justify-between space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4 text-accent shrink-0" />
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-text-primary">
                      GTM Strategies
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-text-secondary tabular-nums">
                    {gtmosData.activeStrategies} active
                  </span>
                </div>

                {gtmosData.ongoingStrategies.length > 0 ? (
                  <div className="space-y-2.5 flex-1 max-h-[420px] overflow-y-auto custom-scrollbar-vertical pr-0.5">
                    {gtmosData.ongoingStrategies.map((item) => (
                      <Link
                        key={item.id}
                        to={item.targetUrl}
                        className="block p-3 rounded-xl border border-border/80 bg-bg-primary/45 hover:border-accent/45 hover:bg-accent/5 transition-all group"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-xs sm:text-sm font-bold text-text-primary group-hover:text-accent transition-colors truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-text-secondary truncate mt-0.5">
                              Phase {item.currentStep}/22 · {item.stageName}
                            </div>
                          </div>
                          {item.attentionNeeded ? (
                            <span className="shrink-0 px-2 py-0.5 rounded-md border bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                              Attention
                            </span>
                          ) : item.readinessScore !== null ? (
                            <span className="shrink-0 px-2 py-0.5 rounded-md border bg-bg-surface border-border text-text-secondary text-[10px] font-mono font-bold tabular-nums">
                              {item.readinessScore}%
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-2 text-[11px]">
                          <span className="text-text-secondary/80 truncate">
                            {item.attentionReason || item.marketSegment}
                          </span>
                          <span className="font-bold text-accent shrink-0 group-hover:translate-x-0.5 transition-transform">
                            Continue Working →
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-dashed border-border bg-bg-primary/35 text-center space-y-2 my-auto">
                    <p className="text-xs font-semibold text-text-primary">
                      All GTM strategies completed
                    </p>
                    <p className="text-[11px] text-text-secondary">
                      Start a new strategic blueprint whenever you expand into a new segment.
                    </p>
                    <Link
                      to="/product/revos/gtmos?create=true"
                      className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
                    >
                      Create GTM Strategy →
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Lead Qualification Ongoing Panel */}
            {hasAnyLeads && leadsData && (
              <div className="p-4 sm:p-5 rounded-2xl border border-border bg-bg-surface flex flex-col justify-between space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-text-primary">
                      Leads Under Qualification
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-text-secondary tabular-nums">
                    {leadsData.activeLeadsCount} active
                  </span>
                </div>

                {leadsData.ongoingLeads.length > 0 ? (
                  <div className="space-y-2.5 flex-1 max-h-[420px] overflow-y-auto custom-scrollbar-vertical pr-0.5">
                    {leadsData.ongoingLeads.map((lead) => (
                      <Link
                        key={lead.id}
                        to={lead.targetUrl}
                        className="block p-3 rounded-xl border border-border/80 bg-bg-primary/45 hover:border-accent/45 hover:bg-accent/5 transition-all group"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-xs sm:text-sm font-bold text-text-primary group-hover:text-accent transition-colors truncate">
                              {lead.contactName}
                            </div>
                            <div className="text-[11px] text-text-secondary truncate mt-0.5">
                              {lead.companyName}
                              {lead.score !== null ? ` · Score ${lead.score}` : ''}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              lead.stageLabel === 'Opportunity'
                                ? 'bg-sky-500/10 border-sky-500/25 text-sky-600 dark:text-sky-400'
                                : lead.stageLabel === 'SQL'
                                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                                  : lead.stageLabel === 'MQL'
                                    ? 'bg-accent/10 border-accent/25 text-accent'
                                    : lead.stageLabel === 'Nurture'
                                      ? 'bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400'
                                      : lead.stageLabel === 'Disqualified'
                                        ? 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'
                                        : 'bg-bg-surface border-border text-text-secondary'
                            }`}
                          >
                            {lead.stageLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-2 text-[11px]">
                          <span className="text-text-secondary/80 truncate">
                            {lead.attentionReason || formatRelativeTime(lead.updatedAt)}
                          </span>
                          <span className="font-bold text-accent shrink-0 group-hover:translate-x-0.5 transition-transform">
                            Continue Qualification →
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-dashed border-border bg-bg-primary/35 text-center space-y-2 my-auto">
                    <p className="text-xs font-semibold text-text-primary">
                      No leads under qualification yet
                    </p>
                    <p className="text-[11px] text-text-secondary">
                      Leads processed past initial qualification in Lead Canvas will appear here.
                    </p>
                    <Link
                      to="/product/revos/leads?tab=lead_canvas"
                      className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
                    >
                      Open Lead Canvas →
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Pipeline Assessment Ongoing Panel */}
            {hasAnyPipeline && pipelineData && (
              <div className="p-4 sm:p-5 rounded-2xl border border-border bg-bg-surface flex flex-col justify-between space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                  <div className="flex items-center gap-2">
                    <PieChart className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-text-primary">
                      Active Pipeline Deals
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-text-secondary tabular-nums">
                    {pipelineData.activeOpportunitiesCount} active
                  </span>
                </div>

                {pipelineData.ongoingOpportunities.length > 0 ? (
                  <div className="space-y-2.5 flex-1 max-h-[420px] overflow-y-auto custom-scrollbar-vertical pr-0.5">
                    {pipelineData.ongoingOpportunities.map((opp) => {
                      const healthBadge = getPipelineHealthBadge(opp.healthStatus);
                      return (
                        <Link
                          key={opp.pipelineId}
                          to={opp.targetUrl}
                          className="block p-3 rounded-xl border border-border/80 bg-bg-primary/45 hover:border-accent/45 hover:bg-accent/5 transition-all group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="text-xs sm:text-sm font-bold text-text-primary group-hover:text-accent transition-colors truncate">
                                {opp.opportunityName}
                              </div>
                              <div className="text-[11px] text-text-secondary truncate mt-0.5">
                                {opp.customerName} · {formatCompactCurrency(opp.dealValue, opp.currency)}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold tabular-nums ${getWinabilityBadgeClasses(
                                  opp.winability
                                )}`}
                              >
                                {opp.winability !== null ? `${opp.winability}%` : '--'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${healthBadge.classes}`}
                              >
                                {healthBadge.label}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-2 text-[11px]">
                            <span className="text-text-secondary/80 truncate">
                              {opp.attentionReason || opp.pipelineStage}
                            </span>
                            <span className="font-bold text-accent shrink-0 group-hover:translate-x-0.5 transition-transform">
                              Open Assessment →
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-dashed border-border bg-bg-primary/35 text-center space-y-2 my-auto">
                    <p className="text-xs font-semibold text-text-primary">
                      No active opportunities in pipeline
                    </p>
                    <p className="text-[11px] text-text-secondary">
                      All tracked deals are closed ({pipelineData.closedWonCount} won ·{' '}
                      {pipelineData.closedLostCount} lost).
                    </p>
                    <Link
                      to="/product/revos/pipeline?create=true"
                      className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
                    >
                      Create Opportunity →
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* Zone 4: Operational Split — Quick Actions & Recent Activities */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Quick Actions Panel */}
        <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface space-y-4">
          <div className="space-y-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-accent">
              Direct Entry Points
            </span>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
              Quick Actions
            </h2>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => navigate('/product/revos/gtmos?create=true')}
              className="w-full p-3.5 rounded-xl border border-border bg-bg-primary/50 hover:border-accent/45 hover:bg-accent/5 text-left transition-all flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-accent/10 border border-accent/20 text-accent shrink-0">
                  <Target className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                    Create GTM Strategy
                  </div>
                  <div className="text-[11px] text-text-secondary truncate">
                    Launch a new GTMOS strategic blueprint
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/product/revos/leads?action=add_lead')}
              className="w-full p-3.5 rounded-xl border border-border bg-bg-primary/50 hover:border-accent/45 hover:bg-accent/5 text-left transition-all flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                    Add New Lead
                  </div>
                  <div className="text-[11px] text-text-secondary truncate">
                    Create &amp; evaluate prospect inside Lead Qualification
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={handleQualifyLeadAsOpportunity}
              className="w-full p-3.5 rounded-xl border border-border bg-bg-primary/50 hover:border-accent/45 hover:bg-accent/5 text-left transition-all flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-accent/10 border border-accent/20 text-accent shrink-0">
                  <Briefcase className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                    Qualify Lead as Opportunity
                  </div>
                  <div className="text-[11px] text-text-secondary truncate">
                    {eligibleSqlLeads.length === 1
                      ? `Continue ${eligibleSqlLeads[0].contactName} (${eligibleSqlLeads[0].companyName})`
                      : eligibleSqlLeads.length > 1
                        ? `${eligibleSqlLeads.length} SQL leads eligible for conversion`
                        : 'Promote SQL leads via Opportunity Qualification'}
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/product/revos/pipeline?tab=dashboard')}
              className="w-full p-3.5 rounded-xl border border-border bg-bg-primary/50 hover:border-accent/45 hover:bg-accent/5 text-left transition-all flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                  <PieChart className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                    Open Pipeline Assessment
                  </div>
                  <div className="text-[11px] text-text-secondary truncate">
                    Review heatmap, SWOT factors &amp; deal winability
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-text-secondary group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          </div>
        </div>

        {/* Recent Activities Feed */}
        <div className="lg:col-span-7 p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-accent">
                Workspace Ledger
              </span>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-text-primary">
                Recent Activities
              </h2>
            </div>

            {recentActivities.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllActivities((prev) => !prev)}
                className="text-xs font-bold text-accent hover:underline cursor-pointer"
              >
                {showAllActivities ? 'Show Less' : `View All (${recentActivities.length})`}
              </button>
            )}
          </div>

          {loading && !snapshot ? (
            <div className="space-y-2.5 animate-pulse">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="h-14 rounded-xl bg-bg-primary/60 border border-border/50" />
              ))}
            </div>
          ) : visibleActivities.length > 0 ? (
            <div className="divide-y divide-border/60">
              {visibleActivities.map((act) => {
                const badge = getEngineActivityBadge(act.engine);
                return (
                  <Link
                    key={act.id}
                    to={act.targetUrl}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 group hover:bg-bg-primary/35 -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span
                        className={`mt-0.5 shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-semibold text-text-primary group-hover:text-accent transition-colors truncate">
                          {act.title}
                        </div>
                        <div className="text-[11px] text-text-secondary truncate">
                          {act.subtitle}
                        </div>
                      </div>
                    </div>

                    <span
                      className="text-[11px] font-mono text-text-secondary shrink-0 tabular-nums"
                      title={new Date(act.timestamp).toLocaleString()}
                    >
                      {formatRelativeTime(act.timestamp)}
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="p-8 rounded-xl border border-dashed border-border bg-bg-primary/35 text-center space-y-2">
              <Activity className="h-7 w-7 text-text-secondary/45 mx-auto" />
              <p className="text-xs font-semibold text-text-primary">No recent workspace activity</p>
              <p className="text-[11px] text-text-secondary max-w-sm mx-auto leading-relaxed">
                Real-time milestones from GTMOS strategies, lead evaluations, SQL promotions, and pipeline assessments will appear here chronologically.
              </p>
            </div>
          )}
        </div>
      </section>

      <SqlOpportunityQuickModal
        isOpen={sqlModalOpen}
        eligibleSqlLeads={eligibleSqlLeads}
        onClose={() => setSqlModalOpen(false)}
        onNavigate={(url) => navigate(url)}
      />
    </div>
  );
};
