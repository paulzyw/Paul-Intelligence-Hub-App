import React from 'react';
import { AlertCircle, Lock, RefreshCw } from 'lucide-react';

export const EngineCardSkeleton: React.FC<{ label: string }> = ({ label }) => (
  <div
    className="p-5 sm:p-6 rounded-2xl border border-border bg-bg-surface flex flex-col justify-between min-h-[188px] animate-pulse"
    aria-label={`Loading ${label}`}
  >
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="h-3.5 w-28 rounded bg-border/60" />
        <div className="h-7 w-7 rounded-lg bg-border/50" />
      </div>
      <div className="h-8 w-24 rounded-lg bg-border/70" />
      <div className="grid grid-cols-2 gap-2 pt-1">
        <div className="h-10 rounded-xl bg-bg-primary/80 border border-border/50" />
        <div className="h-10 rounded-xl bg-bg-primary/80 border border-border/50" />
      </div>
    </div>
    <div className="h-3 w-32 rounded bg-border/50 mt-4" />
  </div>
);

export const EngineCardError: React.FC<{
  title: string;
  status: 'error' | 'permission_denied';
  message?: string;
  onRetry: () => void;
  retrying?: boolean;
}> = ({ title, status, message, onRetry, retrying }) => {
  const isPerm = status === 'permission_denied';

  return (
    <div className="p-5 sm:p-6 rounded-2xl border border-red-500/25 bg-bg-surface flex flex-col justify-between min-h-[188px]">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-text-secondary">
            {title}
          </span>
          <div className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-500">
            {isPerm ? <Lock className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
          </div>
        </div>
        <h3 className="text-sm font-bold text-text-primary">
          {isPerm ? 'Access Restricted' : 'Unable to Load Metrics'}
        </h3>
        <p className="text-xs text-text-secondary leading-relaxed">
          {message || 'Failed to sync engine metrics from Supabase.'}
        </p>
      </div>

      <div className="pt-4 mt-4 border-t border-border/60">
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-primary/60 hover:border-accent/40 hover:text-accent text-text-primary text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${retrying ? 'animate-spin' : ''}`} />
          {retrying ? 'Retrying...' : 'Retry'}
        </button>
      </div>
    </div>
  );
};

export const OngoingListSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
    {[0, 1, 2].map((idx) => (
      <div
        key={idx}
        className="p-5 rounded-2xl border border-border bg-bg-surface space-y-3 animate-pulse"
      >
        <div className="flex items-center justify-between">
          <div className="h-3.5 w-36 rounded bg-border/60" />
          <div className="h-5 w-12 rounded-md bg-border/50" />
        </div>
        <div className="space-y-2.5 pt-1">
          {[0, 1].map((row) => (
            <div
              key={row}
              className="h-16 rounded-xl bg-bg-primary/70 border border-border/50"
            />
          ))}
        </div>
      </div>
    ))}
  </div>
);
