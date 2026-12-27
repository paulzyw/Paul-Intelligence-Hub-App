import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Briefcase, Layers, RefreshCw, Target, UserCheck, Users } from 'lucide-react';
import type { ResourceConsumptionData } from '../services/entitlementMonitoringService';
import { RESOURCE_LABELS, formatPtDateTime, getRiskMeta } from './MonitoringFormatters';

const EVENTS_PAGE_SIZE = 20;

const QUOTA_CARD_META: Record<
  string,
  {
    icon: React.FC<{ size?: number }>;
    iconColorClass: string;
  }
> = {
  gtmos_campaign: { icon: Target, iconColorClass: 'text-accent' },
  lead_record: { icon: Users, iconColorClass: 'text-sky-400' },
  pipeline_opportunity: { icon: Briefcase, iconColorClass: 'text-emerald-400' },
  ve_business_case: { icon: Layers, iconColorClass: 'text-purple-400' },
  enterprise_seat: { icon: UserCheck, iconColorClass: 'text-indigo-400' }
};

interface MonitoringResourcesTabProps {
  data: ResourceConsumptionData | null;
  loading: boolean;
  selectedResourceType: string;
  selectedEventType: string;
  onChangeFilters: (next: { resource_type?: string; event_type?: string }) => void;
  onRefresh: () => void;
  onInspectOrg: (organizationId: string) => void;
}

export const MonitoringResourcesTab: React.FC<MonitoringResourcesTabProps> = ({
  data,
  loading,
  selectedResourceType,
  selectedEventType,
  onChangeFilters,
  onRefresh,
  onInspectOrg
}) => {
  const [eventsPage, setEventsPage] = useState(1);

  useEffect(() => {
    setEventsPage(1);
  }, [selectedResourceType, selectedEventType, data?.recent_events.length]);

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-10 text-center space-y-2">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-sm font-semibold text-text-primary">Loading EFME Resource Consumption...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-text-primary">Resource Telemetry Unavailable</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const quotaCards = Object.entries(data.authoritative_quotas);
  const totalEvents = data.recent_events.length;
  const totalEventPages = Math.max(1, Math.ceil(totalEvents / EVENTS_PAGE_SIZE));
  const safeEventsPage = Math.min(Math.max(1, eventsPage), totalEventPages);
  const eventStartIndex = (safeEventsPage - 1) * EVENTS_PAGE_SIZE;
  const pagedEvents = data.recent_events.slice(eventStartIndex, eventStartIndex + EVENTS_PAGE_SIZE);

  return (
    <div className="space-y-5">
      {/* Live Authoritative EFME Gauges (Conflict 2 Option A single source of truth) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {quotaCards.map(([key, item]) => {
          const risk = getRiskMeta(item.band);
          const barWidth = Math.min(100, Math.max(item.used > 0 ? 3 : 0, item.pct));
          const cardMeta = QUOTA_CARD_META[key] || { icon: Layers, iconColorClass: 'text-accent' };
          const IconComponent = cardMeta.icon;
          return (
            <div
              key={key}
              className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors"
            >
              <div>
                <div className="min-h-[34px] flex items-start justify-between gap-2.5">
                  <span className="text-xs font-semibold text-text-secondary leading-4">
                    {item.label}
                  </span>
                  <span
                    className={`w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 ${cardMeta.iconColorClass}`}
                  >
                    <IconComponent size={14} />
                  </span>
                </div>
                <div className="mt-3 text-2xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
                  {item.used.toLocaleString()} / {item.limit.toLocaleString()}
                </div>
              </div>
              <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <span className="text-text-secondary truncate">{item.entitlement_id}</span>
                  <span className={`shrink-0 font-semibold ${risk.textClass}`}>
                    {item.pct.toFixed(1)}% · {risk.label}
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
                  <div
                    className={`h-full transition-all ${risk.barClass}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-border bg-bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedResourceType}
            onChange={(e) => onChangeFilters({ resource_type: e.target.value })}
            className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            <option value="">All Resource Modules</option>
            <option value="gtmos_campaign">GTMOS Campaigns</option>
            <option value="lead_record">Leads</option>
            <option value="pipeline_opportunity">Pipeline Opportunities</option>
            <option value="ve_business_case">VE Business Cases</option>
          </select>

          <select
            value={selectedEventType}
            onChange={(e) => onChangeFilters({ event_type: e.target.value })}
            className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            <option value="">All Lifecycle Events</option>
            <option value="created">Created</option>
            <option value="status_changed">Status / Stage Changed</option>
            <option value="archived">Archived</option>
            <option value="restored">Restored</option>
            <option value="deleted">Deleted</option>
          </select>
        </div>

        <span className="text-xs text-text-secondary">
          Live EFME enforcement active · Historical lifecycle captured non-blockingly in resource_consumption_events
        </span>
      </div>

      {/* Creation & Lifecycle Stacked Chart + Module Totals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Daily Commercial Record Creation Velocity (PT)</h3>
            <p className="text-xs text-text-secondary">Stacked creations across GTMOS, Leads, Pipeline, and VE Business Cases</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.timeline_daily} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="date_pt" tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#121416', borderColor: '#2D3748', borderRadius: '8px', fontSize: '12px', color: '#F4F4F9' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="gtmos_created" stackId="ev" name="GTMOS" fill="#ED8936" />
                <Bar dataKey="leads_created" stackId="ev" name="Leads" fill="#00A3E0" />
                <Bar dataKey="pipeline_created" stackId="ev" name="Pipeline" fill="#10B981" />
                <Bar dataKey="ve_created" stackId="ev" name="VE Cases" fill="#A855F7" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Lifecycle Activity Summary</h3>
          <div className="divide-y divide-border/60">
            {data.by_resource_type.map((rt) => (
              <div key={rt.resource_type} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-text-primary">
                    {RESOURCE_LABELS[rt.resource_type] || rt.resource_type}
                  </span>
                  <span className="font-mono tabular-nums text-accent">
                    Net {rt.net_delta >= 0 ? `+${rt.net_delta}` : rt.net_delta}
                  </span>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-text-secondary">
                  {rt.created} created · {rt.status_changed} moved · {rt.archived} archived · {rt.deleted} deleted
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* High Utilization EFME Limit Warnings */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Organizations Approaching or At EFME Entity Caps (&ge;80%)</h3>
            <p className="text-xs text-text-secondary">Monitoring warning (&ge;80%), critical (&ge;90%), and hard-stop (100%) resource pools</p>
          </div>
          <span className="text-xs font-mono text-text-secondary tabular-nums">
            {data.high_utilization_orgs.length} workspaces
          </span>
        </div>

        {data.high_utilization_orgs.length === 0 ? (
          <div className="py-6 text-center text-xs text-text-secondary">
            No organization currently exceeds 80% utilization on GTMOS, Leads, Pipeline, VE Cases, or Enterprise Seats.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-text-secondary text-left">
                  <th className="py-2 pr-3 font-semibold">Organization</th>
                  <th className="py-2 px-3 font-semibold text-right">GTMOS</th>
                  <th className="py-2 px-3 font-semibold text-right">Leads</th>
                  <th className="py-2 px-3 font-semibold text-right">Pipeline</th>
                  <th className="py-2 px-3 font-semibold text-right">VE Cases</th>
                  <th className="py-2 pl-3 font-semibold text-right">Seats</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.high_utilization_orgs.map((org) => (
                  <tr
                    key={org.organization_id}
                    onClick={() => onInspectOrg(org.organization_id)}
                    className="hover:bg-bg-primary/60 cursor-pointer"
                  >
                    <td className="py-2.5 pr-3 font-medium text-text-primary">{org.name}</td>
                    {[org.gtmos, org.leads, org.pipeline, org.ve, org.seats].map((g, idx) => {
                      const rm = getRiskMeta(g.band);
                      return (
                        <td key={idx} className={`py-2.5 px-3 text-right font-mono tabular-nums ${g.pct >= 80 ? rm.textClass : 'text-text-secondary'}`}>
                          {g.used}/{g.limit} ({g.pct.toFixed(0)}%)
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Lifecycle Events Table — Fixed 20-row-per-page paginated view */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-text-primary">Recent Commercial Entity Lifecycle Events</h3>
          <span className="text-xs font-mono text-text-secondary tabular-nums">
            {totalEvents} {totalEvents === 1 ? 'event' : 'events'} · 20 / page
          </span>
        </div>
        <div className="max-h-[764px] overflow-x-auto overflow-y-auto custom-scrollbar-horizontal custom-scrollbar-vertical">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-text-secondary text-left">
                <th className="h-9 py-0 pr-3 font-semibold whitespace-nowrap">Timestamp (PT)</th>
                <th className="h-9 py-0 px-3 font-semibold whitespace-nowrap">Organization</th>
                <th className="h-9 py-0 px-3 font-semibold whitespace-nowrap">Module</th>
                <th className="h-9 py-0 px-3 font-semibold whitespace-nowrap">Event</th>
                <th className="h-9 py-0 px-3 font-semibold whitespace-nowrap">Record</th>
                <th className="h-9 py-0 pl-3 font-semibold text-right whitespace-nowrap">Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {pagedEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-text-secondary">
                    No resource lifecycle events recorded in the selected window.
                  </td>
                </tr>
              ) : (
                pagedEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-bg-primary/40 transition-colors">
                    <td className="h-9 py-0 pr-3 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                      {formatPtDateTime(ev.occurred_at)}
                    </td>
                    <td className="h-9 py-0 px-3 text-text-primary truncate max-w-[160px] whitespace-nowrap">
                      {ev.org_name}
                    </td>
                    <td className="h-9 py-0 px-3 text-text-secondary whitespace-nowrap">
                      {RESOURCE_LABELS[ev.resource_type] || ev.resource_type}
                    </td>
                    <td className="h-9 py-0 px-3 font-mono text-text-primary whitespace-nowrap">
                      {ev.event_type}
                    </td>
                    <td className="h-9 py-0 px-3 text-text-secondary truncate max-w-[200px] whitespace-nowrap">
                      {ev.record_label || ev.source_record_id}
                    </td>
                    <td className="h-9 py-0 pl-3 text-right font-mono tabular-nums text-text-primary whitespace-nowrap">
                      {ev.quantity_delta > 0 ? `+${ev.quantity_delta}` : ev.quantity_delta}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs text-text-secondary">
          <span className="font-mono tabular-nums">
            {totalEvents === 0
              ? 'Showing 0 of 0 events'
              : `Showing ${eventStartIndex + 1}–${eventStartIndex + pagedEvents.length} of ${totalEvents} events (Page ${safeEventsPage} of ${totalEventPages})`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safeEventsPage <= 1}
              onClick={() => setEventsPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary font-semibold text-text-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safeEventsPage >= totalEventPages}
              onClick={() => setEventsPage((p) => Math.min(totalEventPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary font-semibold text-text-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
