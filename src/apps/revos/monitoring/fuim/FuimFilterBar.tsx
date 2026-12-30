import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, RotateCcw, Search, Shield } from 'lucide-react';
import { MonitoringDateRangePicker, getPtDateOffsetStr } from '../MonitoringDateRangePicker';
import type {
  FuimDateRange,
  FuimFeatureCatalogItem,
  FuimFilterMetadataData,
  FuimOrganizationalUnitOption,
  FuimRoleCatalogOption
} from '../../services/fuimMonitoringService';

export interface FuimFilterState {
  dateRange: FuimDateRange;
  startDate: string;
  endDate: string;
  organizationId: string;
  organizationalUnitId: string;
  role: string;
  category: string;
  featureId: string;
  search: string;
  includeInternal: boolean;
}

export const DEFAULT_FUIM_FILTER_STATE = (): FuimFilterState => ({
  dateRange: '30d',
  startDate: getPtDateOffsetStr(-29),
  endDate: getPtDateOffsetStr(0),
  organizationId: '',
  organizationalUnitId: '',
  role: '',
  category: '',
  featureId: '',
  search: '',
  includeInternal: false
});

export interface HierarchicalUnitOption {
  unit: FuimOrganizationalUnitOption;
  depth: number;
  label: string;
}

const FALLBACK_ROLES: FuimRoleCatalogOption[] = [
  { role: 'free_user', label: 'Free User', is_internal: false },
  { role: 'paid_user', label: 'Paid User', is_internal: false },
  { role: 'super_paid_user', label: 'Super Paid User', is_internal: false },
  { role: 'enterprise_user', label: 'Enterprise User', is_internal: false },
  { role: 'strategic_partner', label: 'Strategic Partner', is_internal: true },
  { role: 'revos_admin', label: 'RevOS Admin', is_internal: true },
  { role: 'super_admin', label: 'Super Admin', is_internal: true }
];

export const filterVisibleFuimRoles = (
  roles: FuimRoleCatalogOption[] | undefined,
  includeInternal: boolean
): FuimRoleCatalogOption[] => {
  const source = roles && roles.length > 0 ? roles : FALLBACK_ROLES;
  return includeInternal ? source : source.filter((r) => !r.is_internal);
};

export const filterVisibleFuimFeatures = (
  features: FuimFeatureCatalogItem[] | undefined,
  options: { includeInternal: boolean; category?: string }
): FuimFeatureCatalogItem[] => {
  const list = Array.isArray(features) ? features : [];
  const cleanCat = String(options.category || '').trim();
  return list.filter((f) => {
    if (!options.includeInternal && f.is_internal_feature) return false;
    if (cleanCat && f.category !== cleanCat) return false;
    return true;
  });
};

export const buildHierarchicalUnitOptions = (
  units: FuimOrganizationalUnitOption[] | undefined,
  organizationId: string
): HierarchicalUnitOption[] => {
  if (!organizationId || !Array.isArray(units) || units.length === 0) return [];
  const scoped = units.filter((u) => u.organization_id === organizationId);
  if (scoped.length === 0) return [];

  const byId = new Map<string, FuimOrganizationalUnitOption>();
  const childrenMap = new Map<string, FuimOrganizationalUnitOption[]>();
  const roots: FuimOrganizationalUnitOption[] = [];

  for (const unit of scoped) {
    byId.set(unit.id, unit);
  }

  for (const unit of scoped) {
    const parentId = unit.parent_unit_id;
    if (parentId && byId.has(parentId)) {
      const bucket = childrenMap.get(parentId) || [];
      bucket.push(unit);
      childrenMap.set(parentId, bucket);
    } else {
      roots.push(unit);
    }
  }

  const sortByName = (a: FuimOrganizationalUnitOption, b: FuimOrganizationalUnitOption) =>
    a.name.localeCompare(b.name);

  roots.sort(sortByName);
  for (const list of childrenMap.values()) {
    list.sort(sortByName);
  }

  const visited = new Set<string>();
  const result: HierarchicalUnitOption[] = [];

  const walk = (node: FuimOrganizationalUnitOption, depth: number) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const prefix = depth > 0 ? `${'— '.repeat(Math.min(depth, 4))}` : '';
    result.push({
      unit: node,
      depth,
      label: `${prefix}${node.name} (${node.unit_type})`
    });
    const children = childrenMap.get(node.id) || [];
    for (const child of children) {
      walk(child, depth + 1);
    }
  };

  for (const root of roots) {
    walk(root, 0);
  }

  return result;
};

export const hasActiveFuimFilters = (state: FuimFilterState): boolean =>
  Boolean(
    state.dateRange !== '30d' ||
      state.organizationId ||
      state.organizationalUnitId ||
      state.role ||
      state.category ||
      state.featureId ||
      state.search.trim() ||
      state.includeInternal
  );

export interface FuimFilterBarProps {
  value: FuimFilterState;
  metadata: FuimFilterMetadataData | null;
  metadataLoading?: boolean;
  onChange: (next: FuimFilterState) => void;
  showOrgUnitCascade?: boolean;
  showRoleFilter?: boolean;
  showFeatureFilters?: boolean;
  showSearch?: boolean;
  searchPlaceholder?: string;
}

export const FuimFilterBar: React.FC<FuimFilterBarProps> = ({
  value,
  metadata,
  metadataLoading = false,
  onChange,
  showOrgUnitCascade = true,
  showRoleFilter = true,
  showFeatureFilters = true,
  showSearch = false,
  searchPlaceholder = 'Search user, action, resource, or trace ID...'
}) => {
  const visibleRoles = useMemo(
    () => filterVisibleFuimRoles(metadata?.roles, value.includeInternal),
    [metadata?.roles, value.includeInternal]
  );

  const allScopedFeatures = useMemo(
    () =>
      filterVisibleFuimFeatures(metadata?.features, {
        includeInternal: value.includeInternal
      }),
    [metadata?.features, value.includeInternal]
  );

  const visibleCategories = useMemo(() => {
    const cats = new Set(allScopedFeatures.map((f) => f.category));
    return Array.from(cats).sort();
  }, [allScopedFeatures]);

  const visibleFeatures = useMemo(
    () =>
      filterVisibleFuimFeatures(metadata?.features, {
        includeInternal: value.includeInternal,
        category: value.category
      }),
    [metadata?.features, value.includeInternal, value.category]
  );

  const unitOptions = useMemo(
    () => buildHierarchicalUnitOptions(metadata?.organizational_units, value.organizationId),
    [metadata?.organizational_units, value.organizationId]
  );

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

  const selectedFeatureMeta = useMemo(
    () => visibleFeatures.find((f) => f.id === value.featureId) || null,
    [visibleFeatures, value.featureId]
  );

  const isDirty = hasActiveFuimFilters(value);

  const handleToggleIncludeInternal = () => {
    const nextInclude = !value.includeInternal;
    const allowedRoles = new Set(
      filterVisibleFuimRoles(metadata?.roles, nextInclude).map((r) => r.role)
    );
    const allowedFeatures = new Set(
      filterVisibleFuimFeatures(metadata?.features, { includeInternal: nextInclude }).map((f) => f.id)
    );
    const allowedCategories = new Set(
      filterVisibleFuimFeatures(metadata?.features, { includeInternal: nextInclude }).map(
        (f) => f.category
      )
    );

    onChange({
      ...value,
      includeInternal: nextInclude,
      role: value.role && !allowedRoles.has(value.role) ? '' : value.role,
      category: value.category && !allowedCategories.has(value.category) ? '' : value.category,
      featureId: value.featureId && !allowedFeatures.has(value.featureId) ? '' : value.featureId
    });
  };

  return (
    <div
      role="region"
      aria-label="Feature Usage Monitoring Filters"
      className="rounded-xl border border-border bg-bg-surface p-3.5 space-y-3"
    >
      {/* Row 1: Date Range Picker, Organization -> Unit Cascade, Internal Scope Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 overflow-x-auto custom-scrollbar-horizontal-neutral pb-0.5">
          <MonitoringDateRangePicker<FuimDateRange>
            allowTodayPreset
            align="left"
            dateRange={value.dateRange}
            startDate={value.startDate}
            endDate={value.endDate}
            onSelectPreset={(nextRange) => {
              onChange({
                ...value,
                dateRange: nextRange
              });
            }}
            onApplyCustomRange={(startDate, endDate) => {
              onChange({
                ...value,
                dateRange: 'custom',
                startDate,
                endDate
              });
            }}
          />

          {showOrgUnitCascade && (
            <>
              <select
                value={value.organizationId}
                onChange={(e) => {
                  onChange({
                    ...value,
                    organizationId: e.target.value,
                    organizationalUnitId: ''
                  });
                }}
                aria-label="Filter by Organization"
                className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent max-w-[230px]"
              >
                <option value="">All Organizations (Platform)</option>
                {(metadata?.organizations || []).map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} ({org.org_type})
                  </option>
                ))}
              </select>

              <select
                value={value.organizationalUnitId}
                disabled={!value.organizationId || unitOptions.length === 0}
                onChange={(e) =>
                  onChange({
                    ...value,
                    organizationalUnitId: e.target.value
                  })
                }
                aria-label="Filter by Organizational Unit"
                className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent max-w-[230px] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="">
                  {!value.organizationId
                    ? 'All Org Units (Select Org)'
                    : unitOptions.length === 0
                      ? metadataLoading
                        ? 'Loading Units...'
                        : 'No Sub-Units Defined'
                      : `All Units (${unitOptions.length})`}
                </option>
                {unitOptions.map((opt) => (
                  <option key={opt.unit.id} value={opt.unit.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        {/* Right Cluster: Include Internal / Admin Accounts Toggle + Reset */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={value.includeInternal}
            onClick={handleToggleIncludeInternal}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              value.includeInternal
                ? 'border-accent/60 bg-accent/15 text-accent'
                : 'border-border bg-bg-primary text-text-secondary hover:text-text-primary hover:border-accent/40'
            }`}
          >
            <Shield size={13} className="shrink-0" />
            <span>Admin:</span>
            <span className="font-semibold text-text-primary">
              {value.includeInternal ? 'On' : 'Off'}
            </span>
          </button>

          {isDirty && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_FUIM_FILTER_STATE())}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-medium text-text-secondary hover:text-text-primary hover:border-accent/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Role/Tier, Category -> Feature Cascade & Optional Search */}
      {(showRoleFilter || showFeatureFilters || showSearch) && (
        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-border/60">
          {showRoleFilter && (
            <select
              value={value.role}
              onChange={(e) => onChange({ ...value, role: e.target.value })}
              aria-label="Filter by Account Tier or Role"
              className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="">
                {value.includeInternal ? 'All Account Tiers (7)' : 'Customer Tiers (4)'}
              </option>
              {visibleRoles.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                  {r.is_internal ? ' (Internal)' : ''}
                </option>
              ))}
            </select>
          )}

          {showFeatureFilters && (
            <>
              <select
                value={value.category}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  const validFeature =
                    !nextCat ||
                    allScopedFeatures.some(
                      (f) => f.id === value.featureId && f.category === nextCat
                    );
                  onChange({
                    ...value,
                    category: nextCat,
                    featureId: validFeature ? value.featureId : ''
                  });
                }}
                aria-label="Filter by Feature Category"
                className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">All Feature Categories ({visibleCategories.length})</option>
                {visibleCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <div ref={featureMenuRef} className="relative">
                <button
                  type="button"
                  aria-label="Filter by RevOS Feature"
                  aria-haspopup="listbox"
                  aria-expanded={featureMenuOpen}
                  onClick={() => setFeatureMenuOpen((prev) => !prev)}
                  className="inline-flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary hover:border-accent/60 focus:outline-none focus:border-accent max-w-[290px] min-w-[180px] cursor-pointer"
                >
                  <span className="truncate">
                    {selectedFeatureMeta
                      ? `${selectedFeatureMeta.id} · ${selectedFeatureMeta.feature_name}`
                      : `All Features (${visibleFeatures.length})`}
                  </span>
                  <ChevronDown
                    size={13}
                    className={`shrink-0 text-text-secondary transition-transform ${featureMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {featureMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="RevOS Feature filter options"
                    className="absolute left-0 z-40 mt-1.5 w-[310px] max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-bg-surface shadow-xl overflow-hidden"
                  >
                    <div className="max-h-[260px] overflow-y-auto custom-scrollbar-vertical py-1">
                      <button
                        type="button"
                        role="option"
                        aria-selected={!value.featureId}
                        onClick={() => {
                          setFeatureMenuOpen(false);
                          onChange({ ...value, featureId: '' });
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          !value.featureId
                            ? 'bg-accent/15 text-accent font-semibold'
                            : 'text-text-primary hover:bg-bg-primary'
                        }`}
                      >
                        <span className="truncate">All Features ({visibleFeatures.length})</span>
                        {!value.featureId && <Check size={13} className="shrink-0" />}
                      </button>

                      {visibleFeatures.map((feat) => {
                        const isSelected = value.featureId === feat.id;
                        return (
                          <button
                            key={feat.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setFeatureMenuOpen(false);
                              onChange({ ...value, featureId: feat.id });
                            }}
                            className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-accent/15 text-accent font-semibold'
                                : 'text-text-primary hover:bg-bg-primary'
                            }`}
                          >
                            <span className="truncate">
                              <span
                                className={`font-mono mr-1.5 ${
                                  isSelected ? 'text-accent' : 'text-text-secondary'
                                }`}
                              >
                                {feat.id}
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
            </>
          )}

          {showSearch && (
            <div className="relative flex-1 min-w-[220px] max-w-md ml-auto">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"
              />
              <input
                type="text"
                value={value.search}
                onChange={(e) => onChange({ ...value, search: e.target.value })}
                placeholder={searchPlaceholder}
                aria-label="Search FUIM telemetry"
                className="w-full rounded-lg border border-border bg-bg-primary pl-8 pr-3 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:border-accent"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
