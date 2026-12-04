export const TRACKED_REVOS_ENGINES = [
  'gtmos-api',
  'lead-qualification',
  'pipeline-assessment',
  'revenue-intelligence'
] as const;

export type TrackedRevOSEngine = (typeof TRACKED_REVOS_ENGINES)[number];

export const ENGINE_DISPLAY_LABELS: Record<TrackedRevOSEngine, string> = {
  'gtmos-api': 'GTMOS',
  'lead-qualification': 'Lead Qualification',
  'pipeline-assessment': 'Pipeline Assessment',
  'revenue-intelligence': 'Revenue Intelligence'
};

export interface GeminiResetTimeInfo {
  ptDayStart: Date;
  nextPtResetAt: Date;
  ptDayStartIso: string;
  nextPtResetIso: string;
  ptResetLabel: string;
  localResetTimeLabel: string;
  localResetFullLabel: string;
  localTimeZone: string;
  countdownLabel: string;
}

const GOOGLE_AI_STUDIO_TIMEZONE = 'America/Los_Angeles';

function extractZonedParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });

  const parts = formatter.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type)?.value;
    return Number(found || 0);
  };

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour') % 24,
    minute: read('minute'),
    second: read('second')
  };
}

function losAngelesWallClockToUtc(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
): Date {
  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  let candidateMs = targetAsUtcMs;

  for (let i = 0; i < 2; i++) {
    const p = extractZonedParts(new Date(candidateMs), GOOGLE_AI_STUDIO_TIMEZONE);
    const observedAsUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const deltaMs = targetAsUtcMs - observedAsUtcMs;
    candidateMs += deltaMs;
    if (deltaMs === 0) break;
  }

  return new Date(candidateMs);
}

export function getCurrentGoogleAiStudioDayStart(now: Date = new Date()): Date {
  const ptNow = extractZonedParts(now, GOOGLE_AI_STUDIO_TIMEZONE);
  return losAngelesWallClockToUtc(ptNow.year, ptNow.month, ptNow.day, 0, 0, 0);
}

export function getNextGoogleAiStudioResetInstant(now: Date = new Date()): Date {
  const ptNow = extractZonedParts(now, GOOGLE_AI_STUDIO_TIMEZONE);
  const nextCal = new Date(Date.UTC(ptNow.year, ptNow.month - 1, ptNow.day + 1, 0, 0, 0));
  return losAngelesWallClockToUtc(
    nextCal.getUTCFullYear(),
    nextCal.getUTCMonth() + 1,
    nextCal.getUTCDate(),
    0,
    0,
    0
  );
}

export function getPtCalendarDateString(now: Date = new Date()): string {
  const ptNow = extractZonedParts(now, GOOGLE_AI_STUDIO_TIMEZONE);
  const yyyy = String(ptNow.year).padStart(4, '0');
  const mm = String(ptNow.month).padStart(2, '0');
  const dd = String(ptNow.day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function isWithinExpirationDate(
  expirationDate?: string | null,
  now: Date = new Date()
): boolean {
  const normalized = String(expirationDate || '').trim().slice(0, 10);
  if (!normalized) return true;
  return getPtCalendarDateString(now) <= normalized;
}

export function isRevOSAccountActive(
  isLicenseActive: boolean,
  expirationDate?: string | null,
  now: Date = new Date()
): boolean {
  return Boolean(isLicenseActive) && isWithinExpirationDate(expirationDate, now);
}

export function formatCountdownDuration(target: Date, now: Date = new Date()): string {
  const diffSec = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m`;
  return '<1m';
}

export function getGoogleResetTimeInfo(
  now: Date = new Date(),
  overrideLocalTimeZone?: string
): GeminiResetTimeInfo {
  const ptDayStart = getCurrentGoogleAiStudioDayStart(now);
  const nextPtResetAt = getNextGoogleAiStudioResetInstant(now);

  const detectedTz =
    overrideLocalTimeZone ||
    (typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : undefined) ||
    'UTC';

  let localTimeLabel = '00:00';
  let localShortTz = '';
  let localDayRelation = '';

  try {
    localTimeLabel = new Intl.DateTimeFormat(undefined, {
      timeZone: detectedTz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(nextPtResetAt);

    const tzParts = new Intl.DateTimeFormat('en-US', {
      timeZone: detectedTz,
      timeZoneName: 'short'
    }).formatToParts(nextPtResetAt);
    localShortTz = tzParts.find((p) => p.type === 'timeZoneName')?.value || '';

    const nowLocalParts = extractZonedParts(now, detectedTz);
    const resetLocalParts = extractZonedParts(nextPtResetAt, detectedTz);
    const nowDayKey = Date.UTC(nowLocalParts.year, nowLocalParts.month - 1, nowLocalParts.day);
    const resetDayKey = Date.UTC(resetLocalParts.year, resetLocalParts.month - 1, resetLocalParts.day);
    const dayDiff = Math.round((resetDayKey - nowDayKey) / 86400000);
    if (dayDiff === 0) localDayRelation = 'Today';
    else if (dayDiff === 1) localDayRelation = 'Tomorrow';
  } catch {
    localTimeLabel = nextPtResetAt.toISOString().slice(11, 16);
    localShortTz = 'UTC';
  }

  let ptTzShort = 'PT';
  try {
    const ptParts = new Intl.DateTimeFormat('en-US', {
      timeZone: GOOGLE_AI_STUDIO_TIMEZONE,
      timeZoneName: 'short'
    }).formatToParts(nextPtResetAt);
    ptTzShort = ptParts.find((p) => p.type === 'timeZoneName')?.value || 'PT';
  } catch {
    ptTzShort = 'PT';
  }

  const ptResetLabel = `00:00 ${ptTzShort}`;
  const localResetTimeLabel = localShortTz ? `${localTimeLabel} ${localShortTz}` : localTimeLabel;
  const localResetFullLabel = localDayRelation
    ? `${localDayRelation} ${localResetTimeLabel}`
    : localResetTimeLabel;

  return {
    ptDayStart,
    nextPtResetAt,
    ptDayStartIso: ptDayStart.toISOString(),
    nextPtResetIso: nextPtResetAt.toISOString(),
    ptResetLabel,
    localResetTimeLabel,
    localResetFullLabel,
    localTimeZone: detectedTz,
    countdownLabel: formatCountdownDuration(nextPtResetAt, now)
  };
}

export function formatCompactTokenCount(tokens: number): string {
  const n = Math.max(0, Math.round(tokens || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}
