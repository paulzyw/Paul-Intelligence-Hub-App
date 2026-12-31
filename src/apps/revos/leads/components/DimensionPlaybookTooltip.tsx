import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lightbulb, ShieldAlert, TrendingUp } from 'lucide-react';
import type { LeadDimensionPlaybookTip } from '../services/leadPlaybookConfig';

export interface ActiveDimensionTooltipState {
  tip: LeadDimensionPlaybookTip;
  left: number;
  top: number;
  width: number;
  placeBelow: boolean;
}

export function useDimensionPlaybookTooltip() {
  const hoverTimerRef = useRef<number | null>(null);
  const [tooltipState, setTooltipState] = useState<ActiveDimensionTooltipState | null>(null);

  const closeTooltip = () => {
    if (hoverTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setTooltipState(null);
  };

  const openTooltip = (tip: LeadDimensionPlaybookTip, triggerEl: HTMLElement | null) => {
    if (!triggerEl || typeof window === 'undefined') return;
    const rect = triggerEl.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const width = Math.min(vw >= 640 ? 400 : 320, vw - 24);
    const idealLeft = rect.left + rect.width / 2 - width / 2;
    const left = Math.max(12, Math.min(idealLeft, vw - width - 12));
    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;
    const placeBelow = spaceBelow >= 250 || spaceBelow >= spaceAbove;
    const top = placeBelow ? rect.bottom + 8 : rect.top - 8;

    setTooltipState({ tip, left, top, width, placeBelow });
  };

  const scheduleTooltip = (tip: LeadDimensionPlaybookTip, triggerEl: HTMLElement | null, immediate = false) => {
    if (hoverTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (immediate || typeof window === 'undefined') {
      openTooltip(tip, triggerEl);
      return;
    }
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      openTooltip(tip, triggerEl);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!tooltipState || typeof window === 'undefined') return;
    const onScrollOrResize = () => closeTooltip();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTooltip();
    };
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [tooltipState]);

  return {
    tooltipState,
    scheduleTooltip,
    closeTooltip
  };
}

interface DimensionPlaybookTooltipProps {
  state: ActiveDimensionTooltipState | null;
  idPrefix?: string;
}

export const DimensionPlaybookTooltip: React.FC<DimensionPlaybookTooltipProps> = ({
  state,
  idPrefix = 'lead-playbook-tip'
}) => {
  if (!state || typeof document === 'undefined') return null;
  const { tip, left, top, width, placeBelow } = state;

  return createPortal(
    <div
      id={`${idPrefix}-${tip.key}`}
      role="tooltip"
      style={{
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        transform: placeBelow ? 'translateY(0)' : 'translateY(-100%)'
      }}
      className="fixed z-[99999] pointer-events-none bg-bg-surface border border-border rounded-2xl shadow-2xl p-4 text-xs space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Lightbulb className="h-3.5 w-3.5 text-accent shrink-0" />
          <span className="font-bold text-text-primary truncate">
            {tip.dimensionName}
          </span>
        </div>
        <span className="px-2 py-0.5 rounded bg-accent/12 text-accent font-mono text-[11px] font-semibold shrink-0 tabular-nums">
          {tip.weightLabel}
        </span>
      </div>

      <div className="space-y-1.5">
        <p className="font-semibold text-text-primary">{tip.headline}</p>
        {tip.criticalGateNote && (
          <div className="inline-flex items-start gap-1.5 px-2 py-1 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-500 text-[11px] font-medium leading-snug">
            <ShieldAlert className="h-3 w-3 shrink-0 mt-0.5" />
            <span>{tip.criticalGateNote}</span>
          </div>
        )}
      </div>

      <div>
        <div className="text-[11px] font-semibold text-emerald-400 mb-1 flex items-center gap-1">
          <TrendingUp className="h-3 w-3" />
          <span>How to Improve {tip.shortCode} Score</span>
        </div>
        <ul className="list-disc pl-4 space-y-1 text-[11px] text-text-secondary leading-relaxed">
          {tip.howToImprove.map((bullet, idx) => (
            <li key={idx}>{bullet}</li>
          ))}
        </ul>
      </div>

      <div className="pt-2 border-t border-border/60 text-[11px] text-text-secondary leading-relaxed">
        <span className="font-semibold text-text-primary">Scoring Impact: </span>
        {tip.scoreMultiplierTip}
      </div>
    </div>,
    document.body
  );
};
