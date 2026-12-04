import React from 'react';
import { Activity, Clock } from 'lucide-react';
import {
  GeminiUsageSnapshot,
  formatCompactTokenCount
} from '../services/geminiUsageService';

interface GeminiUsageTelemetryBarProps {
  usage: GeminiUsageSnapshot;
  loading?: boolean;
}

function computeLimitBarPercent(current: number, limit: number): number {
  if (limit <= 0) return 100;
  if (current <= 0) return 0;
  return Math.min(100, Math.max(4, Math.round((current / limit) * 100)));
}

function getQuotaBarColor(percent: number, defaultColorClass: string, atLimit: boolean): string {
  if (atLimit || percent >= 100) return 'bg-red-500';
  if (percent >= 80) return 'bg-amber-500';
  return defaultColorClass;
}

function getQuotaValueColor(percent: number, atLimit: boolean): string {
  if (atLimit || percent >= 100) return 'text-red-400';
  if (percent >= 80) return 'text-amber-400';
  return 'text-text-primary';
}

export const GeminiUsageTelemetryBar: React.FC<GeminiUsageTelemetryBarProps> = ({
  usage,
  loading = false
}) => {
  const rpmPct = computeLimitBarPercent(usage.rpm, usage.rpmLimit);
  const rpdPct = computeLimitBarPercent(usage.rpd, usage.rpdLimit);
  const inTpmPct = computeLimitBarPercent(usage.inputTpm, usage.inTpmLimit);
  const outTpmPct = computeLimitBarPercent(usage.outputTpm, usage.outTpmLimit);

  const rpmBlocked = !loading && (usage.rpmLimit <= 0 || usage.rpm >= usage.rpmLimit);
  const rpdBlocked = !loading && (usage.rpdLimit <= 0 || usage.rpd >= usage.rpdLimit);
  const inTpmBlocked = !loading && (usage.inTpmLimit <= 0 || usage.inputTpm >= usage.inTpmLimit);
  const outTpmBlocked = !loading && (usage.outTpmLimit <= 0 || usage.outputTpm >= usage.outTpmLimit);

  const engineTooltip = usage.byEngineToday
    .map(
      (e) =>
        `${e.label}: ${e.requestsToday} req (${formatCompactTokenCount(e.inputTokensToday)} in / ${formatCompactTokenCount(e.outputTokensToday)} out)`
    )
    .join('\n');

  const statusLine = usage.accountActive
    ? `Status: Active (${usage.organizationType}${usage.expirationDate ? ` · Expires ${usage.expirationDate}` : ''})`
    : `Status: Restricted (${!usage.isLicenseActive ? 'RevOS License Inactive' : `Expired ${usage.expirationDate}`})`;

  const resetTooltip = `Google AI Studio RPD resets daily at ${usage.ptResetLabel} (America/Los_Angeles).\nYour local reset time (${usage.localTimeZone}): ${usage.localResetFullLabel} (in ${usage.countdownLabel}).\nDaily RPD Limit: ${usage.rpd.toLocaleString()} / ${usage.rpdLimit.toLocaleString()}`;

  return (
    <div
      aria-label="Gemini API account consumption"
      title={`Per-Account Gemini Consumption (4 RevOS Engines)\n${statusLine}\n${engineTooltip}`}
      className={`w-full lg:w-auto rounded-xl border bg-bg-surface/95 px-3 py-2 shadow-sm ${
        !loading && !usage.accountActive ? 'border-red-500/40' : 'border-border'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* Micro indicator */}
        <div className="hidden xl:flex items-center gap-1.5 pr-1 border-r border-border/70">
          <Activity
            className={`h-3.5 w-3.5 shrink-0 ${
              !loading && !usage.accountActive ? 'text-red-400' : 'text-accent'
            }`}
          />
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary">
            Gemini Usage
          </span>
        </div>

        {/* 1. Requests per minute (RPM) */}
        <div
          className="min-w-[82px] space-y-1"
          title={`Requests this minute: ${usage.rpm.toLocaleString()} / Limit: ${usage.rpmLimit.toLocaleString()} RPM`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
              RPM
            </span>
            <span
              className={`text-xs font-mono font-bold tabular-nums ${
                loading ? 'text-text-primary' : getQuotaValueColor(rpmPct, rpmBlocked)
              }`}
            >
              {loading ? '—' : `${usage.rpm}/${usage.rpmLimit.toLocaleString()}`}
            </span>
          </div>
          <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden border border-border/40">
            <div
              className={`h-full transition-all duration-300 ${getQuotaBarColor(
                rpmPct,
                'bg-accent',
                rpmBlocked
              )}`}
              style={{ width: `${loading ? 0 : rpmPct}%` }}
            />
          </div>
        </div>

        <div className="hidden sm:block h-6 w-px bg-border/70" aria-hidden="true" />

        {/* 2. Requests per day (RPD) + Google PT reset & Local transformed reset time beside it */}
        <div className="flex items-center gap-2.5" title={resetTooltip}>
          <div className="min-w-[92px] space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                RPD
              </span>
              <span
                className={`text-xs font-mono font-bold tabular-nums ${
                  loading ? 'text-text-primary' : getQuotaValueColor(rpdPct, rpdBlocked)
                }`}
              >
                {loading ? '—' : `${usage.rpd.toLocaleString()}/${usage.rpdLimit.toLocaleString()}`}
              </span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden border border-border/40">
              <div
                className={`h-full transition-all duration-300 ${getQuotaBarColor(
                  rpdPct,
                  'bg-amber-500',
                  rpdBlocked
                )}`}
                style={{ width: `${loading ? 0 : rpdPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col leading-tight border-l border-border/60 pl-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-text-primary whitespace-nowrap">
              <Clock className="h-2.5 w-2.5 text-accent shrink-0" />
              <span>Reset {usage.localResetTimeLabel}</span>
            </span>
            <span className="text-[9px] font-mono text-text-secondary whitespace-nowrap">
              {usage.ptResetLabel} · in {usage.countdownLabel}
            </span>
          </div>
        </div>

        <div className="hidden sm:block h-6 w-px bg-border/70" aria-hidden="true" />

        {/* 3. Input tokens per minute (Input TPM) */}
        <div
          className="min-w-[108px] space-y-1"
          title={`Input tokens this minute: ${usage.inputTpm.toLocaleString()} / Limit: ${usage.inTpmLimit.toLocaleString()} IN-TPM | Today total: ${usage.dailyInputTokens.toLocaleString()}`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
              In/m
            </span>
            <span
              className={`text-xs font-mono font-bold tabular-nums ${
                loading ? 'text-text-primary' : getQuotaValueColor(inTpmPct, inTpmBlocked)
              }`}
            >
              {loading
                ? '—'
                : `${formatCompactTokenCount(usage.inputTpm)}/${formatCompactTokenCount(usage.inTpmLimit)}`}
            </span>
          </div>
          <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden border border-border/40">
            <div
              className={`h-full transition-all duration-300 ${getQuotaBarColor(
                inTpmPct,
                'bg-sky-500',
                inTpmBlocked
              )}`}
              style={{ width: `${loading ? 0 : inTpmPct}%` }}
            />
          </div>
        </div>

        <div className="hidden sm:block h-6 w-px bg-border/70" aria-hidden="true" />

        {/* 4. Output tokens per minute (Output TPM) */}
        <div
          className="min-w-[108px] space-y-1"
          title={`Output tokens this minute: ${usage.outputTpm.toLocaleString()} / Limit: ${usage.outTpmLimit.toLocaleString()} OUT-TPM | Today total: ${usage.dailyOutputTokens.toLocaleString()}`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
              Out/m
            </span>
            <span
              className={`text-xs font-mono font-bold tabular-nums ${
                loading ? 'text-text-primary' : getQuotaValueColor(outTpmPct, outTpmBlocked)
              }`}
            >
              {loading
                ? '—'
                : `${formatCompactTokenCount(usage.outputTpm)}/${formatCompactTokenCount(usage.outTpmLimit)}`}
            </span>
          </div>
          <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden border border-border/40">
            <div
              className={`h-full transition-all duration-300 ${getQuotaBarColor(
                outTpmPct,
                'bg-emerald-500',
                outTpmBlocked
              )}`}
              style={{ width: `${loading ? 0 : outTpmPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
