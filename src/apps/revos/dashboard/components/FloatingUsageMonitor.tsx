import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, Monitor, X } from 'lucide-react';
import { useRevOS } from '../../context/RevOSContext';
import { subscribeRevOSOrgChange, subscribeRevOSUserChange } from '../../utils/userIsolation';
import {
  GeminiUsageSnapshot,
  createEmptyGeminiUsageSnapshot,
  fetchMyGeminiUsageSnapshot,
  formatAiCreditCount
} from '../services/geminiUsageService';

function computeUsageRatio(used: number | null, limit: number): number {
  if (used === null || !Number.isFinite(used)) return 0;
  if (limit <= 0) return used > 0 ? 1 : 0;
  if (used <= 0) return 0;
  return Math.min(1, Math.max(0, used / limit));
}

function computeMiniBarPercent(current: number, limit: number): number {
  if (limit <= 0) return 100;
  if (current <= 0) return 0;
  return Math.min(100, Math.max(4, Math.round((current / limit) * 100)));
}

function getQuantityBarPercent(used: number | null, limit: number): number {
  if (used === null || used <= 0) return 0;
  if (limit <= 0) return 100;
  return Math.min(100, Math.max(4, Math.round((used / limit) * 100)));
}

function getMiniBarColor(percent: number, defaultColorClass: string, atLimit: boolean): string {
  if (atLimit || percent >= 100) return 'bg-red-500';
  if (percent >= 80) return 'bg-amber-500';
  return defaultColorClass;
}

function getValueColorClass(percent: number, atLimit: boolean): string {
  if (atLimit || percent >= 100) return 'text-red-600 dark:text-red-400';
  if (percent >= 80) return 'text-amber-600 dark:text-amber-400';
  return 'text-slate-900 dark:text-white';
}

export const FloatingUsageMonitor: React.FC = () => {
  const { isLoading, error, profile, org, subscription } = useRevOS();
  const [isOpen, setIsOpen] = useState(false);
  const [usageLoading, setUsageLoading] = useState(true);
  const [usage, setUsage] = useState<GeminiUsageSnapshot>(() =>
    createEmptyGeminiUsageSnapshot(profile?.id ?? null)
  );
  const [panelPlacement, setPanelPlacement] = useState<{
    direction: 'below' | 'above';
    maxHeightPx: number;
  }>({
    direction: 'below',
    maxHeightPx: 520
  });
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const gradientBaseId = useId().replace(/:/g, '');

  const isAuthenticatedWorkspaceUser = !isLoading && !error && Boolean(profile?.id);

  const loadUsage = useCallback(
    async (explicitUserId?: string | null) => {
      if (!profile?.id && !explicitUserId) {
        setUsageLoading(false);
        return;
      }
      try {
        const next = await fetchMyGeminiUsageSnapshot(
          explicitUserId === undefined ? profile?.id ?? null : explicitUserId,
          new Date(),
          org?.id ?? null
        );
        setUsage(next);
      } finally {
        setUsageLoading(false);
      }
    },
    [profile?.id, org?.id]
  );

  useEffect(() => {
    if (!isAuthenticatedWorkspaceUser) return;
    loadUsage();
  }, [isAuthenticatedWorkspaceUser, loadUsage]);

  useEffect(() => {
    if (!isAuthenticatedWorkspaceUser || !isOpen) return;
    loadUsage();

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadUsage();
      }
    }, 20000);

    return () => {
      window.clearInterval(pollTimer);
    };
  }, [isAuthenticatedWorkspaceUser, isOpen, loadUsage]);

  useLayoutEffect(() => {
    if (!isOpen) return;

    const updatePlacement = () => {
      const btn = triggerButtonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const gapPx = 12;
      const edgePaddingPx = 16;
      const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - gapPx - edgePaddingPx);
      const spaceAbove = Math.max(0, rect.top - gapPx - edgePaddingPx);
      const direction: 'below' | 'above' =
        spaceBelow < 360 && spaceAbove > spaceBelow ? 'above' : 'below';
      const availableSpace = direction === 'below' ? spaceBelow : spaceAbove;

      setPanelPlacement({
        direction,
        maxHeightPx: Math.max(180, Math.floor(availableSpace))
      });
    };

    updatePlacement();
    window.addEventListener('resize', updatePlacement);
    return () => window.removeEventListener('resize', updatePlacement);
  }, [isOpen]);

  useEffect(() => {
    if (!isAuthenticatedWorkspaceUser) return;

    const unsubUser = subscribeRevOSUserChange((nextUserId) => {
      setUsage(createEmptyGeminiUsageSnapshot(nextUserId));
      setUsageLoading(true);
      setIsOpen(false);
      if (nextUserId) {
        loadUsage(nextUserId);
      }
    });

    const unsubOrg = subscribeRevOSOrgChange(() => {
      setUsageLoading(true);
      loadUsage();
    });

    const handleRefresh = () => {
      loadUsage();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('gemini-usage-updated', handleRefresh);
    window.addEventListener('gtmos_projects_updated', handleRefresh);
    window.addEventListener('pipeline_portfolio_updated', handleRefresh);
    window.addEventListener('pipeline_cache_invalidated', handleRefresh);
    window.addEventListener('opportunity_form_updated', handleRefresh);
    window.addEventListener('opportunity_qualification_updated', handleRefresh);
    window.addEventListener('lead_promoted_to_sql', handleRefresh);
    window.addEventListener('sql_qualification_updated', handleRefresh);
    window.addEventListener('focus', handleRefresh);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      unsubUser();
      unsubOrg();
      window.removeEventListener('gemini-usage-updated', handleRefresh);
      window.removeEventListener('gtmos_projects_updated', handleRefresh);
      window.removeEventListener('pipeline_portfolio_updated', handleRefresh);
      window.removeEventListener('pipeline_cache_invalidated', handleRefresh);
      window.removeEventListener('opportunity_form_updated', handleRefresh);
      window.removeEventListener('opportunity_qualification_updated', handleRefresh);
      window.removeEventListener('lead_promoted_to_sql', handleRefresh);
      window.removeEventListener('sql_qualification_updated', handleRefresh);
      window.removeEventListener('focus', handleRefresh);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAuthenticatedWorkspaceUser, isOpen, loadUsage]);

  const effectiveUsage = useMemo<GeminiUsageSnapshot>(() => {
    if (!subscription) return usage;
    return {
      ...usage,
      gtmosCampaignsUsed:
        usage.telemetryReady
          ? usage.gtmosCampaignsUsed
          : Math.max(0, Number(subscription.gtmos_campaigns_quantity_used ?? 0)),
      gtmosCampaignsEntitled:
        usage.telemetryReady
          ? usage.gtmosCampaignsEntitled
          : Math.max(0, Number(subscription.gtmos_campaigns_quantity ?? usage.gtmosCampaignsEntitled)),
      leadsUsed:
        usage.telemetryReady
          ? usage.leadsUsed
          : Math.max(0, Number(subscription.leads_quantity_used ?? 0)),
      leadsEntitled:
        usage.telemetryReady
          ? usage.leadsEntitled
          : Math.max(0, Number(subscription.leads_quantity ?? usage.leadsEntitled)),
      pipelineOpportunitiesUsed:
        usage.telemetryReady
          ? usage.pipelineOpportunitiesUsed
          : Math.max(0, Number(subscription.pipeline_opportunities_quantity_used ?? 0)),
      pipelineOpportunitiesEntitled:
        usage.telemetryReady
          ? usage.pipelineOpportunitiesEntitled
          : Math.max(
              0,
              Number(subscription.pipeline_opportunities_quantity ?? usage.pipelineOpportunitiesEntitled)
            ),
      veBusinessCaseUsed:
        usage.telemetryReady
          ? usage.veBusinessCaseUsed
          : subscription.ve_business_case_quantity_used === null ||
              subscription.ve_business_case_quantity_used === undefined
            ? null
            : Math.max(0, Number(subscription.ve_business_case_quantity_used)),
      veBusinessCaseEntitled:
        usage.telemetryReady
          ? usage.veBusinessCaseEntitled
          : Math.max(0, Number(subscription.ve_business_case_quantity ?? usage.veBusinessCaseEntitled))
    };
  }, [usage, subscription]);

  if (!isAuthenticatedWorkspaceUser) {
    return null;
  }

  const creditRatio = usageLoading
    ? 0
    : computeUsageRatio(effectiveUsage.aiCreditsConsumed, effectiveUsage.aiCreditMonthlyLimit);
  const creditPercent = Math.round(creditRatio * 100);
  const creditBlocked =
    !usageLoading &&
    (effectiveUsage.aiCreditMonthlyLimit <= 0 ||
      effectiveUsage.aiCreditsConsumed >= effectiveUsage.aiCreditMonthlyLimit);

  const rpmPct = computeMiniBarPercent(effectiveUsage.rpm, effectiveUsage.rpmLimit);
  const rpdPct = computeMiniBarPercent(effectiveUsage.rpd, effectiveUsage.rpdLimit);
  const rpmBlocked =
    !usageLoading && (effectiveUsage.rpmLimit <= 0 || effectiveUsage.rpm >= effectiveUsage.rpmLimit);
  const rpdBlocked =
    !usageLoading && (effectiveUsage.rpdLimit <= 0 || effectiveUsage.rpd >= effectiveUsage.rpdLimit);

  const cx = 105;
  const cy = 96;
  const radius = 70;
  const semiCircumference = Math.PI * radius;
  const arcPath = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;
  const clampedRatio = Math.min(1, Math.max(0, creditRatio));
  const thumbAngle = Math.PI * (1 - clampedRatio);
  const thumbX = cx + radius * Math.cos(thumbAngle);
  const thumbY = cy - radius * Math.sin(thumbAngle);

  const ticks = Array.from({ length: 31 }, (_, idx) => {
    const tickRatio = idx / 30;
    const isMajor = idx % 5 === 0;
    const innerR = radius + 12;
    const outerR = isMajor ? radius + 21 : radius + 17;
    const angle = Math.PI * (1 - tickRatio);
    return {
      idx,
      isMajor,
      active: clampedRatio > 0 && tickRatio <= clampedRatio + 0.001,
      x1: cx + innerR * Math.cos(angle),
      y1: cy - innerR * Math.sin(angle),
      x2: cx + outerR * Math.cos(angle),
      y2: cy - outerR * Math.sin(angle)
    };
  });

  const quantityBars = [
    {
      key: 'gtmos',
      label: 'GTMOS Campaigns',
      used: effectiveUsage.gtmosCampaignsUsed,
      entitled: effectiveUsage.gtmosCampaignsEntitled
    },
    {
      key: 'leads',
      label: 'Leads (Peak Stage)',
      sublabel: effectiveUsage.leadCanvasColumns
        ? `L: ${effectiveUsage.leadCanvasColumns.lead_count} · M: ${effectiveUsage.leadCanvasColumns.mql_count} · S: ${effectiveUsage.leadCanvasColumns.sql_count} · O: ${effectiveUsage.leadCanvasColumns.opportunity_count}`
        : 'Across Lead, MQL, SQL, Opportunity',
      used: effectiveUsage.leadsUsed,
      entitled: effectiveUsage.leadsEntitled
    },
    {
      key: 'pipeline',
      label: 'Pipeline Opportunities',
      used: effectiveUsage.pipelineOpportunitiesUsed,
      entitled: effectiveUsage.pipelineOpportunitiesEntitled
    },
    {
      key: 've',
      label: 'VE Business Cases',
      used: effectiveUsage.veBusinessCaseUsed,
      entitled: effectiveUsage.veBusinessCaseEntitled
    }
  ];

  const darkArcGradId = `${gradientBaseId}-arc-dark`;
  const lightArcGradId = `${gradientBaseId}-arc-light`;
  const warnArcGradId = `${gradientBaseId}-arc-warn`;
  const criticalArcGradId = `${gradientBaseId}-arc-crit`;

  return (
    <div className="fixed top-[108px] right-6 z-[60]">
      {/* Floated Monitor Button */}
      <motion.button
        ref={triggerButtonRef}
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close Usage Monitoring' : 'Open Usage Monitoring'}
        aria-expanded={isOpen}
        title="Usage Monitoring"
        className="w-10 h-10 bg-accent text-white rounded-full shadow-lg flex items-center justify-center hover:bg-accent/90 transition-colors cursor-pointer"
      >
        {isOpen ? <X size={18} /> : <Monitor size={18} />}
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.section
            role="dialog"
            aria-label="Usage Monitoring"
            initial={{
              opacity: 0,
              y: panelPlacement.direction === 'below' ? -14 : 14,
              scale: 0.95
            }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: panelPlacement.direction === 'below' ? -14 : 14,
              scale: 0.95
            }}
            transition={{ duration: 0.18 }}
            style={{ maxHeight: `${panelPlacement.maxHeightPx}px` }}
            className={`absolute right-0 ${
              panelPlacement.direction === 'below' ? 'top-full mt-3' : 'bottom-full mb-3'
            } w-[min(312px,calc(100vw-3rem))] overflow-y-auto custom-scrollbar-vertical rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141517] text-slate-900 dark:text-slate-100 shadow-2xl p-3.5`}
          >
            {/* Header */}
            <div className="relative flex items-center justify-center mb-1">
              <h2 className="text-[18px] font-bold mt-3 mb-5 tracking-tight text-slate-900 dark:text-white">
                Usage Monitoring
              </h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close usage monitoring"
                className="absolute right-0 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            {/* 1. AI Credit/Mo Semi-Circular Gauge */}
            <div className="flex flex-col items-center">
              <div className="relative w-[204px] h-[108px]">
                <svg
                  viewBox="0 0 210 112"
                  className="w-full h-full overflow-visible"
                  aria-label="Monthly AI Credit consumption gauge"
                >
                  <defs>
                    <linearGradient
                      id={darkArcGradId}
                      gradientUnits="userSpaceOnUse"
                      x1={cx - radius}
                      y1={cy}
                      x2={cx + radius}
                      y2={cy - radius}
                    >
                      <stop offset="0%" stopColor="#75797E" />
                      <stop offset="38%" stopColor="#D4D7DC" />
                      <stop offset="68%" stopColor="#FFFFFF" />
                      <stop offset="100%" stopColor="#C8CCD2" />
                    </linearGradient>
                    <linearGradient
                      id={lightArcGradId}
                      gradientUnits="userSpaceOnUse"
                      x1={cx - radius}
                      y1={cy}
                      x2={cx + radius}
                      y2={cy - radius}
                    >
                      <stop offset="0%" stopColor="#0369A1" />
                      <stop offset="55%" stopColor="#00A3E0" />
                      <stop offset="100%" stopColor="#38BDF8" />
                    </linearGradient>
                    <linearGradient
                      id={warnArcGradId}
                      gradientUnits="userSpaceOnUse"
                      x1={cx - radius}
                      y1={cy}
                      x2={cx + radius}
                      y2={cy - radius}
                    >
                      <stop offset="0%" stopColor="#D97706" />
                      <stop offset="100%" stopColor="#F59E0B" />
                    </linearGradient>
                    <linearGradient
                      id={criticalArcGradId}
                      gradientUnits="userSpaceOnUse"
                      x1={cx - radius}
                      y1={cy}
                      x2={cx + radius}
                      y2={cy - radius}
                    >
                      <stop offset="0%" stopColor="#DC2626" />
                      <stop offset="100%" stopColor="#F87171" />
                    </linearGradient>
                  </defs>

                  {/* Outer radial tick marks */}
                  {ticks.map((tick) => (
                    <line
                      key={tick.idx}
                      x1={tick.x1}
                      y1={tick.y1}
                      x2={tick.x2}
                      y2={tick.y2}
                      strokeWidth={tick.isMajor ? 2 : 1.5}
                      strokeLinecap="round"
                      className={
                        tick.active
                          ? 'stroke-slate-700 dark:stroke-zinc-100 transition-colors duration-300'
                          : 'stroke-slate-300 dark:stroke-white/20 transition-colors duration-300'
                      }
                    />
                  ))}

                  {/* Background gauge track */}
                  <path
                    d={arcPath}
                    fill="none"
                    strokeWidth={14}
                    strokeLinecap="round"
                    className="stroke-slate-200 dark:stroke-[#323438]"
                  />

                  {/* Active gauge progress arc */}
                  {clampedRatio > 0 && (
                    <>
                      <path
                        d={arcPath}
                        fill="none"
                        strokeWidth={14}
                        strokeLinecap="round"
                        strokeDasharray={semiCircumference}
                        strokeDashoffset={semiCircumference * (1 - clampedRatio)}
                        stroke={
                          creditBlocked || creditPercent >= 100
                            ? `url(#${criticalArcGradId})`
                            : creditPercent >= 80
                              ? `url(#${warnArcGradId})`
                              : `url(#${lightArcGradId})`
                        }
                        className="dark:hidden transition-[stroke-dashoffset] duration-300"
                      />
                      <path
                        d={arcPath}
                        fill="none"
                        strokeWidth={14}
                        strokeLinecap="round"
                        strokeDasharray={semiCircumference}
                        strokeDashoffset={semiCircumference * (1 - clampedRatio)}
                        stroke={
                          creditBlocked || creditPercent >= 100
                            ? `url(#${criticalArcGradId})`
                            : creditPercent >= 80
                              ? `url(#${warnArcGradId})`
                              : `url(#${darkArcGradId})`
                        }
                        className="hidden dark:inline transition-[stroke-dashoffset] duration-300"
                      />
                    </>
                  )}

                  {/* Target-ring indicator at current arc value */}
                  {!usageLoading && (
                    <g transform={`translate(${thumbX}, ${thumbY})`}>
                      <circle r={8} className="fill-slate-900 dark:fill-white" />
                      <circle r={5.2} className="fill-white dark:fill-[#141517]" />
                      <circle r={2.5} className="fill-slate-900 dark:fill-white" />
                    </g>
                  )}
                </svg>

                {/* Center Metric inside Gauge Arch */}
                <div className="absolute inset-x-0 bottom-2 flex flex-col items-center justify-end pointer-events-none">
                  <span
                    className={`text-2xl font-extrabold leading-none tracking-tight tabular-nums ${getValueColorClass(
                      creditPercent,
                      creditBlocked
                    )}`}
                  >
                    {usageLoading ? '—' : formatAiCreditCount(effectiveUsage.aiCreditsConsumed)}
                  </span>
                  <span className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-300 tabular-nums">
                    of {usageLoading ? '—' : formatAiCreditCount(effectiveUsage.aiCreditMonthlyLimit)} AI Credit/Mo
                  </span>
                </div>
              </div>
            </div>

            {/* 1b. AI Credit Monthly Reset Message Strip */}
            <div className="mt-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B1E21] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[9.5px] font-mono">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                <Clock className="h-2.5 w-2.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>Reset {effectiveUsage.ptMonthResetLabel}</span>
              </span>
              <span className="text-slate-500 dark:text-slate-400 truncate text-right tabular-nums">
                in {effectiveUsage.monthlyDaysLabel} · {effectiveUsage.localMonthResetLabel}
              </span>
            </div>

            {/* 2. RPM, RPD, and RPD Reset Message Strip */}
            <div className="mt-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B1E21] px-2.5 py-1.5 flex items-center justify-between gap-2">
              <div className="min-w-[54px] flex-1 space-y-1">
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    RPM
                  </span>
                  <span
                    className={`text-[10.5px] font-mono font-bold tabular-nums ${
                      usageLoading ? 'text-slate-800 dark:text-white' : getValueColorClass(rpmPct, rpmBlocked)
                    }`}
                  >
                    {usageLoading
                      ? '—'
                      : `${effectiveUsage.rpm}/${effectiveUsage.rpmLimit.toLocaleString()}`}
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-black/40 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${getMiniBarColor(
                      rpmPct,
                      'bg-sky-500 dark:bg-amber-500',
                      rpmBlocked
                    )}`}
                    style={{ width: `${usageLoading ? 0 : rpmPct}%` }}
                  />
                </div>
              </div>

              <div className="h-6 w-px bg-slate-200 dark:bg-white/10 shrink-0" aria-hidden="true" />

              <div className="min-w-[58px] flex-1 space-y-1">
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    RPD
                  </span>
                  <span
                    className={`text-[10.5px] font-mono font-bold tabular-nums ${
                      usageLoading ? 'text-slate-800 dark:text-white' : getValueColorClass(rpdPct, rpdBlocked)
                    }`}
                  >
                    {usageLoading
                      ? '—'
                      : `${effectiveUsage.rpd.toLocaleString()}/${effectiveUsage.rpdLimit.toLocaleString()}`}
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-black/40 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${getMiniBarColor(
                      rpdPct,
                      'bg-accent',
                      rpdBlocked
                    )}`}
                    style={{ width: `${usageLoading ? 0 : rpdPct}%` }}
                  />
                </div>
              </div>

              <div className="h-6 w-px bg-slate-200 dark:bg-white/10 shrink-0" aria-hidden="true" />

              <div className="flex flex-col leading-tight shrink-0 text-right">
                <span className="inline-flex items-center justify-end gap-1 text-[9.5px] font-mono font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                  <Clock className="h-2.5 w-2.5 text-amber-500 shrink-0" />
                  <span>Reset {effectiveUsage.localResetTimeLabel}</span>
                </span>
                <span className="text-[8.5px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                  {effectiveUsage.ptResetLabel} · in {effectiveUsage.countdownLabel}
                </span>
              </div>
            </div>

            {/* 3-6. Engine Resource Quantity Progress Bars */}
            <div className="mt-3 space-y-2.5">
              {quantityBars.map((item) => {
                const pct = usageLoading ? 0 : getQuantityBarPercent(item.used, item.entitled);
                const atLimit =
                  !usageLoading &&
                  item.used !== null &&
                  item.entitled > 0 &&
                  item.used >= item.entitled;
                const fillClass = atLimit ? 'bg-red-500' : 'bg-accent';
                const usedLabel = usageLoading
                  ? '—'
                  : item.used === null
                    ? '—'
                    : item.used.toLocaleString();
                const entitledLabel = usageLoading ? '—' : item.entitled.toLocaleString();

                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-[11px]">
                      <div className="flex flex-col min-w-0">
                        <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                          {item.label}
                        </span>
                        {(item as any).sublabel && (
                          <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500 truncate">
                            {(item as any).sublabel}
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-100 tabular-nums shrink-0">
                        {usedLabel} / {entitledLabel}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#323438] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
};
