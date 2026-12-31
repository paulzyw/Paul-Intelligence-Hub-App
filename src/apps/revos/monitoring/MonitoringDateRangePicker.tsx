import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import type { MonitoringDateRange } from '../services/entitlementMonitoringService';

export const getPtDateOffsetStr = (daysOffset = 0): string => {
  const dt = new Date(Date.now() + daysOffset * 86_400_000);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const parseYearMonth = (isoDate: string): { year: number; month: number } => {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(isoDate);
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]) - 1 };
  }
  const now = new Date();
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export type SharedDateRangePreset = MonitoringDateRange | 'today' | '1d';

interface MonitoringDateRangePickerProps<T extends string = MonitoringDateRange> {
  dateRange: T;
  startDate: string;
  endDate: string;
  onSelectPreset: (nextRange: T) => void;
  onApplyCustomRange: (startDate: string, endDate: string) => void;
  allowTodayPreset?: boolean;
  align?: 'left' | 'right';
}

export function MonitoringDateRangePicker<T extends string = MonitoringDateRange>({
  dateRange,
  startDate,
  endDate,
  onSelectPreset,
  onApplyCustomRange,
  allowTodayPreset = false,
  align = 'right'
}: MonitoringDateRangePickerProps<T>) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() =>
    parseYearMonth(endDate || startDate)
  );
  const [popoverPos, setPopoverPos] = useState<{
    left: number;
    top: number;
    width: number;
    placeAbove: boolean;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const todayPt = getPtDateOffsetStr(0);

  const updatePopoverPosition = useCallback(() => {
    if (!containerRef.current || typeof window === 'undefined') return;
    const rect = containerRef.current.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const width = Math.min(vw >= 640 ? 336 : 316, vw - 16);
    const idealLeft = align === 'left' ? rect.left : rect.right - width;
    const left = Math.max(8, Math.min(idealLeft, vw - width - 8));
    const estimatedHeight = 420;
    const spaceBelow = vh - rect.bottom;
    const placeAbove = spaceBelow < estimatedHeight && rect.top > spaceBelow;
    const top = placeAbove ? Math.max(8, rect.top - 8) : Math.min(vh - 8, rect.bottom + 8);
    setPopoverPos({ left, top, width, placeAbove });
  }, [align]);

  const openPopover = () => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    setHoverDate(null);
    setViewMonth(parseYearMonth(endDate || startDate));
    updatePopoverPosition();
    setPopoverOpen(true);
  };

  useEffect(() => {
    if (!popoverOpen) return;
    updatePopoverPosition();
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setPopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopoverOpen(false);
      }
    };
    const handleScrollOrResize = (e: Event) => {
      if (
        e.type === 'scroll' &&
        popoverRef.current &&
        e.target instanceof Node &&
        popoverRef.current.contains(e.target)
      ) {
        return;
      }
      updatePopoverPosition();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [popoverOpen, updatePopoverPosition]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewMonth.year, viewMonth.month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewMonth.year, viewMonth.month + 1, 0)).getUTCDate();
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ iso: null, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: `${viewMonth.year}-${pad2(viewMonth.month + 1)}-${pad2(d)}`,
        day: d
      });
    }
    return cells;
  }, [viewMonth.year, viewMonth.month]);

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
  };

  const handleSelectDay = (iso: string) => {
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(iso);
      setDraftEnd('');
      return;
    }
    if (iso < draftStart) {
      setDraftEnd(draftStart);
      setDraftStart(iso);
    } else {
      setDraftEnd(iso);
    }
  };

  const effectiveEnd = draftEnd || (draftStart && hoverDate ? hoverDate : '');
  const rangeMin =
    draftStart && effectiveEnd ? (draftStart <= effectiveEnd ? draftStart : effectiveEnd) : draftStart;
  const rangeMax =
    draftStart && effectiveEnd ? (draftStart <= effectiveEnd ? effectiveEnd : draftStart) : draftStart;

  const canApply = Boolean(draftStart);

  const handleApply = () => {
    if (!draftStart) return;
    let finalStart = draftStart;
    let finalEnd = draftEnd || draftStart;
    if (finalStart > finalEnd) {
      [finalStart, finalEnd] = [finalEnd, finalStart];
    }
    onApplyCustomRange(finalStart, finalEnd);
    setPopoverOpen(false);
  };

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2">
      <select
        value={dateRange}
        onChange={(e) => {
          const val = e.target.value as T;
          onSelectPreset(val);
          if (val === 'custom') {
            openPopover();
          } else {
            setPopoverOpen(false);
          }
        }}
        aria-label="Observation Date Range"
        className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
      >
        {allowTodayPreset && <option value="today">Today (PT)</option>}
        <option value="7d">Last 7 Days (PT)</option>
        <option value="30d">Last 30 Days (PT)</option>
        <option value="90d">Last 90 Days (PT)</option>
        <option value="current_month">Current PT Month</option>
        <option value="all">All Time</option>
        <option value="custom">Custom Range (PT)</option>
      </select>

      <button
        type="button"
        onClick={() => (popoverOpen ? setPopoverOpen(false) : openPopover())}
        aria-label="Pick custom start and end date from calendar"
        aria-expanded={popoverOpen}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
          dateRange === 'custom'
            ? 'border-accent/60 bg-accent/10 text-accent'
            : 'border-border bg-bg-primary text-text-secondary hover:text-text-primary hover:border-accent/50'
        }`}
      >
        <Calendar size={13} className="shrink-0" />
        <span className="font-mono tabular-nums">
          {dateRange === 'custom' ? `${startDate} → ${endDate}` : 'Custom Calendar'}
        </span>
      </button>

      {popoverOpen &&
        popoverPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Custom PT Date Range Calendar"
            style={{
              left: `${popoverPos.left}px`,
              top: `${popoverPos.top}px`,
              width: `${popoverPos.width}px`,
              transform: popoverPos.placeAbove ? 'translateY(-100%)' : 'translateY(0)'
            }}
            className="fixed z-[99999] rounded-xl border border-border bg-bg-surface shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-text-primary">Custom Date Range (PT)</span>
              <span className="text-[11px] font-mono text-text-secondary">
                {draftStart && !draftEnd ? 'Select end date' : 'Pick start & end'}
              </span>
            </div>

            {/* Month Navigation */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-primary px-2 py-1.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="p-1 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-surface cursor-pointer transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-xs font-semibold text-text-primary">
                {MONTH_NAMES[viewMonth.month]} {viewMonth.year}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="p-1 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-surface cursor-pointer transition-colors"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            {/* Interactive Calendar Grid */}
            <div>
              <div className="grid grid-cols-7 gap-1 mb-1">
                {WEEKDAYS.map((wd) => (
                  <div
                    key={wd}
                    className="h-6 flex items-center justify-center text-[10px] font-semibold uppercase text-text-secondary"
                  >
                    {wd}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell, idx) => {
                  if (!cell.iso || cell.day === null) {
                    return <div key={`blank-${idx}`} className="h-8" />;
                  }
                  const iso = cell.iso;
                  const isStart = Boolean(draftStart && iso === rangeMin);
                  const isEnd = Boolean(rangeMax && iso === rangeMax);
                  const isEndpoint = isStart || isEnd;
                  const isInRange = Boolean(rangeMin && rangeMax && iso > rangeMin && iso < rangeMax);
                  const isToday = iso === todayPt;

                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => handleSelectDay(iso)}
                      onMouseEnter={() => setHoverDate(iso)}
                      onMouseLeave={() => setHoverDate(null)}
                      className={`h-8 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                        isEndpoint
                          ? 'bg-accent text-slate-950 font-bold'
                          : isInRange
                            ? 'bg-accent/20 text-text-primary'
                            : 'text-text-secondary hover:bg-bg-primary hover:text-text-primary'
                      } ${isToday && !isEndpoint ? 'ring-1 ring-accent/50' : ''}`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Synchronized Start / End Inputs */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60">
              <label className="space-y-1 text-[11px] text-text-secondary">
                <span className="block font-medium">Start Date</span>
                <input
                  type="date"
                  value={draftStart}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftStart(val);
                    if (val) setViewMonth(parseYearMonth(val));
                  }}
                  className="w-full rounded-lg border border-border bg-bg-primary px-2 py-1 text-xs font-mono text-text-primary focus:outline-none focus:border-accent dark:[color-scheme:dark]"
                />
              </label>
              <label className="space-y-1 text-[11px] text-text-secondary">
                <span className="block font-medium">End Date</span>
                <input
                  type="date"
                  value={draftEnd || draftStart}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftEnd(val);
                    if (val) setViewMonth(parseYearMonth(val));
                  }}
                  className="w-full rounded-lg border border-border bg-bg-primary px-2 py-1 text-xs font-mono text-text-primary focus:outline-none focus:border-accent dark:[color-scheme:dark]"
                />
              </label>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canApply}
                onClick={handleApply}
                className="px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Apply Range
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
