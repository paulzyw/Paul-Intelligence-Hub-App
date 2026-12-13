import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Clock, ShieldOff, Sparkles, X } from 'lucide-react';
import {
  GeminiQuotaNoticeEvent,
  dismissGeminiQuotaNotice,
  formatQuotaNoticeDetails,
  getActiveGeminiQuotaNotice,
  subscribeGeminiQuotaNotice
} from '../services/geminiQuotaNotice';
import { subscribeRevOSUserChange } from '../utils/userIsolation';
import { useRevOS } from '../context/RevOSContext';

function resolveNextAiTierLabel(role?: string | null): string | null {
  const norm = String(role || '').toLowerCase();
  if (norm === 'free_user') return 'Professional (500 AI Credits/mo · 50 RPD)';
  if (norm === 'paid_user') return 'Elite (1,000 AI Credits/mo · 6 RPM)';
  if (norm === 'super_paid_user') return 'Enterprise (1,500 AI Credits/mo)';
  if (norm === 'enterprise_user') return 'Custom Enterprise Quota';
  return null;
}

export const GeminiQuotaNoticeToast: React.FC = () => {
  const { profile } = useRevOS();
  const [notice, setNotice] = useState<GeminiQuotaNoticeEvent | null>(() =>
    getActiveGeminiQuotaNotice()
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNotice(getActiveGeminiQuotaNotice());
    const unsubNotice = subscribeGeminiQuotaNotice((next) => {
      setNotice(next);
      setNowMs(Date.now());
    });
    const unsubUser = subscribeRevOSUserChange(() => {
      dismissGeminiQuotaNotice();
    });
    return () => {
      unsubNotice();
      unsubUser();
    };
  }, []);

  useEffect(() => {
    if (!notice || notice.code !== 'QUOTA_EXCEEDED') return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [notice]);

  if (!notice) return null;

  const details = formatQuotaNoticeDetails(notice, new Date(nowMs));
  const isLicense = details.isLicenseBlock;
  const isReady = details.isMinuteResetReady;

  const borderClass = isLicense
    ? 'border-red-500/45 bg-bg-surface/95 shadow-red-950/30'
    : isReady
    ? 'border-emerald-500/45 bg-bg-surface/95 shadow-emerald-950/20'
    : 'border-amber-500/45 bg-bg-surface/95 shadow-amber-950/25';

  const badgeClass = isLicense
    ? 'bg-red-500/15 text-red-400 border-red-500/30'
    : isReady
    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
    : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed top-4 right-4 z-[9999] max-w-md w-[calc(100vw-2rem)] animate-in fade-in slide-in-from-top-3 duration-200"
    >
      <div className={`rounded-2xl border p-4 shadow-2xl backdrop-blur-md ${borderClass}`}>
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${badgeClass}`}>
            {isLicense ? (
              <ShieldOff className="h-4.5 w-4.5" />
            ) : (
              <AlertTriangle className="h-4.5 w-4.5" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-bold text-text-primary leading-tight">
                  {details.title}
                </h4>
                <span className="rounded-md border border-border bg-bg-primary/70 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                  {notice.engineLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => dismissGeminiQuotaNotice()}
                aria-label="Dismiss Gemini quota notice"
                className="rounded-lg p-1 text-text-secondary hover:bg-bg-primary hover:text-text-primary transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs font-medium text-text-primary/90 leading-relaxed">
              {details.limitSummary}
            </p>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-bg-primary/60 px-2.5 py-1.5 text-[11px] font-mono text-text-secondary">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Clock className={`h-3.5 w-3.5 shrink-0 ${isLicense ? 'text-red-400' : isReady ? 'text-emerald-400' : 'text-accent'}`} />
                <span className="leading-snug">{details.resetSummary}</span>
              </span>
              {details.countdownText && (
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    isReady
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-accent/15 text-accent'
                  }`}
                >
                  {details.countdownText}
                </span>
              )}
            </div>

            {!isLicense &&
              (notice.limitType === 'ai_credit_pool' || notice.limitType === 'rpd') &&
              (() => {
                const nextTier = resolveNextAiTierLabel(profile?.role);
                if (!nextTier) return null;
                return (
                  <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-text-secondary truncate">
                      <Sparkles className="h-3 w-3 text-accent shrink-0" />
                      <span className="truncate">Upgrade to {nextTier}</span>
                    </span>
                    <Link
                      to="/product/revos/settings"
                      onClick={() => dismissGeminiQuotaNotice()}
                      className="inline-flex items-center gap-1 text-accent font-bold hover:underline shrink-0"
                    >
                      <span>Upgrade</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                );
              })()}
          </div>
        </div>
      </div>
    </div>
  );
};
