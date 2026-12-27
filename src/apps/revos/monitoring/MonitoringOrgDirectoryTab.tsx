import React from 'react';
import { ArrowRight, RefreshCw, Search } from 'lucide-react';
import type { OrgUsageDirectoryData } from '../services/entitlementMonitoringService';
import { formatBytes, formatCredits, getRiskMeta } from './MonitoringFormatters';

interface MonitoringOrgDirectoryTabProps {
  data: OrgUsageDirectoryData | null;
  loading: boolean;
  search: string;
  orgType: string;
  riskLevel: string;
  sortBy: string;
  page: number;
  onChangeQuery: (next: {
    search?: string;
    org_type?: string;
    risk_level?: string;
    sort_by?: string;
    page?: number;
  }) => void;
  onRefresh: () => void;
  onInspectOrg: (organizationId: string) => void;
}

export const MonitoringOrgDirectoryTab: React.FC<MonitoringOrgDirectoryTabProps> = ({
  data,
  loading,
  search,
  orgType,
  riskLevel,
  sortBy,
  page,
  onChangeQuery,
  onRefresh,
  onInspectOrg
}) => {
  const total = data?.total || 0;
  const pageSize = data?.page_size || 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      {/* Filter & Summary Strip */}
      <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
              <input
                type="text"
                value={search}
                onChange={(e) => onChangeQuery({ search: e.target.value, page: 1 })}
                placeholder="Search organization, owner email, or plan..."
                className="w-full rounded-lg border border-border bg-bg-primary pl-8 pr-3 py-1.5 text-xs text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
              />
            </div>

            <select
              value={orgType}
              onChange={(e) => onChangeQuery({ org_type: e.target.value, page: 1 })}
              className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="all">All Org Types</option>
              <option value="Enterprise">Enterprise</option>
              <option value="Personal">Personal</option>
            </select>

            <select
              value={riskLevel}
              onChange={(e) => onChangeQuery({ risk_level: e.target.value, page: 1 })}
              className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="all">All Risk Bands</option>
              <option value="healthy">Nominal (&lt;80%)</option>
              <option value="warning">Warning (&ge;80%)</option>
              <option value="critical">Critical (&ge;90%)</option>
              <option value="exhausted">At Cap (100%+)</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => onChangeQuery({ sort_by: e.target.value, page: 1 })}
              className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="ai_pct">Sort: AI Utilization %</option>
              <option value="credits_used">Sort: Credits Consumed</option>
              <option value="storage_bytes">Sort: Storage Footprint</option>
              <option value="expires_at">Sort: Expiration Date</option>
              <option value="name">Sort: Organization Name</option>
            </select>
          </div>

          {data?.summary && (
            <div className="text-xs font-mono tabular-nums text-text-secondary">
              {data.summary.total_orgs} orgs · {data.summary.enterprise_count} Enterprise ·{' '}
              {data.summary.personal_count} Personal ·{' '}
              <span className={data.summary.warning_or_higher > 0 ? 'text-amber-500' : 'text-emerald-500'}>
                {data.summary.warning_or_higher} flagged
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Directory Table */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
        {loading && !data ? (
          <div className="py-10 text-center space-y-2">
            <RefreshCw size={20} className="animate-spin text-accent mx-auto" />
            <p className="text-xs text-text-secondary">Loading organization entitlement telemetry...</p>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-semibold text-text-primary">No Matching Organizations</p>
            <p className="text-xs text-text-secondary">
              Adjust your search or risk filters, or click Refresh to synchronize.
            </p>
            <button
              type="button"
              onClick={onRefresh}
              className="px-3.5 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Refresh
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-text-secondary text-left">
                    <th className="py-2 pr-3 font-semibold">Organization</th>
                    <th className="py-2 px-3 font-semibold">Plan & Seats</th>
                    <th className="py-2 px-3 font-semibold text-right">AI Credits</th>
                    <th className="py-2 px-3 font-semibold text-right">GTMOS</th>
                    <th className="py-2 px-3 font-semibold text-right">Leads</th>
                    <th className="py-2 px-3 font-semibold text-right">Pipe</th>
                    <th className="py-2 px-3 font-semibold text-right">VE</th>
                    <th className="py-2 px-3 font-semibold text-right">Storage</th>
                    <th className="py-2 px-3 font-semibold text-right">Validity / Ret.</th>
                    <th className="py-2 pl-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {data.items.map((org) => {
                    const aiMeta = getRiskMeta(org.ai_credit_band);
                    const overallMeta = getRiskMeta(org.highest_risk_band);
                    return (
                      <tr
                        key={org.organization_id}
                        onClick={() => onInspectOrg(org.organization_id)}
                        className="hover:bg-bg-primary/60 cursor-pointer transition-colors"
                      >
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-text-primary truncate max-w-[190px]">{org.name}</div>
                          <div className="text-[11px] text-text-secondary truncate max-w-[190px]">
                            {org.org_type} · {org.owner_email || org.owner_name}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-text-primary font-medium">{org.plan_name}</div>
                          <div className="text-[11px] font-mono tabular-nums text-text-secondary">
                            {org.active_seats_allocated}/{org.purchased_licenses} seats ·{' '}
                            <span className={overallMeta.textClass}>{org.status}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-text-primary">
                            {formatCredits(org.ai_credits_used)} / {formatCredits(org.ai_credit_pool)}
                          </div>
                          <div className={`text-[11px] ${aiMeta.textClass}`}>{org.ai_credit_pct.toFixed(1)}%</div>
                        </td>
                        {[org.gtmos, org.leads, org.pipeline, org.ve].map((g, i) => {
                          const gm = getRiskMeta(g.band);
                          return (
                            <td
                              key={i}
                              className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                                g.pct >= 80 ? gm.textClass : 'text-text-secondary'
                              }`}
                            >
                              {g.used}/{g.limit}
                            </td>
                          );
                        })}
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {formatBytes(org.storage_total_bytes)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-text-primary">{org.expires_at || 'Indefinite'}</div>
                          <div className="text-[11px] text-text-secondary">{org.retention_days}d ret.</div>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectOrg(org.organization_id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-bg-primary text-xs font-semibold text-accent hover:border-accent cursor-pointer"
                          >
                            <span>Inspect</span>
                            <ArrowRight size={12} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs text-text-secondary">
              <span className="font-mono tabular-nums">
                Showing {data.items.length} of {total} organizations (Page {page} of {totalPages})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => onChangeQuery({ page: Math.max(1, page - 1) })}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary font-semibold text-text-primary disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => onChangeQuery({ page: Math.min(totalPages, page + 1) })}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary font-semibold text-text-primary disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
