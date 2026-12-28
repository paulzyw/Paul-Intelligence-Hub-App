import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  RefreshCw,
  Search,
  Trophy,
  UserCheck,
  Users
} from 'lucide-react';
import type {
  FuimUserAnalyticsData,
  FuimUserLeaderboardRow
} from '../../services/fuimMonitoringService';
import { formatCompactNumber, formatCredits, formatPtDateTime } from '../MonitoringFormatters';

export interface SplitUserAnalytics {
  activeLeaderboard: FuimUserLeaderboardRow[];
  lowAdoptionUsers: FuimUserLeaderboardRow[];
  summary: {
    totalRegistered: number;
    activeUsersCount: number;
    inactiveUsersCount: number;
    totalEvents: number;
  };
}

export const splitUserLeaderboardAndLowAdoption = (
  users: FuimUserLeaderboardRow[],
  search = ''
): SplitUserAnalytics => {
  const q = String(search || '')
    .trim()
    .toLowerCase();

  const filtered = (users || []).filter((u) => {
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.full_name.toLowerCase().includes(q) ||
      u.organization_name.toLowerCase().includes(q) ||
      u.user_role.toLowerCase().includes(q)
    );
  });

  const activeLeaderboard = [...filtered]
    .filter((u) => Number(u.total_events || 0) > 0)
    .sort((a, b) => Number(b.total_events || 0) - Number(a.total_events || 0));

  const lowAdoptionUsers = [...filtered]
    .filter((u) => Number(u.total_events || 0) === 0 || Number(u.features_used_count || 0) <= 1)
    .sort(
      (a, b) =>
        Number(a.total_events || 0) - Number(b.total_events || 0) ||
        a.email.localeCompare(b.email)
    );

  const totalEvents = filtered.reduce((sum, u) => sum + Number(u.total_events || 0), 0);

  return {
    activeLeaderboard,
    lowAdoptionUsers,
    summary: {
      totalRegistered: filtered.length,
      activeUsersCount: activeLeaderboard.length,
      inactiveUsersCount: filtered.filter((u) => Number(u.total_events || 0) === 0).length,
      totalEvents
    }
  };
};

interface FuimUserAnalyticsTabProps {
  data: FuimUserAnalyticsData | null;
  loading: boolean;
  onInspectUser: (userId: string) => void;
  onExportUsers: (format: 'csv' | 'json') => void;
  onRefresh: () => void;
}

export const FuimUserAnalyticsTab: React.FC<FuimUserAnalyticsTabProps> = ({
  data,
  loading,
  onInspectUser,
  onExportUsers,
  onRefresh
}) => {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'split' | 'active' | 'low_adoption'>('split');

  const { activeLeaderboard, lowAdoptionUsers, summary } = useMemo(
    () => splitUserLeaderboardAndLowAdoption(data?.users || [], search),
    [data?.users, search]
  );

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-2.5">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-xs text-text-secondary">
          Compiling active user leaderboard and inactive entitled cohort...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-3">
        <Users size={24} className="text-text-secondary mx-auto" />
        <p className="text-sm font-semibold text-text-primary">No User Analytics Loaded</p>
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

  const renderUserTable = (
    rows: FuimUserLeaderboardRow[],
    variant: 'leaderboard' | 'low_adoption'
  ) => (
    <div className="max-h-[460px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
      {rows.length === 0 ? (
        <div className="py-10 text-center text-xs text-text-secondary">
          {variant === 'leaderboard'
            ? 'No active user telemetry matches the current filter criteria.'
            : 'Zero inactive or single-feature accounts found in this cohort.'}
        </div>
      ) : (
        <table className="w-full text-left border-collapse text-xs min-w-[700px]">
          <thead className="sticky top-0 z-10 bg-bg-surface border-b border-border text-text-secondary">
            <tr>
              <th className="py-2 pr-3 font-semibold">User</th>
              <th className="py-2 pr-3 font-semibold">Role · Organization</th>
              <th className="py-2 pr-3 font-semibold text-right">Events / Exec</th>
              <th className="py-2 pr-3 font-semibold text-right">Breadth</th>
              <th className="py-2 pr-3 font-semibold text-right">Credits</th>
              <th className="py-2 font-semibold text-right">Last Active (PT)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {rows.map((u) => (
              <tr
                key={`${variant}-${u.user_id}`}
                onClick={() => onInspectUser(u.user_id)}
                className="hover:bg-bg-primary/60 transition-colors cursor-pointer"
              >
                <td className="py-2.5 pr-3">
                  <div className="font-semibold text-text-primary">{u.full_name || u.email}</div>
                  <div className="text-[11px] font-mono text-text-secondary">{u.email}</div>
                </td>
                <td className="py-2.5 pr-3 text-text-secondary whitespace-nowrap">
                  <span className="font-mono text-text-primary">{u.user_role}</span> ·{' '}
                  {u.organization_name}
                </td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-primary whitespace-nowrap">
                  <strong>{u.total_events.toLocaleString()}</strong> /{' '}
                  <span className="text-text-secondary">{u.execute_events.toLocaleString()}</span>
                  {u.denied_events > 0 && (
                    <span className="ml-1.5 text-amber-400">({u.denied_events} denied)</span>
                  )}
                </td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-accent font-semibold">
                  {u.features_used_count} feat{u.features_used_count === 1 ? '' : 's'}
                </td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-secondary">
                  {formatCredits(u.ai_credits_used)}
                </td>
                <td className="py-2.5 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                  {formatPtDateTime(u.last_active_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-text-secondary">
            <span>Entitled Users in Cohort</span>
            <Users size={14} className="text-accent" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
            {summary.totalRegistered.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-text-secondary">
            <span>Active Users (&ge;1 event)</span>
            <UserCheck size={14} className="text-accent" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-accent">
            {summary.activeUsersCount.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-text-secondary">
            <span>Inactive Users (0 events)</span>
            <AlertCircle size={14} className="text-amber-500" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
            {summary.inactiveUsersCount.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-text-secondary">
            <span>Cohort Events</span>
            <Trophy size={14} className="text-accent" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
            {formatCompactNumber(summary.totalEvents)}
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="rounded-xl border border-border bg-bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[230px] flex-1 max-w-sm">
            <Search
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user email, name, role, or org..."
              aria-label="Search FUIM users"
              className="w-full rounded-lg border border-border bg-bg-primary pl-8 pr-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
            />
          </div>

          <div className="inline-flex items-center rounded-lg border border-border bg-bg-primary p-0.5 text-xs">
            {[
              { id: 'split', label: 'Split View' },
              { id: 'active', label: `Active (${activeLeaderboard.length})` },
              { id: 'low_adoption', label: `Low-Adoption (${lowAdoptionUsers.length})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id as any)}
                className={`px-3 py-1 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === tab.id
                    ? 'bg-accent text-slate-950'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onExportUsers('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
          >
            <Download size={13} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onExportUsers('json')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
          >
            <Download size={13} />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Leaderboard & Low-Adoption Grids */}
      <div className={viewMode === 'split' ? 'grid grid-cols-1 xl:grid-cols-2 gap-4' : 'space-y-4'}>
        {(viewMode === 'split' || viewMode === 'active') && (
          <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-text-primary">
                  Top Active Users Leaderboard
                </h3>
                <p className="text-xs text-text-secondary">
                  Click any user to open 31-feature entitlement vs. usage dossier
                </p>
              </div>
              <span className="text-[11px] font-mono text-text-secondary">
                {activeLeaderboard.length} active
              </span>
            </div>
            {renderUserTable(activeLeaderboard, 'leaderboard')}
          </div>
        )}

        {(viewMode === 'split' || viewMode === 'low_adoption') && (
          <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-text-primary">
                  Inactive &amp; Low-Adoption Entitled Users
                </h3>
                <p className="text-xs text-text-secondary">
                  Registered accounts with zero events or &le;1 feature touched in period
                </p>
              </div>
              <span className="text-[11px] font-mono text-amber-400">
                {lowAdoptionUsers.length} flagged
              </span>
            </div>
            {renderUserTable(lowAdoptionUsers, 'low_adoption')}
          </div>
        )}
      </div>
    </div>
  );
};
