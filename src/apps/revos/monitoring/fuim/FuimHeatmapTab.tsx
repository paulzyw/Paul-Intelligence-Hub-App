import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Calendar, Check, ChevronDown, Clock, Flame, RefreshCw, Users } from 'lucide-react';
import type { FuimHeatmapMatrixData } from '../../services/fuimMonitoringService';
import { formatCompactNumber } from '../MonitoringFormatters';

export type HeatmapMetricMode = 'events_count' | 'unique_users';

export interface FuimPeakWindowsSummary {
  peakHour: { pt_hour: number; events_count: number; unique_users: number; label: string } | null;
  peakDow: { pt_dow: number; events_count: number; unique_users: number; label: string } | null;
  hottestCell: {
    feature_id: string;
    feature_name: string;
    pt_date: string;
    events_count: number;
    unique_users: number;
  } | null;
  maxCellMetric: number;
}

const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

export const HEATMAP_INTENSITY_LEVEL_PCTS = [0, 24, 46, 68, 92] as const;

export interface FuimContributionFeatureBreakdown {
  feature_id: string;
  feature_name: string;
  events_count: number;
  unique_users: number;
}

export interface FuimContributionDay {
  pt_date: string;
  dow: number;
  month: number;
  dayOfMonth: number;
  inWindow: boolean;
  events_count: number;
  unique_users: number;
  active_features_count: number;
  value: number;
  level: 0 | 1 | 2 | 3 | 4;
  top_features: FuimContributionFeatureBreakdown[];
}

export interface FuimContributionWeek {
  weekIndex: number;
  monthLabel: string | null;
  days: FuimContributionDay[];
}

export interface FuimContributionCalendarGrid {
  weeks: FuimContributionWeek[];
  totalEvents: number;
  totalUniqueUsersSum: number;
  activeDaysCount: number;
  windowDaysCount: number;
  maxDayMetric: number;
  rangeStartPt: string | null;
  rangeEndPt: string | null;
}

const parseIsoDateUtcMs = (isoDate: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const ms = Date.UTC(year, month, day);
  return Number.isFinite(ms) ? ms : null;
};

const formatUtcMsToIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const computeHeatLevel = (value: number, max: number): 0 | 1 | 2 | 3 | 4 => {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(max) || max <= 0) return 0;
  const ratio = value / max;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
};

export const formatPtHourLabel = (hour: number): string => {
  const h = Math.max(0, Math.min(23, Math.floor(Number(hour) || 0)));
  return `${String(h).padStart(2, '0')}:00 PT`;
};

export const computeHeatCellIntensityPct = (value: number, max: number): number => {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(max) || max <= 0) return 0;
  const ratio = Math.sqrt(value / max);
  return Math.min(92, Math.max(14, Math.round(ratio * 88)));
};

export const buildContributionCalendarGrid = (
  data: FuimHeatmapMatrixData | null,
  options: {
    metric?: HeatmapMetricMode;
    featureId?: string;
    minWeeks?: number;
  } = {}
): FuimContributionCalendarGrid => {
  const metric: HeatmapMetricMode = options.metric || 'events_count';
  const cleanFeatureId = String(options.featureId || '').trim();
  const minWeeks = Math.max(1, Math.floor(options.minWeeks ?? 53));

  if (!data || !Array.isArray(data.dates) || data.dates.length === 0) {
    return {
      weeks: [],
      totalEvents: 0,
      totalUniqueUsersSum: 0,
      activeDaysCount: 0,
      windowDaysCount: 0,
      maxDayMetric: 0,
      rangeStartPt: null,
      rangeEndPt: null
    };
  }

  const sortedDates = [...data.dates].filter((d) => parseIsoDateUtcMs(d) !== null).sort();
  if (sortedDates.length === 0) {
    return {
      weeks: [],
      totalEvents: 0,
      totalUniqueUsersSum: 0,
      activeDaysCount: 0,
      windowDaysCount: 0,
      maxDayMetric: 0,
      rangeStartPt: null,
      rangeEndPt: null
    };
  }

  const inWindowSet = new Set(sortedDates);
  const featureNameMap = new Map((data.features || []).map((f) => [f.feature_id, f.feature_name]));
  const allowedFeatureIds = cleanFeatureId
    ? new Set([cleanFeatureId])
    : new Set((data.features || []).map((f) => f.feature_id));

  const dayAgg = new Map<
    string,
    {
      events_count: number;
      unique_users: number;
      features: Map<string, FuimContributionFeatureBreakdown>;
    }
  >();

  for (const cell of data.cells || []) {
    if (!inWindowSet.has(cell.pt_date)) continue;
    if (allowedFeatureIds.size > 0 && !allowedFeatureIds.has(cell.feature_id)) continue;
    if (cleanFeatureId && cell.feature_id !== cleanFeatureId) continue;

    const events = Math.max(0, Number(cell.events_count || 0));
    const users = Math.max(0, Number(cell.unique_users || 0));

    let entry = dayAgg.get(cell.pt_date);
    if (!entry) {
      entry = { events_count: 0, unique_users: 0, features: new Map() };
      dayAgg.set(cell.pt_date, entry);
    }

    entry.events_count += events;
    entry.unique_users += users;

    if (events > 0 || users > 0) {
      const existing = entry.features.get(cell.feature_id);
      if (existing) {
        existing.events_count += events;
        existing.unique_users += users;
      } else {
        entry.features.set(cell.feature_id, {
          feature_id: cell.feature_id,
          feature_name: featureNameMap.get(cell.feature_id) || cell.feature_id,
          events_count: events,
          unique_users: users
        });
      }
    }
  }

  let totalEvents = 0;
  let totalUniqueUsersSum = 0;
  let activeDaysCount = 0;
  let maxDayMetric = 0;

  for (const ptDate of sortedDates) {
    const entry = dayAgg.get(ptDate);
    if (!entry) continue;
    totalEvents += entry.events_count;
    totalUniqueUsersSum += entry.unique_users;
    const metricVal = metric === 'unique_users' ? entry.unique_users : entry.events_count;
    if (metricVal > 0) activeDaysCount += 1;
    if (metricVal > maxDayMetric) maxDayMetric = metricVal;
  }

  const firstMs = parseIsoDateUtcMs(sortedDates[0])!;
  const lastMs = parseIsoDateUtcMs(sortedDates[sortedDates.length - 1])!;
  const lastDow = new Date(lastMs).getUTCDay();
  const gridEndMs = lastMs + (6 - lastDow) * DAY_MS;

  const firstDow = new Date(firstMs).getUTCDay();
  const fetchedGridStartMs = firstMs - firstDow * DAY_MS;
  const trailingStartMs = gridEndMs - (minWeeks * 7 - 1) * DAY_MS;
  const gridStartMs = Math.min(fetchedGridStartMs, trailingStartMs);

  const totalDays = Math.round((gridEndMs - gridStartMs) / DAY_MS) + 1;
  const weekCount = Math.ceil(totalDays / 7);

  const weeks: FuimContributionWeek[] = [];

  for (let w = 0; w < weekCount; w++) {
    const days: FuimContributionDay[] = [];
    for (let d = 0; d < 7; d++) {
      const ms = gridStartMs + (w * 7 + d) * DAY_MS;
      const dt = new Date(ms);
      const ptDate = formatUtcMsToIso(ms);
      const inWindow = inWindowSet.has(ptDate);
      const entry = inWindow ? dayAgg.get(ptDate) : undefined;
      const eventsCount = entry?.events_count ?? 0;
      const uniqueUsers = entry?.unique_users ?? 0;
      const value = inWindow ? (metric === 'unique_users' ? uniqueUsers : eventsCount) : 0;
      const topFeatures = entry
        ? Array.from(entry.features.values())
            .sort((a, b) =>
              metric === 'unique_users'
                ? b.unique_users - a.unique_users || b.events_count - a.events_count
                : b.events_count - a.events_count || b.unique_users - a.unique_users
            )
            .slice(0, 4)
        : [];

      days.push({
        pt_date: ptDate,
        dow: d,
        month: dt.getUTCMonth(),
        dayOfMonth: dt.getUTCDate(),
        inWindow,
        events_count: eventsCount,
        unique_users: uniqueUsers,
        active_features_count: entry?.features.size ?? 0,
        value,
        level: inWindow ? computeHeatLevel(value, maxDayMetric) : 0,
        top_features: topFeatures
      });
    }

    weeks.push({
      weekIndex: w,
      monthLabel: null,
      days
    });
  }

  // Assign non-overlapping GitHub-style month headers above the week where each month begins
  const firstOfMonthWeekIdx = new Map<number, number>();
  for (let w = 0; w < weeks.length; w++) {
    const hasFirst = weeks[w].days.find((day) => day.dayOfMonth === 1);
    if (hasFirst) {
      firstOfMonthWeekIdx.set(w, hasFirst.month);
    }
  }

  let lastLabelWeek = -10;
  for (let w = 0; w < weeks.length; w++) {
    let candidateMonth: number | null = firstOfMonthWeekIdx.get(w) ?? null;

    if (w === 0 && candidateMonth === null) {
      const nextMonthChangeSoon =
        firstOfMonthWeekIdx.has(1) || firstOfMonthWeekIdx.has(2);
      if (!nextMonthChangeSoon) {
        candidateMonth = weeks[0].days[0].month;
      }
    }

    if (candidateMonth !== null && w - lastLabelWeek >= 3) {
      weeks[w].monthLabel = MONTH_LABELS[candidateMonth];
      lastLabelWeek = w;
    }
  }

  return {
    weeks,
    totalEvents,
    totalUniqueUsersSum,
    activeDaysCount,
    windowDaysCount: sortedDates.length,
    maxDayMetric,
    rangeStartPt: sortedDates[0],
    rangeEndPt: sortedDates[sortedDates.length - 1]
  };
};

export const detectFuimPeakWindows = (
  data: FuimHeatmapMatrixData | null,
  metric: HeatmapMetricMode = 'events_count',
  featureId?: string
): FuimPeakWindowsSummary => {
  if (!data) {
    return { peakHour: null, peakDow: null, hottestCell: null, maxCellMetric: 0 };
  }

  const cleanFeatureId = String(featureId || '').trim();

  let peakHour: FuimPeakWindowsSummary['peakHour'] = null;
  for (const h of data.hourly_pt || []) {
    const val = metric === 'unique_users' ? h.unique_users : h.events_count;
    const prevVal = peakHour
      ? metric === 'unique_users'
        ? peakHour.unique_users
        : peakHour.events_count
      : -1;
    if (val > 0 && val > prevVal) {
      peakHour = {
        pt_hour: h.pt_hour,
        events_count: h.events_count,
        unique_users: h.unique_users,
        label: formatPtHourLabel(h.pt_hour)
      };
    }
  }

  let peakDow: FuimPeakWindowsSummary['peakDow'] = null;
  for (const d of data.day_of_week_pt || []) {
    const val = metric === 'unique_users' ? d.unique_users : d.events_count;
    const prevVal = peakDow
      ? metric === 'unique_users'
        ? peakDow.unique_users
        : peakDow.events_count
      : -1;
    if (val > 0 && val > prevVal) {
      peakDow = {
        pt_dow: d.pt_dow,
        events_count: d.events_count,
        unique_users: d.unique_users,
        label: DOW_LABELS[d.pt_dow] || `Day ${d.pt_dow}`
      };
    }
  }

  const featureNameMap = new Map((data.features || []).map((f) => [f.feature_id, f.feature_name]));
  let hottestCell: FuimPeakWindowsSummary['hottestCell'] = null;
  let maxCellMetric = 0;

  for (const c of data.cells || []) {
    if (cleanFeatureId && c.feature_id !== cleanFeatureId) continue;
    const val = metric === 'unique_users' ? c.unique_users : c.events_count;
    if (val > maxCellMetric) {
      maxCellMetric = val;
      hottestCell = {
        feature_id: c.feature_id,
        feature_name: featureNameMap.get(c.feature_id) || c.feature_id,
        pt_date: c.pt_date,
        events_count: c.events_count,
        unique_users: c.unique_users
      };
    }
  }

  return { peakHour, peakDow, hottestCell, maxCellMetric };
};

interface FuimHeatmapTabProps {
  data: FuimHeatmapMatrixData | null;
  loading: boolean;
  selectedFeatureId?: string;
  selectedCategory?: string;
  onRefresh: () => void;
  onSelectFeature?: (featureId: string) => void;
  onClearFeatureNarrowing?: () => void;
  onInspectCellInLedger: (featureId: string, ptDate: string) => void;
}

export const FuimHeatmapTab: React.FC<FuimHeatmapTabProps> = ({
  data,
  loading,
  selectedFeatureId,
  selectedCategory,
  onRefresh,
  onSelectFeature,
  onClearFeatureNarrowing,
  onInspectCellInLedger
}) => {
  const [metric, setMetric] = useState<HeatmapMetricMode>('events_count');
  const [localFeatureId, setLocalFeatureId] = useState<string>('');
  const [selectedDatePt, setSelectedDatePt] = useState<string | null>(null);
  const [featureMenuOpen, setFeatureMenuOpen] = useState(false);
  const featureMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!featureMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (featureMenuRef.current && !featureMenuRef.current.contains(event.target as Node)) {
        setFeatureMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFeatureMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [featureMenuOpen]);

  const activeFeatureId =
    onSelectFeature !== undefined ? String(selectedFeatureId || '') : localFeatureId || String(selectedFeatureId || '');

  const handleFeatureFilterChange = (nextFeatureId: string) => {
    setSelectedDatePt(null);
    setFeatureMenuOpen(false);
    if (onSelectFeature) {
      onSelectFeature(nextFeatureId);
    } else {
      setLocalFeatureId(nextFeatureId);
    }
  };

  const peakSummary = useMemo(
    () => detectFuimPeakWindows(data, metric, activeFeatureId || undefined),
    [data, metric, activeFeatureId]
  );

  const calendarGrid = useMemo(
    () =>
      buildContributionCalendarGrid(data, {
        metric,
        featureId: activeFeatureId || undefined,
        minWeeks: 53
      }),
    [data, metric, activeFeatureId]
  );

  const selectedDay = useMemo(() => {
    if (!selectedDatePt) return null;
    for (const week of calendarGrid.weeks) {
      const match = week.days.find((d) => d.pt_date === selectedDatePt && d.inWindow);
      if (match) return match;
    }
    return null;
  }, [calendarGrid, selectedDatePt]);

  const activeFeatureMeta = useMemo(
    () => (activeFeatureId ? (data?.features || []).find((f) => f.feature_id === activeFeatureId) || null : null),
    [data?.features, activeFeatureId]
  );

  const hourlyChartRows = useMemo(() => {
    const byHour = new Map((data?.hourly_pt || []).map((h) => [Number(h.pt_hour), h]));
    return Array.from({ length: 24 }, (_, hour) => {
      const row = byHour.get(hour);
      return {
        hourLabel: String(hour).padStart(2, '0'),
        pt_hour: hour,
        events_count: Number(row?.events_count || 0),
        unique_users: Number(row?.unique_users || 0)
      };
    });
  }, [data?.hourly_pt]);

  const dowChartRows = useMemo(() => {
    const byDow = new Map((data?.day_of_week_pt || []).map((d) => [Number(d.pt_dow), d]));
    return DOW_LABELS.map((label, dow) => {
      const row = byDow.get(dow);
      return {
        dayLabel: label,
        pt_dow: dow,
        events_count: Number(row?.events_count || 0),
        unique_users: Number(row?.unique_users || 0)
      };
    });
  }, [data?.day_of_week_pt]);

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-2.5">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-xs text-text-secondary">
          Computing Pacific Time feature activity heatmap and hourly telemetry cadence...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-3">
        <Flame size={24} className="text-text-secondary mx-auto" />
        <p className="text-sm font-semibold text-text-primary">No Heatmap Data Loaded</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
        >
          Retry Load
        </button>
      </div>
    );
  }

  const allFeatures = data.features || [];
  const totalLabelValue =
    metric === 'unique_users' ? calendarGrid.totalUniqueUsersSum : calendarGrid.totalEvents;
  const totalMetricLabel =
    metric === 'unique_users'
      ? activeFeatureId
        ? 'unique daily users'
        : 'daily user-feature touches'
      : 'events';

  return (
    <div className="space-y-4">
      {(activeFeatureId || selectedCategory) && (
        <div className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-text-primary">
            Showing narrowed heatmap view
            {selectedCategory ? ` · Category: ${selectedCategory}` : ''}
            {activeFeatureId ? ` · Feature: ${activeFeatureId}` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedDatePt(null);
              if (!onSelectFeature) setLocalFeatureId('');
              if (onClearFeatureNarrowing) {
                onClearFeatureNarrowing();
              } else if (onSelectFeature) {
                onSelectFeature('');
              }
            }}
            className="text-accent font-semibold hover:underline cursor-pointer"
          >
            Show Full 31-Feature Catalog
          </button>
        </div>
      )}

      {/* Peak Window Detection Ribbon */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Peak Usage Hour (PT)</span>
            <Clock size={14} className="text-accent shrink-0" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
            {peakSummary.peakHour ? peakSummary.peakHour.label : '—'}
          </div>
          <div className="text-[11px] font-mono text-text-secondary">
            {peakSummary.peakHour
              ? `${peakSummary.peakHour.events_count.toLocaleString()} events · ${peakSummary.peakHour.unique_users.toLocaleString()} users`
              : 'No hourly telemetry in window'}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Peak Day of Week (PT)</span>
            <Calendar size={14} className="text-accent shrink-0" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
            {peakSummary.peakDow ? peakSummary.peakDow.label : '—'}
          </div>
          <div className="text-[11px] font-mono text-text-secondary">
            {peakSummary.peakDow
              ? `${peakSummary.peakDow.events_count.toLocaleString()} events · ${peakSummary.peakDow.unique_users.toLocaleString()} users`
              : 'No weekly cadence data'}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Hottest Feature-Date Cell</span>
            <Flame size={14} className="text-accent shrink-0" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-accent truncate">
            {peakSummary.hottestCell
              ? `${peakSummary.hottestCell.feature_id} · ${peakSummary.hottestCell.pt_date.slice(5)}`
              : '—'}
          </div>
          <div className="text-[11px] text-text-secondary truncate">
            {peakSummary.hottestCell
              ? `${peakSummary.hottestCell.feature_name} (${peakSummary.hottestCell.events_count.toLocaleString()} events)`
              : 'Zero activity recorded'}
          </div>
        </div>
      </div>

      {/* GitHub-Contributions-Style Activity Heatmap (PT) */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-text-primary">
              Calendar Day × Feature Usage Intensity Heatmap (PT)
            </h3>
            <p className="text-xs text-text-secondary">
              <span className="font-mono tabular-nums text-text-primary font-semibold">
                {formatCompactNumber(totalLabelValue)}
              </span>{' '}
              {totalMetricLabel} across{' '}
              <span className="font-mono tabular-nums">{calendarGrid.activeDaysCount}</span> active day(s) in{' '}
              <span className="font-mono">{data.start_date_pt} → {data.end_date_pt}</span> (
              {activeFeatureMeta ? `${activeFeatureMeta.feature_id} · ${activeFeatureMeta.feature_name}` : `All ${allFeatures.length} features`})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Inline Feature Filter Dropdown (Primary Scrolling Bar) */}
            <div ref={featureMenuRef} className="relative">
              <button
                type="button"
                aria-label="Filter heatmap by feature"
                aria-haspopup="listbox"
                aria-expanded={featureMenuOpen}
                onClick={() => setFeatureMenuOpen((prev) => !prev)}
                className="inline-flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary hover:border-accent/60 focus:outline-none focus:border-accent max-w-[260px] min-w-[190px] cursor-pointer"
              >
                <span className="truncate">
                  {activeFeatureMeta
                    ? `${activeFeatureMeta.feature_id} · ${activeFeatureMeta.feature_name}`
                    : `All Features (${allFeatures.length})`}
                </span>
                <ChevronDown
                  size={13}
                  className={`shrink-0 text-text-secondary transition-transform ${featureMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {featureMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Heatmap feature options"
                  className="absolute right-0 z-30 mt-1.5 w-[290px] max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-bg-surface shadow-xl overflow-hidden"
                >
                  <div className="max-h-[260px] overflow-y-auto custom-scrollbar-vertical py-1">
                    <button
                      type="button"
                      role="option"
                      aria-selected={!activeFeatureId}
                      onClick={() => handleFeatureFilterChange('')}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        !activeFeatureId
                          ? 'bg-accent/15 text-accent font-semibold'
                          : 'text-text-primary hover:bg-bg-primary'
                      }`}
                    >
                      <span className="truncate">All Features ({allFeatures.length})</span>
                      {!activeFeatureId && <Check size={13} className="shrink-0" />}
                    </button>

                    {allFeatures.map((feat) => {
                      const isSelected = activeFeatureId === feat.feature_id;
                      return (
                        <button
                          key={feat.feature_id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleFeatureFilterChange(feat.feature_id)}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-accent/15 text-accent font-semibold'
                              : 'text-text-primary hover:bg-bg-primary'
                          }`}
                        >
                          <span className="truncate">
                            <span className={`font-mono mr-1.5 ${isSelected ? 'text-accent' : 'text-text-secondary'}`}>
                              {feat.feature_id}
                            </span>
                            {feat.feature_name}
                          </span>
                          {isSelected && <Check size={13} className="shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="inline-flex items-center rounded-lg border border-border bg-bg-primary p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMetric('events_count')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  metric === 'events_count'
                    ? 'bg-accent text-slate-950'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Event Count
              </button>
              <button
                type="button"
                onClick={() => setMetric('unique_users')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  metric === 'unique_users'
                    ? 'bg-accent text-slate-950'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Users size={12} />
                <span>Unique Users</span>
              </button>
            </div>
          </div>
        </div>

        {/* GitHub-Style Weekly Grid Frame */}
        <div className="rounded-xl border border-border/80 bg-bg-primary/25 px-4 py-4 space-y-3">
          {calendarGrid.weeks.length === 0 ? (
            <div className="py-10 text-center text-xs text-text-secondary">
              No calendar data available for the selected date range and filters.
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar-horizontal-neutral pb-1">
              <div className="min-w-[680px] w-full space-y-1.5">
                {/* Month Label Header Row */}
                <div className="flex items-end gap-2">
                  <div className="w-8 shrink-0" aria-hidden="true" />
                  <div
                    className="grid flex-1 gap-[3px]"
                    style={{
                      gridTemplateColumns: `repeat(${calendarGrid.weeks.length}, minmax(10px, 1fr))`
                    }}
                  >
                    {calendarGrid.weeks.map((week) => (
                      <div
                        key={`m-${week.weekIndex}`}
                        className="relative h-4 text-[11px] leading-none text-text-secondary font-medium select-none"
                      >
                        {week.monthLabel ? (
                          <span className="absolute left-0 bottom-0 whitespace-nowrap">
                            {week.monthLabel}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 7-Row (Sun–Sat) × N-Week Contribution Grid */}
                <div className="flex items-stretch gap-2">
                  {/* Weekday Labels (Mon, Wed, Fri only — matching GitHub layout) */}
                  <div className="w-8 shrink-0 grid grid-rows-7 gap-[3px] text-[11px] text-text-secondary font-medium select-none pr-1">
                    {DOW_LABELS.map((label, dow) => (
                      <div
                        key={label}
                        className="flex items-center justify-end leading-none"
                      >
                        {dow === 1 || dow === 3 || dow === 5 ? label : ''}
                      </div>
                    ))}
                  </div>

                  {/* Week Columns */}
                  <div
                    className="grid flex-1 gap-[3px]"
                    style={{
                      gridTemplateColumns: `repeat(${calendarGrid.weeks.length}, minmax(10px, 1fr))`
                    }}
                  >
                    {calendarGrid.weeks.map((week) => (
                      <div key={`w-${week.weekIndex}`} className="grid grid-rows-7 gap-[3px]">
                        {week.days.map((day) => {
                          const isSelected = selectedDay?.pt_date === day.pt_date;
                          const intensityPct = HEATMAP_INTENSITY_LEVEL_PCTS[day.level];
                          const tooltipText = !day.inWindow
                            ? `${day.pt_date} (PT) · Outside selected date range (${data.start_date_pt} → ${data.end_date_pt})`
                            : activeFeatureId
                              ? `${day.pt_date} (PT) · ${activeFeatureId}: ${day.events_count.toLocaleString()} events · ${day.unique_users.toLocaleString()} unique users`
                              : `${day.pt_date} (PT) · All features: ${day.events_count.toLocaleString()} events · ${day.unique_users.toLocaleString()} user-feature touches (${day.active_features_count} active features)`;

                          return (
                            <button
                              key={day.pt_date}
                              type="button"
                              disabled={!day.inWindow}
                              aria-label={tooltipText}
                              title={tooltipText}
                              onClick={() => setSelectedDatePt(day.pt_date)}
                              style={{
                                backgroundColor:
                                  day.inWindow && day.level > 0
                                    ? `color-mix(in srgb, var(--accent) ${intensityPct}%, transparent)`
                                    : undefined
                              }}
                              className={`w-full aspect-square rounded-[2px] border transition-all ${
                                !day.inWindow
                                  ? 'bg-bg-primary/20 border-border/25 opacity-40 cursor-default'
                                  : day.level > 0
                                    ? 'border-accent/25 cursor-pointer hover:ring-1 hover:ring-text-primary/70'
                                    : 'bg-bg-primary/70 border-border/60 cursor-pointer hover:ring-1 hover:ring-accent/70'
                              } ${isSelected ? 'ring-2 ring-text-primary relative z-10' : ''}`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* GitHub-Style Footer: Info / Selected Day on Left, Less/More Scale on Right */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            {selectedDay ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-text-primary">
                <span>
                  <strong className="font-mono">{selectedDay.pt_date}</strong> (PT)
                  {activeFeatureMeta ? (
                    <>
                      {' '}· <strong className="font-mono text-accent">{activeFeatureMeta.feature_id}</strong>
                    </>
                  ) : (
                    <> · All Features</>
                  )}
                </span>
                <span className="font-mono tabular-nums text-text-secondary">
                  {selectedDay.events_count.toLocaleString()} events ·{' '}
                  {selectedDay.unique_users.toLocaleString()}{' '}
                  {activeFeatureId ? 'unique users' : `user-feature touches (${selectedDay.active_features_count} features)`}
                </span>
                {!activeFeatureId && selectedDay.top_features.length > 0 && (
                  <span className="text-[11px] text-text-secondary">
                    Top:{' '}
                    {selectedDay.top_features
                      .slice(0, 3)
                      .map((tf) => `${tf.feature_id} (${tf.events_count})`)
                      .join(', ')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onInspectCellInLedger(activeFeatureId, selectedDay.pt_date)}
                  className="text-accent font-semibold hover:underline cursor-pointer"
                >
                  Inspect Events for {selectedDay.pt_date} →
                </button>
              </div>
            ) : (
              <span className="text-text-secondary">
                {activeFeatureMeta
                  ? `Showing daily activity for ${activeFeatureMeta.feature_id} (${activeFeatureMeta.feature_name}). Click any day square to inspect raw events.`
                  : `Showing combined daily activity across all ${allFeatures.length} features. Faded squares fall outside ${data.start_date_pt} → ${data.end_date_pt} PT.`}
              </span>
            )}

            <div className="flex items-center gap-1.5 text-[11px] text-text-secondary shrink-0">
              <span>Less</span>
              {HEATMAP_INTENSITY_LEVEL_PCTS.map((pct) => (
                <span
                  key={pct}
                  className={`w-[11px] h-[11px] rounded-[2px] border ${
                    pct > 0 ? 'border-accent/25' : 'border-border/60 bg-bg-primary/70'
                  }`}
                  style={{
                    backgroundColor:
                      pct > 0 ? `color-mix(in srgb, var(--accent) ${pct}%, transparent)` : undefined
                  }}
                />
              ))}
              <span>More</span>
            </div>
          </div>
        </div>
      </div>

      {/* Hour-of-Day PT & Day-of-Week Weekly Cadence Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Hour-of-Day Usage Cadence (PT)</h3>
            <p className="text-xs text-text-secondary">
              00:00 → 23:00 America/Los_Angeles activity distribution
            </p>
          </div>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyChartRows} margin={{ top: 6, right: 10, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" opacity={0.4} />
                <XAxis
                  dataKey="hourLabel"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 10 }}
                  stroke="var(--border-color)"
                />
                <YAxis
                  tick={{ fill: 'var(--text-secondary)', fontSize: 10 }}
                  stroke="var(--border-color)"
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text-primary)'
                  }}
                />
                <Bar
                  dataKey={metric}
                  name={metric === 'unique_users' ? 'Unique Users' : 'Events'}
                  fill="var(--accent)"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Day-of-Week Pattern (PT)</h3>
            <p className="text-xs text-text-secondary">
              Sunday through Saturday customer vs. operational cadence
            </p>
          </div>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dowChartRows} margin={{ top: 6, right: 10, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" opacity={0.4} />
                <XAxis
                  dataKey="dayLabel"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  stroke="var(--border-color)"
                />
                <YAxis
                  tick={{ fill: 'var(--text-secondary)', fontSize: 10 }}
                  stroke="var(--border-color)"
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text-primary)'
                  }}
                />
                <Bar
                  dataKey={metric}
                  name={metric === 'unique_users' ? 'Unique Users' : 'Events'}
                  fill="var(--accent)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
