import {
  ENGINE_DISPLAY_LABELS,
  TRACKED_REVOS_ENGINES,
  TrackedRevOSEngine,
  formatAiCreditCount,
  getGoogleResetTimeInfo,
  getMonthlyAiCreditResetInfo
} from '../dashboard/services/geminiResetTimeUtils';

export type GeminiBlockCode = 'QUOTA_EXCEEDED' | 'LICENSE_INACTIVE' | 'LICENSE_EXPIRED';
export type GeminiLimitType =
  | 'rpm'
  | 'rpd'
  | 'ai_credit_pool'
  | 'license'
  | 'expiration_date';

export interface GeminiQuotaNoticeEvent {
  id: string;
  engine: TrackedRevOSEngine;
  engineLabel: string;
  code: GeminiBlockCode;
  limitType: GeminiLimitType | null;
  used: number | null;
  limit: number | null;
  resetAtIso: string | null;
  retryAfterSeconds: number | null;
  expirationDate: string | null;
  message: string;
  receivedAtIso: string;
}

export interface FormattedQuotaNotice {
  title: string;
  limitSummary: string;
  resetSummary: string;
  countdownText: string | null;
  isMinuteResetReady: boolean;
  isLicenseBlock: boolean;
}

const TRACKED_ENGINE_SET = new Set<string>(TRACKED_REVOS_ENGINES);
const BLOCK_CODE_SET = new Set<string>([
  'QUOTA_EXCEEDED',
  'LICENSE_INACTIVE',
  'LICENSE_EXPIRED'
]);

type NoticeListener = (notice: GeminiQuotaNoticeEvent | null) => void;

const listeners = new Set<NoticeListener>();
let activeNotice: GeminiQuotaNoticeEvent | null = null;

export function getActiveGeminiQuotaNotice(): GeminiQuotaNoticeEvent | null {
  return activeNotice;
}

export function publishGeminiQuotaNotice(notice: GeminiQuotaNoticeEvent): void {
  activeNotice = notice;
  listeners.forEach((listener) => {
    try {
      listener(activeNotice);
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

export function dismissGeminiQuotaNotice(): void {
  if (!activeNotice) return;
  activeNotice = null;
  listeners.forEach((listener) => {
    try {
      listener(null);
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

export function subscribeGeminiQuotaNotice(listener: NoticeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function normalizeLimitType(raw: unknown): GeminiLimitType | null {
  const val = String(raw || '').trim().toLowerCase();
  if (
    val === 'rpm' ||
    val === 'rpd' ||
    val === 'ai_credit_pool' ||
    val === 'license' ||
    val === 'expiration_date'
  ) {
    return val;
  }
  return null;
}

async function extractJsonPayloadFromError(error: any): Promise<Record<string, any> | null> {
  if (!error || typeof error !== 'object') return null;

  const ctx = (error as any).context;
  if (ctx) {
    try {
      if (typeof ctx.clone === 'function') {
        const cloned = ctx.clone();
        if (cloned && typeof cloned.json === 'function') {
          const parsed = await cloned.json();
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } else if (typeof ctx.json === 'function') {
        const parsed = await ctx.json();
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // Response may have non-JSON body or already consumed context
    }
  }

  if ((error as any).quotaPayload && typeof (error as any).quotaPayload === 'object') {
    return (error as any).quotaPayload;
  }

  return null;
}

export async function parseEdgeQuotaBlockPayload(
  functionName: string,
  error: any,
  data?: any,
  now: Date = new Date()
): Promise<GeminiQuotaNoticeEvent | null> {
  const cleanEngine = String(functionName || '').trim();
  if (!TRACKED_ENGINE_SET.has(cleanEngine)) {
    return null;
  }

  let payload: Record<string, any> | null = null;
  if (error) {
    payload = await extractJsonPayloadFromError(error);
  }
  if (!payload && data && typeof data === 'object' && BLOCK_CODE_SET.has(String((data as any).code || ''))) {
    payload = data as Record<string, any>;
  }
  if (!payload) return null;

  const code = String(payload.code || '').trim();
  if (!BLOCK_CODE_SET.has(code)) return null;

  const engine = cleanEngine as TrackedRevOSEngine;
  const limitType = normalizeLimitType(payload.limit_type);
  const used =
    payload.used !== undefined && payload.used !== null && Number.isFinite(Number(payload.used))
      ? Number(payload.used)
      : null;
  const limit =
    payload.limit !== undefined && payload.limit !== null && Number.isFinite(Number(payload.limit))
      ? Number(payload.limit)
      : null;
  const retryAfterSeconds =
    payload.retry_after_seconds !== undefined &&
    payload.retry_after_seconds !== null &&
    Number.isFinite(Number(payload.retry_after_seconds))
      ? Math.max(0, Number(payload.retry_after_seconds))
      : null;

  let resetAtIso =
    typeof payload.reset_at === 'string' && payload.reset_at.trim()
      ? payload.reset_at.trim()
      : null;

  if (!resetAtIso && code === 'QUOTA_EXCEEDED') {
    if (limitType === 'rpd') {
      resetAtIso = getGoogleResetTimeInfo(now).nextPtResetIso;
    } else if (limitType === 'ai_credit_pool') {
      resetAtIso = getMonthlyAiCreditResetInfo(now).nextMonthResetIso;
    } else if (retryAfterSeconds !== null) {
      resetAtIso = new Date(now.getTime() + retryAfterSeconds * 1000).toISOString();
    } else {
      const nextMin = new Date(now);
      nextMin.setUTCSeconds(0, 0);
      resetAtIso = new Date(nextMin.getTime() + 60000).toISOString();
    }
  }

  const expirationDate =
    typeof payload.expiration_date === 'string' && payload.expiration_date.trim()
      ? payload.expiration_date.trim().slice(0, 10)
      : null;

  return {
    id: `${engine}-${code}-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    engine,
    engineLabel: ENGINE_DISPLAY_LABELS[engine],
    code: code as GeminiBlockCode,
    limitType,
    used,
    limit,
    resetAtIso,
    retryAfterSeconds,
    expirationDate,
    message:
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : typeof payload.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : 'Gemini reasoning is temporarily unavailable due to account limits.',
    receivedAtIso: now.toISOString()
  };
}

function formatLocalClockTime(target: Date, overrideTimeZone?: string): string {
  const detectedTz =
    overrideTimeZone ||
    (typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : undefined) ||
    'UTC';

  try {
    const timeStr = new Intl.DateTimeFormat(undefined, {
      timeZone: detectedTz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).format(target);

    const tzParts = new Intl.DateTimeFormat('en-US', {
      timeZone: detectedTz,
      timeZoneName: 'short'
    }).formatToParts(target);
    const shortTz = tzParts.find((p) => p.type === 'timeZoneName')?.value || '';
    return shortTz ? `${timeStr} ${shortTz}` : timeStr;
  } catch {
    return `${target.toISOString().slice(11, 19)} UTC`;
  }
}

export function formatQuotaNoticeDetails(
  event: GeminiQuotaNoticeEvent,
  now: Date = new Date(),
  overrideLocalTimeZone?: string
): FormattedQuotaNotice {
  if (event.code === 'LICENSE_INACTIVE') {
    return {
      title: 'RevOS License Inactive',
      limitSummary: 'RevOS License Active is unchecked for this account.',
      resetSummary:
        'Gemini reasoning is disabled until an administrator re-enables your license in RevOS Console.',
      countdownText: null,
      isMinuteResetReady: false,
      isLicenseBlock: true
    };
  }

  if (event.code === 'LICENSE_EXPIRED') {
    return {
      title: 'RevOS License Expired',
      limitSummary: event.expirationDate
        ? `Account license expired on ${event.expirationDate}.`
        : 'Your account license expiration date has passed.',
      resetSummary:
        'Gemini reasoning is disabled until your Expiration Date is renewed in RevOS Console.',
      countdownText: null,
      isMinuteResetReady: false,
      isLicenseBlock: true
    };
  }

  const used = event.used ?? 0;
  const limit = event.limit ?? 0;

  if (event.limitType === 'rpd') {
    const anchorDate = new Date(event.receivedAtIso);
    const baseNow = Number.isFinite(anchorDate.getTime()) ? anchorDate : now;
    const resetInfo = getGoogleResetTimeInfo(baseNow, overrideLocalTimeZone);
    const resetTarget = event.resetAtIso ? new Date(event.resetAtIso) : resetInfo.nextPtResetAt;
    const diffMs = resetTarget.getTime() - now.getTime();
    const isReady = diffMs <= 0;
    const liveCountdown = isReady
      ? 'Ready to retry'
      : (() => {
          const totalSec = Math.ceil(diffMs / 1000);
          const hrs = Math.floor(totalSec / 3600);
          const mins = Math.floor((totalSec % 3600) / 60);
          const secs = totalSec % 60;
          if (hrs > 0) return `${hrs}h ${mins}m`;
          if (mins > 0) return `${mins}m ${secs}s`;
          return `${secs}s`;
        })();

    return {
      title: 'Daily RPD Limit Reached',
      limitSummary: `Daily requests: ${used.toLocaleString()} / ${limit.toLocaleString()} RPD`,
      resetSummary: isReady
        ? `Daily quota reset window (${resetInfo.ptResetLabel} / ${resetInfo.localResetFullLabel}) reached.`
        : `Resets at ${resetInfo.localResetFullLabel} (${resetInfo.ptResetLabel})`,
      countdownText: liveCountdown,
      isMinuteResetReady: isReady,
      isLicenseBlock: false
    };
  }

  if (event.limitType === 'ai_credit_pool') {
    const monthlyResetInfo = getMonthlyAiCreditResetInfo(now, overrideLocalTimeZone);
    return {
      title: 'Monthly AI Credit Limit Reached',
      limitSummary: `Monthly AI credits: ${formatAiCreditCount(used)} / ${formatAiCreditCount(limit)} AI Credit/mo`,
      resetSummary: `Resets at ${monthlyResetInfo.ptMonthResetLabel} (${monthlyResetInfo.localMonthResetLabel})`,
      countdownText: monthlyResetInfo.daysLabel,
      isMinuteResetReady: false,
      isLicenseBlock: false
    };
  }

  let limitLabel = 'Per-Minute Limit Reached';
  let limitSummary = `${used.toLocaleString()} / ${limit.toLocaleString()}`;
  if (event.limitType === 'rpm') {
    limitLabel = 'RPM Limit Reached';
    limitSummary = `Requests this minute: ${used.toLocaleString()} / ${limit.toLocaleString()} RPM`;
  }

  const resetDate = event.resetAtIso
    ? new Date(event.resetAtIso)
    : new Date(Math.floor(now.getTime() / 60000) * 60000 + 60000);
  const diffMs = resetDate.getTime() - now.getTime();
  const isMinuteResetReady = diffMs <= 0;
  const remainingSec = Math.max(0, Math.ceil(diffMs / 1000));
  const localClock = formatLocalClockTime(resetDate, overrideLocalTimeZone);

  return {
    title: limitLabel,
    limitSummary,
    resetSummary: isMinuteResetReady
      ? `Next minute window (${localClock}) reached — ready to retry.`
      : `Resets at next minute (${localClock})`,
    countdownText: isMinuteResetReady ? 'Ready' : `${remainingSec}s`,
    isMinuteResetReady,
    isLicenseBlock: false
  };
}

const INTERCEPTED_MARKER = Symbol('revosGeminiQuotaIntercepted');

/**
 * Installs a lightweight non-destructive wrapper around `supabase.functions.invoke`
 * that inspects error responses from the 4 RevOS Edge Functions using `.clone()`
 * (so caller error handlers are unaffected) and broadcasts global quota/license notices.
 */
export function installGeminiQuotaInterceptor(functionsClient: any): void {
  if (!functionsClient || typeof functionsClient.invoke !== 'function') return;
  if (functionsClient[INTERCEPTED_MARKER]) return;

  const originalInvoke = functionsClient.invoke.bind(functionsClient);
  functionsClient[INTERCEPTED_MARKER] = true;

  functionsClient.invoke = async (functionName: string, options?: any) => {
    const result = await originalInvoke(functionName, options);
    try {
      if (result && (result.error || result.data)) {
        const notice = await parseEdgeQuotaBlockPayload(functionName, result.error, result.data);
        if (notice) {
          publishGeminiQuotaNotice(notice);
        }
      }
    } catch {
      // Never interfere with the underlying invoke response
    }
    return result;
  };
}
