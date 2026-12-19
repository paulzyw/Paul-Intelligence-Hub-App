import { supabase } from '../../../../lib/supabase';
import {
  getActiveRevOSOrganizationId,
  resolveAuthenticatedRevOSUserId
} from '../../utils/userIsolation';
import { fetchLeadCanvasColumnCountsBackend } from '../../services/authAdminService';
import {
  ENGINE_DISPLAY_LABELS,
  GeminiResetTimeInfo,
  MonthlyAiCreditResetInfo,
  TRACKED_REVOS_ENGINES,
  TrackedRevOSEngine,
  formatAiCreditCount,
  formatCompactTokenCount,
  formatCountdownDuration,
  getCurrentGoogleAiStudioDayStart,
  getCurrentPtMonthString,
  getGoogleResetTimeInfo,
  getMonthlyAiCreditResetInfo,
  getNextGoogleAiStudioResetInstant,
  getPtCalendarDateString,
  isRevOSAccountActive,
  isWithinExpirationDate
} from './geminiResetTimeUtils';

export {
  ENGINE_DISPLAY_LABELS,
  TRACKED_REVOS_ENGINES,
  formatAiCreditCount,
  formatCompactTokenCount,
  formatCountdownDuration,
  getCurrentGoogleAiStudioDayStart,
  getCurrentPtMonthString,
  getGoogleResetTimeInfo,
  getMonthlyAiCreditResetInfo,
  getNextGoogleAiStudioResetInstant,
  getPtCalendarDateString,
  isRevOSAccountActive,
  isWithinExpirationDate
};
export type { GeminiResetTimeInfo, MonthlyAiCreditResetInfo, TrackedRevOSEngine };

export interface GeminiEngineUsageBreakdown {
  engine: TrackedRevOSEngine;
  label: string;
  requestsToday: number;
  inputTokensToday: number;
  outputTokensToday: number;
}

export const DEFAULT_GEMINI_LIMITS = {
  rpmLimit: 15,
  rpdLimit: 1500,
  aiCreditMonthlyLimit: 100
} as const;

export interface GeminiUsageSnapshot {
  userId: string | null;
  fetchedAt: string;
  rpm: number;
  rpd: number;
  rpmLimit: number;
  rpdLimit: number;
  aiCreditsConsumed: number;
  aiCreditMonthlyLimit: number;
  inputTokenPerMonth: number;
  outputTokenPerMonth: number;
  organizationType: 'Personal' | 'Enterprise';
  expirationDate: string | null;
  isLicenseActive: boolean;
  accountActive: boolean;
  dailyInputTokens: number;
  dailyOutputTokens: number;
  peakRpmToday: number;
  currentMinuteStartIso: string;
  ptDayStartIso: string;
  nextPtResetIso: string;
  ptResetLabel: string;
  localResetTimeLabel: string;
  localResetFullLabel: string;
  localTimeZone: string;
  countdownLabel: string;
  nextMonthlyResetIso: string;
  ptMonthResetLabel: string;
  localMonthResetLabel: string;
  daysUntilMonthlyReset: number;
  monthlyDaysLabel: string;
  byEngineToday: GeminiEngineUsageBreakdown[];
  telemetryReady: boolean;
  organizationId?: string | null;
  organizationName?: string | null;
  orgAiCreditPool?: number | null;
  orgAiCreditsUsed?: number | null;
  gtmosCampaignsUsed: number;
  gtmosCampaignsEntitled: number;
  leadsUsed: number;
  leadsEntitled: number;
  leadCanvasColumns?: {
    lead_count: number;
    mql_count: number;
    sql_count: number;
    opportunity_count: number;
    max_count: number;
  };
  pipelineOpportunitiesUsed: number;
  pipelineOpportunitiesEntitled: number;
  veBusinessCaseUsed: number | null;
  veBusinessCaseEntitled: number;
  dataRetentionDays?: number;
  purchasedLicenses?: number;
}

function computeMonthlyCreditsFromUsage(
  orgSub: any,
  creditDefs: any[],
  currentPtMonth: string
): { inputTokens: number; outputTokens: number; creditsConsumed: number } {
  const isStaleMonth = Boolean(
    orgSub?.ai_credit_reset_month && orgSub.ai_credit_reset_month !== currentPtMonth
  );
  if (isStaleMonth) {
    return { inputTokens: 0, outputTokens: 0, creditsConsumed: 0 };
  }

  const inputTokens = Math.max(0, Number(orgSub?.input_token_per_month || 0));
  const outputTokens = Math.max(0, Number(orgSub?.output_token_per_month || 0));
  const activeDef =
    (creditDefs || []).find((d: any) => Number(d?.one_unit_credit_equivalent || 0) > 0) || null;

  if (activeDef && (inputTokens > 0 || outputTokens > 0)) {
    const inPrice = Math.max(0, Number(activeDef.input_token_price_per_million || 0));
    const outPrice = Math.max(0, Number(activeDef.output_token_price_per_million || 0));
    const oneUnit = Number(activeDef.one_unit_credit_equivalent || 0);
    if (oneUnit > 0) {
      const credits = ((inPrice * inputTokens) / 1_000_000 + (outPrice * outputTokens) / 1_000_000) / oneUnit;
      return {
        inputTokens,
        outputTokens,
        creditsConsumed: Number(credits.toFixed(4))
      };
    }
  }

  return {
    inputTokens,
    outputTokens,
    creditsConsumed: Number(Number(orgSub?.org_ai_credits_used || 0).toFixed(4))
  };
}

export function createEmptyGeminiUsageSnapshot(
  userId: string | null = null,
  now: Date = new Date(),
  overrideLocalTimeZone?: string,
  telemetryReady = true
): GeminiUsageSnapshot {
  const minuteStart = new Date(now);
  minuteStart.setUTCSeconds(0, 0);
  const resetInfo = getGoogleResetTimeInfo(now, overrideLocalTimeZone);
  const monthlyResetInfo = getMonthlyAiCreditResetInfo(now, overrideLocalTimeZone);

  return {
    userId,
    fetchedAt: now.toISOString(),
    rpm: 0,
    rpd: 0,
    rpmLimit: DEFAULT_GEMINI_LIMITS.rpmLimit,
    rpdLimit: DEFAULT_GEMINI_LIMITS.rpdLimit,
    aiCreditsConsumed: 0,
    aiCreditMonthlyLimit: DEFAULT_GEMINI_LIMITS.aiCreditMonthlyLimit,
    inputTokenPerMonth: 0,
    outputTokenPerMonth: 0,
    organizationType: 'Personal',
    expirationDate: null,
    isLicenseActive: true,
    accountActive: true,
    dailyInputTokens: 0,
    dailyOutputTokens: 0,
    peakRpmToday: 0,
    currentMinuteStartIso: minuteStart.toISOString(),
    ptDayStartIso: resetInfo.ptDayStartIso,
    nextPtResetIso: resetInfo.nextPtResetIso,
    ptResetLabel: resetInfo.ptResetLabel,
    localResetTimeLabel: resetInfo.localResetTimeLabel,
    localResetFullLabel: resetInfo.localResetFullLabel,
    localTimeZone: resetInfo.localTimeZone,
    countdownLabel: resetInfo.countdownLabel,
    nextMonthlyResetIso: monthlyResetInfo.nextMonthResetIso,
    ptMonthResetLabel: monthlyResetInfo.ptMonthResetLabel,
    localMonthResetLabel: monthlyResetInfo.localMonthResetLabel,
    daysUntilMonthlyReset: monthlyResetInfo.daysUntilReset,
    monthlyDaysLabel: monthlyResetInfo.daysLabel,
    byEngineToday: TRACKED_REVOS_ENGINES.map((engine) => ({
      engine,
      label: ENGINE_DISPLAY_LABELS[engine],
      requestsToday: 0,
      inputTokensToday: 0,
      outputTokensToday: 0
    })),
    telemetryReady,
    gtmosCampaignsUsed: 0,
    gtmosCampaignsEntitled: 10,
    leadsUsed: 0,
    leadsEntitled: 50,
    pipelineOpportunitiesUsed: 0,
    pipelineOpportunitiesEntitled: 25,
    veBusinessCaseUsed: null,
    veBusinessCaseEntitled: 10
  };
}

function isMissingMeteringRelationError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

/**
 * Fetches live Gemini operational consumption strictly for the authenticated user
 * across the 4 RevOS engines (gtmos-api, lead-qualification, pipeline-assessment, revenue-intelligence).
 */
export async function fetchMyGeminiUsageSnapshot(
  explicitUserId?: string | null,
  now: Date = new Date(),
  explicitOrgId?: string | null
): Promise<GeminiUsageSnapshot> {
  const userId = explicitUserId || (await resolveAuthenticatedRevOSUserId());
  if (!userId) {
    return createEmptyGeminiUsageSnapshot(null, now);
  }

  const initialOrgId =
    explicitOrgId !== undefined ? explicitOrgId : getActiveRevOSOrganizationId();
  const base = createEmptyGeminiUsageSnapshot(userId, now);
  const minuteStartMs = new Date(base.currentMinuteStartIso).getTime();
  const ptDayStartMs = new Date(base.ptDayStartIso).getTime();
  const currentPtMonth = getCurrentPtMonthString(now);

  try {
    const [bucketsRes, logsRes, revosProfileRes, creditDefsRes, orgRes, orgSubRes, orgBucketsRes] =
      await Promise.all([
        supabase
          .from('gemini_usage_buckets')
          .select('window_type, window_start, request_count, input_tokens, output_tokens')
          .eq('user_id', userId)
          .gte('window_start', base.ptDayStartIso)
          .order('window_start', { ascending: false })
          .limit(1500),
        supabase
          .from('gemini_usage_logs')
          .select('engine, input_tokens, output_tokens, counts_toward_quota, created_at')
          .eq('user_id', userId)
          .gte('created_at', base.ptDayStartIso)
          .order('created_at', { ascending: false })
          .limit(2000),
        supabase
          .from('revos_profiles')
          .select(
            'is_active, expiration_date, organization_type, org_id, rpm_limit, rpd_limit, ai_credit_monthly_limit, gtmos_campaigns_quantity, leads_quantity, pipeline_opportunities_quantity, ve_business_case_quantity, gtmos_campaigns_quantity_used, leads_quantity_used, pipeline_opportunities_quantity_used, ve_business_case_quantity_used'
          )
          .eq('id', userId)
          .maybeSingle(),
        supabase
          .from('ai_credit_definitions')
          .select(
            'input_token_price_per_million, output_token_price_per_million, one_unit_credit_equivalent, updated_at'
          )
          .order('updated_at', { ascending: false }),
        initialOrgId
          ? supabase
              .from('organizations')
              .select('id, name, org_type, status, retention_days')
              .eq('id', initialOrgId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null } as any),
        initialOrgId
          ? supabase
              .from('organization_subscriptions')
              .select(
                'purchased_licenses, retention_days, org_rpm_limit, org_rpd_limit, org_ai_credit_pool, org_ai_credits_used, input_token_per_month, output_token_per_month, ai_credit_reset_month, gtmos_campaigns_quantity, leads_quantity, pipeline_opportunities_quantity, ve_business_case_quantity, gtmos_campaigns_quantity_used, leads_quantity_used, pipeline_opportunities_quantity_used, ve_business_case_quantity_used, expires_at, status'
              )
              .eq('organization_id', initialOrgId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null } as any),
        initialOrgId
          ? supabase
              .from('organization_gemini_usage_buckets')
              .select('window_type, window_start, request_count, input_tokens, output_tokens')
              .eq('organization_id', initialOrgId)
              .gte('window_start', base.ptDayStartIso)
              .order('window_start', { ascending: false })
              .limit(1500)
          : Promise.resolve({ data: null, error: null } as any)
      ]);

    if (
      (bucketsRes.error && isMissingMeteringRelationError(bucketsRes.error)) &&
      (logsRes.error && isMissingMeteringRelationError(logsRes.error))
    ) {
      return createEmptyGeminiUsageSnapshot(userId, now, undefined, false);
    }

    const rp = revosProfileRes?.data || null;
    const resolvedOrgId: string | null = initialOrgId || rp?.org_id || null;

    let orgRecord = orgRes?.data || null;
    let orgSub = orgSubRes?.data || null;
    let orgBucketRows = orgBucketsRes?.data || null;

    if (!initialOrgId && resolvedOrgId) {
      const [fallbackOrgRes, fallbackSubRes, fallbackBucketsRes] = await Promise.all([
        supabase
          .from('organizations')
          .select('id, name, org_type, status, retention_days')
          .eq('id', resolvedOrgId)
          .maybeSingle(),
        supabase
          .from('organization_subscriptions')
          .select(
            'purchased_licenses, retention_days, org_rpm_limit, org_rpd_limit, org_ai_credit_pool, org_ai_credits_used, input_token_per_month, output_token_per_month, ai_credit_reset_month, gtmos_campaigns_quantity, leads_quantity, pipeline_opportunities_quantity, ve_business_case_quantity, gtmos_campaigns_quantity_used, leads_quantity_used, pipeline_opportunities_quantity_used, ve_business_case_quantity_used, expires_at, status'
          )
          .eq('organization_id', resolvedOrgId)
          .maybeSingle(),
        supabase
          .from('organization_gemini_usage_buckets')
          .select('window_type, window_start, request_count, input_tokens, output_tokens')
          .eq('organization_id', resolvedOrgId)
          .gte('window_start', base.ptDayStartIso)
          .order('window_start', { ascending: false })
          .limit(1500)
      ]);
      orgRecord = fallbackOrgRes?.data || null;
      orgSub = fallbackSubRes?.data || null;
      orgBucketRows = fallbackBucketsRes?.data || null;
    }

    const isEnterpriseOrg = orgRecord?.org_type === 'Enterprise' || rp?.organization_type === 'Enterprise';
    const orgBuckets =
      isEnterpriseOrg && Array.isArray(orgBucketRows) && orgBucketRows.length > 0
        ? orgBucketRows
        : [];
    const buckets =
      orgBuckets.length > 0
        ? orgBuckets
        : Array.isArray(bucketsRes.data)
          ? bucketsRes.data
          : [];
    const logs = Array.isArray(logsRes.data) ? logsRes.data : [];

    const rpmLimit = Math.max(
      0,
      isEnterpriseOrg && orgSub?.org_rpm_limit !== undefined && orgSub?.org_rpm_limit !== null
        ? Number(orgSub.org_rpm_limit)
        : rp?.rpm_limit !== undefined && rp?.rpm_limit !== null
          ? Number(rp.rpm_limit)
          : DEFAULT_GEMINI_LIMITS.rpmLimit
    );
    const rpdLimit = Math.max(
      0,
      isEnterpriseOrg && orgSub?.org_rpd_limit !== undefined && orgSub?.org_rpd_limit !== null
        ? Number(orgSub.org_rpd_limit)
        : rp?.rpd_limit !== undefined && rp?.rpd_limit !== null
          ? Number(rp.rpd_limit)
          : DEFAULT_GEMINI_LIMITS.rpdLimit
    );

    const creditDefs = Array.isArray(creditDefsRes?.data) ? creditDefsRes.data : [];
    const monthlyUsage = computeMonthlyCreditsFromUsage(orgSub, creditDefs, currentPtMonth);
    const aiCreditsConsumed = monthlyUsage.creditsConsumed;

    const aiCreditMonthlyLimit = Math.max(
      0,
      isEnterpriseOrg
        ? orgSub?.org_ai_credit_pool !== undefined && orgSub?.org_ai_credit_pool !== null
          ? Number(orgSub.org_ai_credit_pool)
          : rp?.ai_credit_monthly_limit !== undefined && rp?.ai_credit_monthly_limit !== null
            ? Number(rp.ai_credit_monthly_limit)
            : 1500
        : rp?.ai_credit_monthly_limit !== undefined && rp?.ai_credit_monthly_limit !== null
          ? Number(rp.ai_credit_monthly_limit)
          : orgSub?.org_ai_credit_pool !== undefined && orgSub?.org_ai_credit_pool !== null
            ? Number(orgSub.org_ai_credit_pool)
            : DEFAULT_GEMINI_LIMITS.aiCreditMonthlyLimit
    );

    const gtmosCampaignsEntitled = Math.max(
      0,
      Number(
        isEnterpriseOrg
          ? orgSub?.gtmos_campaigns_quantity ?? rp?.gtmos_campaigns_quantity ?? 30
          : rp?.gtmos_campaigns_quantity ?? orgSub?.gtmos_campaigns_quantity ?? 1
      )
    );
    const leadsEntitled = Math.max(
      0,
      Number(
        isEnterpriseOrg
          ? orgSub?.leads_quantity ?? rp?.leads_quantity ?? 200
          : rp?.leads_quantity ?? orgSub?.leads_quantity ?? 5
      )
    );
    const pipelineOpportunitiesEntitled = Math.max(
      0,
      Number(
        isEnterpriseOrg
          ? orgSub?.pipeline_opportunities_quantity ?? rp?.pipeline_opportunities_quantity ?? 100
          : rp?.pipeline_opportunities_quantity ?? orgSub?.pipeline_opportunities_quantity ?? 2
      )
    );
    const veBusinessCaseEntitled = Math.max(
      0,
      Number(
        isEnterpriseOrg
          ? orgSub?.ve_business_case_quantity ?? rp?.ve_business_case_quantity ?? 30
          : rp?.ve_business_case_quantity ?? orgSub?.ve_business_case_quantity ?? 1
      )
    );

    const colCounts = await fetchLeadCanvasColumnCountsBackend(resolvedOrgId || null).catch(() => null);
    const leadCanvasColumns = colCounts && typeof colCounts === 'object' && 'max_count' in colCounts ? {
      lead_count: Number(colCounts.lead_count || 0),
      mql_count: Number(colCounts.mql_count || 0),
      sql_count: Number(colCounts.sql_count || 0),
      opportunity_count: Number(colCounts.opportunity_count || 0),
      max_count: Number(colCounts.max_count || 0)
    } : undefined;

    const gtmosCampaignsUsed = Math.max(
      0,
      Number(orgSub?.gtmos_campaigns_quantity_used ?? rp?.gtmos_campaigns_quantity_used ?? 0)
    );
    const leadsUsed = Math.max(
      0,
      leadCanvasColumns
        ? leadCanvasColumns.max_count
        : Number(orgSub?.leads_quantity_used ?? rp?.leads_quantity_used ?? 0)
    );
    const pipelineOpportunitiesUsed = Math.max(
      0,
      Number(
        orgSub?.pipeline_opportunities_quantity_used ??
          rp?.pipeline_opportunities_quantity_used ??
          0
      )
    );
    const rawVeUsed =
      orgSub?.ve_business_case_quantity_used ?? rp?.ve_business_case_quantity_used ?? null;
    const veBusinessCaseUsed =
      rawVeUsed !== null && rawVeUsed !== undefined ? Math.max(0, Number(rawVeUsed)) : null;

    const organizationType: 'Personal' | 'Enterprise' = isEnterpriseOrg ? 'Enterprise' : 'Personal';
    const rawExp = isEnterpriseOrg
      ? orgSub?.expires_at || rp?.expiration_date
      : rp?.expiration_date || orgSub?.expires_at;
    const expirationDate: string | null = rawExp ? String(rawExp).slice(0, 10) : null;
    const isLicenseActive = isEnterpriseOrg
      ? orgRecord?.status === 'active'
      : rp
        ? rp.is_active !== false
        : true;
    const accountActive = isRevOSAccountActive(isLicenseActive, expirationDate, now);

    // Aggregate per-engine breakdown from today's logs (strictly 4 RevOS engines)
    const engineMap = new Map<TrackedRevOSEngine, GeminiEngineUsageBreakdown>(
      TRACKED_REVOS_ENGINES.map((engine) => [
        engine,
        {
          engine,
          label: ENGINE_DISPLAY_LABELS[engine],
          requestsToday: 0,
          inputTokensToday: 0,
          outputTokensToday: 0
        }
      ])
    );

    let logRpd = 0;
    let logDailyIn = 0;
    let logDailyOut = 0;
    let logRpm = 0;
    const logMinuteTotals = new Map<number, { req: number; inTok: number; outTok: number }>();

    for (const row of logs) {
      if (row.counts_toward_quota === false) continue;
      const rawEng = String(row.engine || '');
      const eng = (rawEng === 'value_engineering' ? 'value-engineering' : rawEng) as TrackedRevOSEngine;
      if (!engineMap.has(eng)) continue;

      const inTok = Math.max(0, Number(row.input_tokens || 0));
      const outTok = Math.max(0, Number(row.output_tokens || 0));
      const createdMs = new Date(row.created_at).getTime();
      if (!Number.isFinite(createdMs) || createdMs < ptDayStartMs) continue;

      logRpd += 1;
      logDailyIn += inTok;
      logDailyOut += outTok;

      const entry = engineMap.get(eng)!;
      entry.requestsToday += 1;
      entry.inputTokensToday += inTok;
      entry.outputTokensToday += outTok;

      const minBucketMs = Math.floor(createdMs / 60000) * 60000;
      const agg = logMinuteTotals.get(minBucketMs) || { req: 0, inTok: 0, outTok: 0 };
      agg.req += 1;
      agg.inTok += inTok;
      agg.outTok += outTok;
      logMinuteTotals.set(minBucketMs, agg);

      if (minBucketMs === minuteStartMs) {
        logRpm += 1;
      }
    }

    let rpm = 0;
    let rpd = 0;
    let dailyInputTokens = 0;
    let dailyOutputTokens = 0;
    let peakRpmToday = 0;

    if (buckets.length > 0) {
      for (const b of buckets) {
        const wStartMs = new Date(b.window_start).getTime();
        const reqCount = Math.max(0, Number(b.request_count || 0));
        const inTok = Math.max(0, Number(b.input_tokens || 0));
        const outTok = Math.max(0, Number(b.output_tokens || 0));

        if (b.window_type === 'day' && Math.abs(wStartMs - ptDayStartMs) < 60000) {
          rpd += reqCount;
          dailyInputTokens += inTok;
          dailyOutputTokens += outTok;
        } else if (b.window_type === 'minute' && wStartMs >= ptDayStartMs) {
          peakRpmToday = Math.max(peakRpmToday, reqCount);
          if (Math.abs(wStartMs - minuteStartMs) < 1000) {
            rpm += reqCount;
          }
        }
      }
    } else {
      rpm = logRpm;
      rpd = logRpd;
      dailyInputTokens = logDailyIn;
      dailyOutputTokens = logDailyOut;
      for (const m of logMinuteTotals.values()) {
        peakRpmToday = Math.max(peakRpmToday, m.req);
      }
    }

    return {
      ...base,
      rpm,
      rpd,
      rpmLimit,
      rpdLimit,
      aiCreditsConsumed,
      aiCreditMonthlyLimit,
      inputTokenPerMonth: monthlyUsage.inputTokens,
      outputTokenPerMonth: monthlyUsage.outputTokens,
      organizationType,
      expirationDate,
      isLicenseActive,
      accountActive,
      dailyInputTokens,
      dailyOutputTokens,
      peakRpmToday,
      byEngineToday: Array.from(engineMap.values()),
      telemetryReady: true,
      organizationId: resolvedOrgId || null,
      organizationName: orgRecord?.name || null,
      orgAiCreditPool: isEnterpriseOrg && orgSub ? Number(orgSub.org_ai_credit_pool || 0) : null,
      orgAiCreditsUsed: isEnterpriseOrg && orgSub ? aiCreditsConsumed : null,
      gtmosCampaignsUsed,
      gtmosCampaignsEntitled,
      leadsUsed,
      leadsEntitled,
      leadCanvasColumns,
      pipelineOpportunitiesUsed,
      pipelineOpportunitiesEntitled,
      veBusinessCaseUsed,
      veBusinessCaseEntitled,
      dataRetentionDays: Math.max(
        1,
        Number(orgRecord?.retention_days ?? orgSub?.retention_days ?? 7)
      ),
      purchasedLicenses: Math.max(1, Number(orgSub?.purchased_licenses ?? 1))
    };
  } catch {
    return createEmptyGeminiUsageSnapshot(userId, now, undefined, false);
  }
}
