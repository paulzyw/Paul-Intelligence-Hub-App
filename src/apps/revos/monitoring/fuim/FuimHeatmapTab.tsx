import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Calendar, Clock, Flame, RefreshCw, Users } from 'lucide-react';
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

export const formatPtHourLabel = (hour: number): string => {
  const h = Math.max(0, Math.min(23, Math.floor(Number(hour) || 0)));
  return `${String(h).padStart(2, '0')}:00 PT`;
};

export const computeHeatCellIntensityPct = (value: number, max: number): number => {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(max) || max <= 0) return 0;
  const ratio = Math.sqrt(value / max);
  return Math.min(92, Math.max(14, Math.round(ratio * 88)));
};

export const detectFuimPeakWindows = (
  data: FuimHeatmapMatrixData | null,
  metric: HeatmapMetricMode = 'events_count'
): FuimPeakWindowsSummary => {
  if (!data) {
    return { peakHour: null, peakDow: null, hottestCell: null, maxCellMetric: 0 };
  }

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
  onClearFeatureNarrowing?: () => void;
  onInspectCellInLedger: (featureId: string, ptDate: string) => void;
}

export const FuimHeatmapTab: React.FC<FuimHeatmapTabProps> = ({
  data,
  loading,
  selectedFeatureId,
  selectedCategory,
  onRefresh,
  onClearFeatureNarrowing,
  onInspectCellInLedger
}) => {
  const [metric, setMetric] = useState<HeatmapMetricMode>('events_count');
  const [selectedCell, setSelectedCell] = useState<{
    feature_id: string;
    feature_name: string;
    pt_date: string;
    events_count: number;
    unique_users: number;
  } | null>(null);

  const cellLookup = useMemo(() => {
    const map = new Map<string, { events_count: number; unique_users: number }>();
    for (const c of data?.cells || []) {
      map.set(`${c.feature_id}__${c.pt_date}`, {
        events_count: Number(c.events_count || 0),
        unique_users: Number(c.unique_users || 0)
      });
    }
    return map;
  }, [data?.cells]);

  const peakSummary = useMemo(() => detectFuimPeakWindows(data, metric), [data, metric]);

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

  const dates = data.dates || [];
  const features = selectedFeatureId
    ? (data.features || []).filter((f) => f.feature_id === selectedFeatureId)
    : data.features || [];

  return (
    <div className="space-y-4">
      {(selectedFeatureId || selectedCategory) && (
        <div className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-text-primary">
            Showing narrowed heatmap view
            {selectedCategory ? ` · Category: ${selectedCategory}` : ''}
            {selectedFeatureId ? ` · Feature: ${selectedFeatureId}` : ''}
          </span>
          {onClearFeatureNarrowing && (
            <button
              type="button"
              onClick={onClearFeatureNarrowing}
              className="text-accent font-semibold hover:underline cursor-pointer"
            >
              Show Full 31-Feature Catalog
            </button>
          )}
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

      {/* Calendar Day × Feature Intensity Matrix */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              Calendar Day × Feature Usage Intensity Heatmap (PT)
            </h3>
            <p className="text-xs text-text-secondary">
              {data.start_date_pt} → {data.end_date_pt} ({dates.length} day columns × {features.length} features) · Accent scale tracks relative intensity
            </p>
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

        {dates.length === 0 || features.length === 0 ? (
          <div className="py-12 text-center text-xs text-text-secondary">
            No matrix cells available for the selected date range and filters.
          </div>
        ) : (
          <div className="max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral border border-border/70 rounded-xl">
            <table className="border-collapse text-[11px] w-max min-w-full">
              <thead className="sticky top-0 z-20 bg-bg-surface border-b border-border">
                <tr>
                  <th className="sticky left-0 z-30 bg-bg-surface px-3 py-2 text-left font-semibold text-text-secondary border-r border-border min-w-[230px]">
                    RevOS Feature
                  </th>
                  {dates.map((d) => (
                    <th
                      key={d}
                      className="px-1.5 py-2 text-center font-mono font-normal text-text-secondary min-w-[40px]"
                      title={d}
                    >
                      {d.slice(5)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {features.map((feat) => (
                  <tr key={feat.feature_id} className="hover:bg-bg-primary/40">
                    <td className="sticky left-0 z-10 bg-bg-surface px-3 py-1.5 border-r border-border">
                      <div className="font-medium text-text-primary truncate max-w-[220px]" title={feat.feature_name}>
                        <span className="font-mono text-accent mr-1.5">{feat.feature_id}</span>
                        {feat.feature_name}
                      </div>
                    </td>
                    {dates.map((ptDate) => {
                      const cell = cellLookup.get(`${feat.feature_id}__${ptDate}`);
                      const eventsCount = cell?.events_count ?? 0;
                      const uniqueUsers = cell?.unique_users ?? 0;
                      const val = metric === 'unique_users' ? uniqueUsers : eventsCount;
                      const intensity = computeHeatCellIntensityPct(val, peakSummary.maxCellMetric);
                      const isSelected =
                        selectedCell?.feature_id === feat.feature_id &&
                        selectedCell?.pt_date === ptDate;

                      return (
                        <td key={`${feat.feature_id}-${ptDate}`} className="p-0.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCell({
                                feature_id: feat.feature_id,
                                feature_name: feat.feature_name,
                                pt_date: ptDate,
                                events_count: eventsCount,
                                unique_users: uniqueUsers
                              })
                            }
                            title={`${feat.feature_id} (${ptDate} PT): ${eventsCount.toLocaleString()} events · ${uniqueUsers.toLocaleString()} users`}
                            style={{
                              backgroundColor:
                                intensity > 0
                                  ? `color-mix(in srgb, var(--accent) ${intensity}%, transparent)`
                                  : undefined
                            }}
                            className={`w-9 h-7 rounded flex items-center justify-center font-mono tabular-nums text-[10px] transition-all cursor-pointer ${
                              val > 0 ? 'text-text-primary font-semibold' : 'text-text-secondary/40 bg-bg-primary/35'
                            } ${isSelected ? 'ring-2 ring-text-primary' : 'hover:ring-1 hover:ring-accent/70'}`}
                          >
                            {val > 0 ? formatCompactNumber(val) : '·'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Interactive Cell Inspector Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          {selectedCell ? (
            <div className="flex flex-wrap items-center gap-3 text-text-primary">
              <span>
                Selected Cell:{' '}
                <strong className="font-mono text-accent">{selectedCell.feature_id}</strong>{' '}
                {selectedCell.feature_name} on{' '}
                <span className="font-mono">{selectedCell.pt_date} PT</span>
              </span>
              <span className="font-mono tabular-nums text-text-secondary">
                {selectedCell.events_count.toLocaleString()} events ·{' '}
                {selectedCell.unique_users.toLocaleString()} unique users
              </span>
              <button
                type="button"
                onClick={() =>
                  onInspectCellInLedger(selectedCell.feature_id, selectedCell.pt_date)
                }
                className="text-accent font-semibold hover:underline cursor-pointer"
              >
                Inspect Events for {selectedCell.pt_date} →
              </button>
            </div>
          ) : (
            <span className="text-text-secondary">
              Click any heatmap cell to inspect exact PT daily event count, active user count, and drill into raw event traces.
            </span>
          )}

          {/* Intensity Legend */}
          <div className="flex items-center gap-1.5 text-[11px] text-text-secondary shrink-0">
            <span>Less</span>
            {[0, 20, 42, 65, 88].map((pct) => (
              <span
                key={pct}
                className="w-4 h-3 rounded-xs border border-border/70"
                style={{
                  backgroundColor:
                    pct > 0 ? `color-mix(in srgb, var(--accent) ${pct}%, transparent)` : 'var(--bg-primary)'
                }}
              />
            ))}
            <span>More</span>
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
