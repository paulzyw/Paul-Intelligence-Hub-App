import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronDown,
  ChevronRight,
  Download,
  Filter,
  Network,
  RefreshCw,
  Search
} from 'lucide-react';
import type {
  FuimOrgUnitTreeRow,
  FuimOrgUsageRow,
  FuimOrganizationAnalyticsData
} from '../../services/fuimMonitoringService';
import { formatCompactNumber, formatCredits } from '../MonitoringFormatters';

export interface OrgTypeSplitSummary {
  enterpriseOrgs: number;
  enterpriseEvents: number;
  enterpriseUsers: number;
  enterpriseSeats: number;
  personalOrgs: number;
  personalEvents: number;
  personalUsers: number;
}

export interface OrgUnitTreeNode extends FuimOrgUnitTreeRow {
  children: OrgUnitTreeNode[];
}

export const computeOrgTypeSplit = (organizations: FuimOrgUsageRow[]): OrgTypeSplitSummary => {
  const summary: OrgTypeSplitSummary = {
    enterpriseOrgs: 0,
    enterpriseEvents: 0,
    enterpriseUsers: 0,
    enterpriseSeats: 0,
    personalOrgs: 0,
    personalEvents: 0,
    personalUsers: 0
  };

  for (const org of organizations || []) {
    const isEnterprise = String(org.org_type || '').toLowerCase() === 'enterprise';
    if (isEnterprise) {
      summary.enterpriseOrgs += 1;
      summary.enterpriseEvents += Number(org.total_events || 0);
      summary.enterpriseUsers += Number(org.active_using_users || 0);
      summary.enterpriseSeats += Number(org.purchased_licenses || 0);
    } else {
      summary.personalOrgs += 1;
      summary.personalEvents += Number(org.total_events || 0);
      summary.personalUsers += Number(org.active_using_users || 0);
    }
  }

  return summary;
};

export const buildOrgUnitHierarchyTree = (units: FuimOrgUnitTreeRow[]): OrgUnitTreeNode[] => {
  if (!Array.isArray(units) || units.length === 0) return [];
  const nodeMap = new Map<string, OrgUnitTreeNode>();
  for (const u of units) {
    nodeMap.set(u.unit_id, { ...u, children: [] });
  }

  const roots: OrgUnitTreeNode[] = [];
  for (const node of nodeMap.values()) {
    if (node.parent_unit_id && nodeMap.has(node.parent_unit_id)) {
      nodeMap.get(node.parent_unit_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (list: OrgUnitTreeNode[]) => {
    list.sort((a, b) => b.subtree_events - a.subtree_events || a.name.localeCompare(b.name));
    for (const item of list) {
      sortNodes(item.children);
    }
  };
  sortNodes(roots);

  return roots;
};

type OrgSortKey = 'total_events' | 'execute_events' | 'active_using_users' | 'features_used_count' | 'name';

interface FuimOrganizationAnalyticsTabProps {
  data: FuimOrganizationAnalyticsData | null;
  loading: boolean;
  selectedOrganizationId: string;
  selectedUnitId: string;
  onSelectOrgForTree: (organizationId: string) => void;
  onFilterToUnit: (organizationId: string, unitId: string) => void;
  onExportOrganizations: (format: 'csv' | 'json') => void;
  onRefresh: () => void;
}

const EMPTY_ORGANIZATIONS: FuimOrgUsageRow[] = [];
const EMPTY_UNITS: FuimOrgUnitTreeRow[] = [];

export const FuimOrganizationAnalyticsTab: React.FC<FuimOrganizationAnalyticsTabProps> = ({
  data,
  loading,
  selectedOrganizationId,
  selectedUnitId,
  onSelectOrgForTree,
  onFilterToUnit,
  onExportOrganizations,
  onRefresh
}) => {
  const [search, setSearch] = useState('');
  const [orgTypeFilter, setOrgTypeFilter] = useState<'all' | 'Enterprise' | 'Personal'>('all');
  const [sortBy, setSortBy] = useState<OrgSortKey>('total_events');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedUnitIds, setExpandedUnitIds] = useState<Set<string>>(() => new Set());

  const organizations = useMemo(
    () => (Array.isArray(data?.organizations) ? data.organizations : EMPTY_ORGANIZATIONS),
    [data?.organizations]
  );
  const units = useMemo(
    () => (Array.isArray(data?.organizational_units) ? data.organizational_units : EMPTY_UNITS),
    [data?.organizational_units]
  );

  const split = useMemo(() => computeOrgTypeSplit(organizations), [organizations]);
  const unitTree = useMemo(() => buildOrgUnitHierarchyTree(units), [units]);

  useEffect(() => {
    const nextIds = units.filter((u) => u.depth_from_root <= 1).map((u) => u.unit_id);
    setExpandedUnitIds((prev) => {
      if (prev.size === nextIds.length && nextIds.every((id) => prev.has(id))) {
        return prev;
      }
      return new Set(nextIds);
    });
  }, [units]);

  const filteredOrgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = organizations.filter((o) => {
      if (orgTypeFilter !== 'all' && o.org_type !== orgTypeFilter) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.plan_code.toLowerCase().includes(q) ||
        o.organization_id.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const cmp =
        sortBy === 'name'
          ? a.name.localeCompare(b.name)
          : Number(a[sortBy] || 0) - Number(b[sortBy] || 0);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [organizations, orgTypeFilter, search, sortBy, sortDir]);

  const selectedOrgRecord = useMemo(
    () => organizations.find((o) => o.organization_id === selectedOrganizationId) || null,
    [organizations, selectedOrganizationId]
  );

  const toggleSort = (key: OrgSortKey) => {
    if (sortBy === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const toggleExpandUnit = (unitId: string) => {
    setExpandedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  };

  const renderTreeNodes = (nodes: OrgUnitTreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isExpanded = expandedUnitIds.has(node.unit_id);
      const isSelectedUnit = selectedUnitId === node.unit_id;

      return (
        <div key={node.unit_id}>
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border/50 text-xs transition-colors ${
              isSelectedUnit ? 'bg-accent/12' : 'hover:bg-bg-primary/55'
            }`}
            style={{ paddingLeft: `${12 + depth * 20}px` }}
          >
            <div className="flex items-center gap-2 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggleExpandUnit(node.unit_id)}
                  aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
                  className="p-0.5 rounded text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
              ) : (
                <span className="w-4 inline-block text-center text-text-secondary/50">·</span>
              )}

              <div className="min-w-0">
                <div className="font-semibold text-text-primary truncate">
                  {node.name}
                  <span className="ml-2 text-[11px] font-mono text-text-secondary">
                    {node.unit_type} · L{node.depth_from_root} · {node.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums text-[11px]">
              <span className="text-text-secondary" title="Direct events inside this node">
                Direct: <strong className="text-text-primary">{node.direct_events.toLocaleString()}</strong>
              </span>
              <span className="text-text-secondary" title="Rolled up via organization_unit_closure">
                Subtree: <strong className="text-accent">{node.subtree_events.toLocaleString()}</strong>
              </span>
              <span className="text-text-secondary">
                Users: <strong className="text-text-primary">{node.subtree_active_users.toLocaleString()}</strong>
              </span>
              <button
                type="button"
                onClick={() => onFilterToUnit(selectedOrganizationId, node.unit_id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-sans font-semibold cursor-pointer ${
                  isSelectedUnit
                    ? 'border-accent bg-accent text-slate-950'
                    : 'border-border bg-bg-primary text-text-primary hover:border-accent'
                }`}
              >
                <Filter size={11} />
                <span>{isSelectedUnit ? 'Unit Active' : 'Filter Unit'}</span>
              </button>
            </div>
          </div>

          {hasChildren && isExpanded && renderTreeNodes(node.children, depth + 1)}
        </div>
      );
    });

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-2.5">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-xs text-text-secondary">
          Loading Enterprise &amp; Personal organization telemetry and UOAMS closure trees...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-3">
        <Building2 size={24} className="text-text-secondary mx-auto" />
        <p className="text-sm font-semibold text-text-primary">No Organization Analytics Loaded</p>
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

  return (
    <div className="space-y-4">
      {/* Enterprise vs Personal Split Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Enterprise Organizations</span>
            <span className="font-mono text-accent">{split.enterpriseOrgs} workspaces</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
            {formatCompactNumber(split.enterpriseEvents)} events
          </div>
          <div className="text-[11px] font-mono text-text-secondary">
            {split.enterpriseUsers.toLocaleString()} active users · {split.enterpriseSeats.toLocaleString()} purchased licenses
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Personal Workspaces</span>
            <span className="font-mono text-text-secondary">{split.personalOrgs} workspaces</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
            {formatCompactNumber(split.personalEvents)} events
          </div>
          <div className="text-[11px] font-mono text-text-secondary">
            {split.personalUsers.toLocaleString()} active individual users
          </div>
        </div>
      </div>

      {/* Organization Directory */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                placeholder="Search organization name, plan, or ID..."
                aria-label="Search organizations"
                className="w-full rounded-lg border border-border bg-bg-primary pl-8 pr-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <select
              value={orgTypeFilter}
              onChange={(e) => setOrgTypeFilter(e.target.value as 'all' | 'Enterprise' | 'Personal')}
              aria-label="Filter organization type"
              className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="all">All Org Types ({organizations.length})</option>
              <option value="Enterprise">Enterprise Only ({split.enterpriseOrgs})</option>
              <option value="Personal">Personal Only ({split.personalOrgs})</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onExportOrganizations('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onExportOrganizations('json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
            >
              <Download size={13} />
              <span>JSON</span>
            </button>
          </div>
        </div>

        <div className="max-h-[420px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
          <table className="w-full text-left border-collapse text-xs min-w-[920px]">
            <thead className="sticky top-0 z-10 bg-bg-surface border-b border-border text-text-secondary">
              <tr>
                <th className="py-2.5 pr-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer"
                  >
                    <span>Organization</span>
                    {sortBy === 'name' && (sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                  </button>
                </th>
                <th className="py-2.5 pr-3 font-semibold">Type · Plan</th>
                <th className="py-2.5 pr-3 font-semibold text-right">Seats / Active</th>
                <th className="py-2.5 pr-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('total_events')}
                    className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                  >
                    <span>Total Events</span>
                    {sortBy === 'total_events' && (sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                  </button>
                </th>
                <th className="py-2.5 pr-3 font-semibold text-right">Executes / Denied</th>
                <th className="py-2.5 pr-3 font-semibold text-right">Features Used</th>
                <th className="py-2.5 pr-3 font-semibold text-right">AI Credits</th>
                <th className="py-2.5 font-semibold text-right">Org Unit Tree</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredOrgs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-text-secondary">
                    No organizations match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredOrgs.map((org) => {
                  const isSelected = selectedOrganizationId === org.organization_id;
                  return (
                    <tr
                      key={org.organization_id}
                      onClick={() => onSelectOrgForTree(org.organization_id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-accent/10' : 'hover:bg-bg-primary/60'
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-text-primary">{org.name}</div>
                        <div className="text-[11px] font-mono text-text-secondary">
                          {org.status} · {org.organization_id.slice(0, 8)}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-text-secondary">
                        <span className={org.org_type === 'Enterprise' ? 'text-accent font-semibold' : ''}>
                          {org.org_type}
                        </span>{' '}
                        · {org.plan_code}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-primary whitespace-nowrap">
                        {org.active_using_users}/{org.active_members} ({org.purchased_licenses} seats)
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-text-primary">
                        {org.total_events.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                        {org.execute_events.toLocaleString()} /{' '}
                        <span className={org.denied_events > 0 ? 'text-amber-400 font-semibold' : ''}>
                          {org.denied_events.toLocaleString()}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-primary">
                        {org.features_used_count}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-secondary">
                        {formatCredits(org.total_ai_credits)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectOrgForTree(org.organization_id);
                          }}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                            isSelected
                              ? 'border-accent bg-accent text-slate-950'
                              : 'border-border bg-bg-primary text-text-primary hover:border-accent'
                          }`}
                        >
                          {isSelected ? 'Tree Loaded' : 'Inspect Units'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collapsible UOAMS Organizational Unit Hierarchy Tree */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Network size={16} className="text-accent shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Organizational Unit Hierarchy Drill-Down (UOAMS Closure Rollup)
              </h3>
              <p className="text-xs text-text-secondary">
                {selectedOrgRecord
                  ? `${selectedOrgRecord.name} (${selectedOrgRecord.org_type}) · Subtree counts roll up descendants via organization_unit_closure`
                  : 'Select an Enterprise organization above to inspect sub-unit usage hierarchy'}
              </p>
            </div>
          </div>

          {units.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setExpandedUnitIds(new Set(units.map((u) => u.unit_id)))}
                className="px-2.5 py-1 rounded-md border border-border bg-bg-primary text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={() => setExpandedUnitIds(new Set())}
                className="px-2.5 py-1 rounded-md border border-border bg-bg-primary text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Collapse All
              </button>
            </div>
          )}
        </div>

        {!selectedOrganizationId ? (
          <div className="rounded-lg border border-border/60 bg-bg-primary/40 py-8 text-center text-xs text-text-secondary">
            Click any row in the Organization Directory above to load its Organizational Unit tree.
          </div>
        ) : unitTree.length === 0 ? (
          <div className="rounded-lg border border-border/60 bg-bg-primary/40 py-8 text-center text-xs text-text-secondary">
            No sub-units defined for this workspace (all activity rolls directly to the root organization).
          </div>
        ) : (
          <div className="max-h-[360px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral border border-border/70 rounded-xl">
            <div className="min-w-[660px]">{renderTreeNodes(unitTree)}</div>
          </div>
        )}
      </div>
    </div>
  );
};
