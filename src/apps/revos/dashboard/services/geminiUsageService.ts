import { supabase } from '../../../../lib/supabase';
import {
  getActiveRevOSOrganizationId,
  resolveAuthenticatedRevOSUserId
} from '../../utils/userIsolation';
import {
  ENGINE_DISPLAY_LABELS,
  GeminiResetTimeInfo,
  TRACKED_REVOS_ENGINES,
  TrackedRevOSEngine,
  formatCompactTokenCount,
  formatCountdownDuration,
  getCurrentGoogleAiStudioDayStart,
  getGoogleResetTimeInfo,
  getNextGoogleAiStudioResetInstant,
  getPtCalendarDateString,
  isRevOSAccountActive,
  isWithinExpirationDate
} from './geminiResetTimeUtils';

export {
  ENGINE_DISPLAY_LABELS,
  TRACKED_REVOS_ENGINES,
  formatCompactTokenCount,
  formatCountdownDuration,
  getCurrentGoogleAiStudioDayStart,
  getGoogleResetTimeInfo,
  getNextGoogleAiStudioResetInstant,
  getPtCalendarDateString,
  isRevOSAccountActive,
  isWithinExpirationDate
};
export type { GeminiResetTimeInfo, TrackedRevOSEngine };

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
  inTpmLimit: 250000,
  outTpmLimit: 50000
} as const;

export interface GeminiUsageSnapshot {
  userId: string | null;
  fetchedAt: string;
  rpm: number;
  inputTpm: number;
  outputTpm: number;
  rpd: number;
  rpmLimit: number;
  rpdLimit: number;
  inTpmLimit: number;
  outTpmLimit: number;
  organizationType: 'Personal' | 'Enterprise';
  expirationDate: string | null;
  isLicenseActive: boolean;
  accountActive: boolean;
  dailyInputTokens: number;
  dailyOutputTokens: number;
  peakRpmToday: number;
  peakInputTpmToday: number;
  peakOutputTpmToday: number;
  currentMinuteStartIso: string;
  ptDayStartIso: string;
  nextPtResetIso: string;
  ptResetLabel: string;
  localResetTimeLabel: string;
  localResetFullLabel: string;
  localTimeZone: string;
  countdownLabel: string;
  byEngineToday: GeminiEngineUsageBreakdown[];
  telemetryReady: boolean;
  organizationId?: string | null;
  organizationName?: string | null;
  orgAiCreditPool?: number | null;
  orgAiCreditsUsed?: number | null;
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

  return {
    userId,
    fetchedAt: now.toISOString(),
    rpm: 0,
    inputTpm: 0,
    outputTpm: 0,
    rpd: 0,
    rpmLimit: DEFAULT_GEMINI_LIMITS.rpmLimit,
    rpdLimit: DEFAULT_GEMINI_LIMITS.rpdLimit,
    inTpmLimit: DEFAULT_GEMINI_LIMITS.inTpmLimit,
    outTpmLimit: DEFAULT_GEMINI_LIMITS.outTpmLimit,
    organizationType: 'Personal',
    expirationDate: null,
    isLicenseActive: true,
    accountActive: true,
    dailyInputTokens: 0,
    dailyOutputTokens: 0,
    peakRpmToday: 0,
    peakInputTpmToday: 0,
    peakOutputTpmToday: 0,
    currentMinuteStartIso: minuteStart.toISOString(),
    ptDayStartIso: resetInfo.ptDayStartIso,
    nextPtResetIso: resetInfo.nextPtResetIso,
    ptResetLabel: resetInfo.ptResetLabel,
    localResetTimeLabel: resetInfo.localResetTimeLabel,
    localResetFullLabel: resetInfo.localResetFullLabel,
    localTimeZone: resetInfo.localTimeZone,
    countdownLabel: resetInfo.countdownLabel,
    byEngineToday: TRACKED_REVOS_ENGINES.map((engine) => ({
      engine,
      label: ENGINE_DISPLAY_LABELS[engine],
      requestsToday: 0,
      inputTokensToday: 0,
      outputTokensToday: 0
    })),
    telemetryReady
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

  const orgId =
    explicitOrgId !== undefined ? explicitOrgId : getActiveRevOSOrganizationId();
  const base = createEmptyGeminiUsageSnapshot(userId, now);
  const minuteStartMs = new Date(base.currentMinuteStartIso).getTime();
  const ptDayStartMs = new Date(base.ptDayStartIso).getTime();

  try {
    const [bucketsRes, logsRes, revosProfileRes, orgRes, orgSubRes, orgBucketsRes] =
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
            'is_active, expiration_date, organization_type, rpm_limit, rpd_limit, in_tpm_limit, out_tpm_limit'
          )
          .eq('id', userId)
          .maybeSingle(),
        orgId
          ? supabase
              .from('organizations')
              .select('id, name, org_type, status')
              .eq('id', orgId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null } as any),
        orgId
          ? supabase
              .from('organization_subscriptions')
              .select(
                'org_rpm_limit, org_rpd_limit, org_in_tpm_limit, org_out_tpm_limit, org_ai_credit_pool, org_ai_credits_used, expires_at, status'
              )
              .eq('organization_id', orgId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null } as any),
        orgId
          ? supabase
              .from('organization_gemini_usage_buckets')
              .select('window_type, window_start, request_count, input_tokens, output_tokens')
              .eq('organization_id', orgId)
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

    const orgRecord = orgRes?.data || null;
    const orgSub = orgSubRes?.data || null;
    const isEnterpriseOrg = orgRecord?.org_type === 'Enterprise';
    const orgBuckets =
      isEnterpriseOrg && Array.isArray(orgBucketsRes?.data) && orgBucketsRes.data.length > 0
        ? orgBucketsRes.data
        : [];
    const buckets =
      orgBuckets.length > 0
        ? orgBuckets
        : Array.isArray(bucketsRes.data)
          ? bucketsRes.data
          : [];
    const logs = Array.isArray(logsRes.data) ? logsRes.data : [];
    const rp = revosProfileRes?.data || null;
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
    const inTpmLimit = Math.max(
      0,
      isEnterpriseOrg && orgSub?.org_in_tpm_limit !== undefined && orgSub?.org_in_tpm_limit !== null
        ? Number(orgSub.org_in_tpm_limit)
        : rp?.in_tpm_limit !== undefined && rp?.in_tpm_limit !== null
          ? Number(rp.in_tpm_limit)
          : DEFAULT_GEMINI_LIMITS.inTpmLimit
    );
    const outTpmLimit = Math.max(
      0,
      isEnterpriseOrg && orgSub?.org_out_tpm_limit !== undefined && orgSub?.org_out_tpm_limit !== null
        ? Number(orgSub.org_out_tpm_limit)
        : rp?.out_tpm_limit !== undefined && rp?.out_tpm_limit !== null
          ? Number(rp.out_tpm_limit)
          : DEFAULT_GEMINI_LIMITS.outTpmLimit
    );
    const organizationType: 'Personal' | 'Enterprise' = isEnterpriseOrg
      ? 'Enterprise'
      : rp?.organization_type === 'Enterprise'
        ? 'Enterprise'
        : 'Personal';
    const rawExp = isEnterpriseOrg ? orgSub?.expires_at || rp?.expiration_date : rp?.expiration_date;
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
    let logInTpm = 0;
    let logOutTpm = 0;
    const logMinuteTotals = new Map<number, { req: number; inTok: number; outTok: number }>();

    for (const row of logs) {
      if (row.counts_toward_quota === false) continue;
      const eng = String(row.engine || '') as TrackedRevOSEngine;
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
        logInTpm += inTok;
        logOutTpm += outTok;
      }
    }

    let rpm = 0;
    let inputTpm = 0;
    let outputTpm = 0;
    let rpd = 0;
    let dailyInputTokens = 0;
    let dailyOutputTokens = 0;
    let peakRpmToday = 0;
    let peakInputTpmToday = 0;
    let peakOutputTpmToday = 0;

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
          peakInputTpmToday = Math.max(peakInputTpmToday, inTok);
          peakOutputTpmToday = Math.max(peakOutputTpmToday, outTok);
          if (Math.abs(wStartMs - minuteStartMs) < 1000) {
            rpm += reqCount;
            inputTpm += inTok;
            outputTpm += outTok;
          }
        }
      }
    } else {
      rpm = logRpm;
      inputTpm = logInTpm;
      outputTpm = logOutTpm;
      rpd = logRpd;
      dailyInputTokens = logDailyIn;
      dailyOutputTokens = logDailyOut;
      for (const m of logMinuteTotals.values()) {
        peakRpmToday = Math.max(peakRpmToday, m.req);
        peakInputTpmToday = Math.max(peakInputTpmToday, m.inTok);
        peakOutputTpmToday = Math.max(peakOutputTpmToday, m.outTok);
      }
    }

    return {
      ...base,
      rpm,
      inputTpm,
      outputTpm,
      rpd,
      rpmLimit,
      rpdLimit,
      inTpmLimit,
      outTpmLimit,
      organizationType,
      expirationDate,
      isLicenseActive,
      accountActive,
      dailyInputTokens,
      dailyOutputTokens,
      peakRpmToday,
      peakInputTpmToday,
      peakOutputTpmToday,
      byEngineToday: Array.from(engineMap.values()),
      telemetryReady: true,
      organizationId: orgId || null,
      organizationName: orgRecord?.name || null,
      orgAiCreditPool: isEnterpriseOrg && orgSub ? Number(orgSub.org_ai_credit_pool || 0) : null,
      orgAiCreditsUsed: isEnterpriseOrg && orgSub ? Number(orgSub.org_ai_credits_used || 0) : null
    };
  } catch {
    return createEmptyGeminiUsageSnapshot(userId, now, undefined, false);
  }
}


