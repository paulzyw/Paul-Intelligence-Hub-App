import React, { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import type {
  VEBusinessSector,
  VERevenueMotionCategory,
  VESolutionDomain
} from '../config/types';

export interface CustomerSegmentSelectorProps {
  sectors: VEBusinessSector[];
  primarySegmentId: string;
  secondarySegmentIds: string[];
  onChangePrimary: (segmentId: string) => void;
  onChangeSecondary: (segmentIds: string[]) => void;
  disabled?: boolean;
}

export const CustomerSegmentSelector: React.FC<CustomerSegmentSelectorProps> = ({
  sectors,
  primarySegmentId,
  secondarySegmentIds,
  onChangePrimary,
  onChangeSecondary,
  disabled = false
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSectorId, setSelectedSectorId] = useState<string>(() => {
    for (const sector of sectors) {
      if (sector.segments.some((s) => s.id === primarySegmentId)) {
        return sector.id;
      }
    }
    return sectors[0]?.id || '';
  });

  const flatSegments = useMemo(
    () =>
      sectors.flatMap((sector) =>
        sector.segments.map((seg) => ({
          sectorId: sector.id,
          sectorName: sector.name,
          segment: seg
        }))
      ),
    [sectors]
  );

  const selectedEntry = useMemo(
    () => flatSegments.find((x) => x.segment.id === primarySegmentId) || null,
    [flatSegments, primarySegmentId]
  );

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    return flatSegments.filter(
      (item) =>
        item.segment.name.toLowerCase().includes(q) ||
        item.segment.description.toLowerCase().includes(q) ||
        item.sectorName.toLowerCase().includes(q)
    );
  }, [flatSegments, searchQuery]);

  const activeSector = useMemo(
    () => sectors.find((s) => s.id === selectedSectorId) || sectors[0] || null,
    [sectors, selectedSectorId]
  );

  const toggleSecondarySegment = (segId: string) => {
    if (disabled || segId === primarySegmentId) return;
    if (secondarySegmentIds.includes(segId)) {
      onChangeSecondary(secondarySegmentIds.filter((id) => id !== segId));
    } else if (secondarySegmentIds.length < 5) {
      onChangeSecondary([...secondarySegmentIds, segId]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/70">
        <div>
          <p className="text-xs font-semibold text-text-primary">
            Primary Selection:{' '}
            <span className="text-accent">
              {selectedEntry
                ? `${selectedEntry.sectorName} / ${selectedEntry.segment.name}`
                : 'Not Yet Determined'}
            </span>
          </p>
          <p className="text-[11px] text-text-secondary">
            Represents the customer&apos;s operating business segment (distinct from your solution category).
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || primarySegmentId === 'not_yet_determined'}
          onClick={() => onChangePrimary('not_yet_determined')}
          className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-medium text-text-secondary hover:text-text-primary disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Set Not Yet Determined
        </button>
      </div>

      <div className="relative">
        <Search className="h-3.5 w-3.5 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          disabled={disabled}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search 12 sectors and 80 customer business segments..."
          className="w-full pl-9 pr-8 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:border-accent"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary"
            aria-label="Clear segment search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {filteredMatches ? (
        <div className="max-h-64 overflow-y-auto custom-scrollbar-vertical rounded-xl border border-border divide-y divide-border bg-bg-primary/40">
          {filteredMatches.length === 0 ? (
            <div className="p-4 text-xs text-text-secondary text-center">
              No business segments match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredMatches.map(({ sectorId, sectorName, segment }) => {
              const isPrimary = primarySegmentId === segment.id;
              return (
                <button
                  key={segment.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChangePrimary(segment.id);
                    setSelectedSectorId(sectorId);
                    if (secondarySegmentIds.includes(segment.id)) {
                      onChangeSecondary(secondarySegmentIds.filter((x) => x !== segment.id));
                    }
                  }}
                  className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                    isPrimary ? 'bg-accent/10' : 'hover:bg-bg-surface'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-text-secondary">
                      {sectorName}
                    </div>
                    <div className="text-xs font-semibold text-text-primary">
                      {segment.name}
                    </div>
                    <div className="text-[11px] text-text-secondary line-clamp-2 mt-0.5">
                      {segment.description}
                    </div>
                  </div>
                  {isPrimary && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent shrink-0 mt-0.5">
                      <Check className="h-3.5 w-3.5" />
                      Primary
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 max-h-64 overflow-y-auto custom-scrollbar-vertical rounded-xl border border-border divide-y divide-border bg-bg-primary/40">
            {sectors.map((sector) => {
              const active = activeSector?.id === sector.id;
              return (
                <button
                  key={sector.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedSectorId(sector.id)}
                  className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    active
                      ? 'bg-accent/10 text-text-primary font-semibold'
                      : 'text-text-secondary hover:bg-bg-surface hover:text-text-primary'
                  }`}
                >
                  <span className="truncate">{sector.name}</span>
                  <span className="text-[10px] font-mono tabular-nums opacity-75 shrink-0">
                    {sector.segments.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="md:col-span-7 max-h-64 overflow-y-auto custom-scrollbar-vertical rounded-xl border border-border divide-y divide-border bg-bg-primary/40">
            {activeSector?.segments.map((segment) => {
              const isPrimary = primarySegmentId === segment.id;
              const isSecondary = secondarySegmentIds.includes(segment.id);
              return (
                <div
                  key={segment.id}
                  className={`px-3.5 py-2.5 flex items-start justify-between gap-3 ${
                    isPrimary ? 'bg-accent/10' : 'hover:bg-bg-surface/80'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      onChangePrimary(segment.id);
                      if (isSecondary) {
                        onChangeSecondary(secondarySegmentIds.filter((x) => x !== segment.id));
                      }
                    }}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                      <span>{segment.name}</span>
                      {isPrimary && <Check className="h-3.5 w-3.5 text-accent shrink-0" />}
                    </div>
                    <p className="text-[11px] text-text-secondary mt-0.5 line-clamp-2">
                      {segment.description}
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={disabled || isPrimary}
                    onClick={() => toggleSecondarySegment(segment.id)}
                    className={`px-2 py-1 rounded-md border text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                      isSecondary
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-border bg-bg-surface text-text-secondary hover:text-text-primary'
                    }`}
                    title="Add or remove as secondary business segment"
                  >
                    {isSecondary ? 'Secondary ✓' : '+ Secondary'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {secondarySegmentIds.length > 0 && (
        <div className="flex items-center flex-wrap gap-2 pt-1">
          <span className="text-[11px] font-medium text-text-secondary">
            Secondary Segments ({secondarySegmentIds.length}):
          </span>
          {secondarySegmentIds.map((id) => {
            const match = flatSegments.find((x) => x.segment.id === id);
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => toggleSecondarySegment(id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border bg-bg-primary text-[11px] text-text-primary hover:border-rose-500/40 cursor-pointer"
              >
                <span>{match?.segment.name || id}</span>
                <X className="h-3 w-3 text-text-secondary" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export interface RevenueMotionSelectorProps {
  solutionEngagementMotions: VERevenueMotionCategory[];
  customerGrowthMotions: VERevenueMotionCategory[];
  semId: string;
  cgmId: string;
  onChangeSem: (id: string) => void;
  onChangeCgm: (id: string) => void;
  disabled?: boolean;
}

export const RevenueMotionSelector: React.FC<RevenueMotionSelectorProps> = ({
  solutionEngagementMotions,
  customerGrowthMotions,
  semId,
  cgmId,
  onChangeSem,
  onChangeCgm,
  disabled = false
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-xl border border-border bg-bg-primary/40 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Dimension A · Solution Engagement Motion
            </h4>
            <p className="text-[11px] text-text-secondary">
              Defines what commercial model &amp; solution type is being sold.
            </p>
          </div>
          <button
            type="button"
            disabled={disabled || semId === 'not_yet_determined'}
            onClick={() => onChangeSem('not_yet_determined')}
            className="px-2.5 py-1 rounded-md border border-border bg-bg-surface text-[11px] text-text-secondary hover:text-text-primary disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          {solutionEngagementMotions.map((motion) => {
            const active = semId === motion.id;
            return (
              <button
                key={motion.id}
                type="button"
                disabled={disabled}
                onClick={() => onChangeSem(motion.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'border-accent bg-accent/10'
                    : 'border-border bg-bg-surface hover:border-text-secondary/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-text-primary">
                    {motion.name}
                  </span>
                  {active && <Check className="h-3.5 w-3.5 text-accent shrink-0" />}
                </div>
                <p className="text-[11px] text-text-secondary mt-0.5 line-clamp-2">
                  {motion.definition}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-bg-primary/40 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Dimension B · Customer Growth Motion
            </h4>
            <p className="text-[11px] text-text-secondary">
              Defines the commercial objective &amp; customer relationship context.
            </p>
          </div>
          <button
            type="button"
            disabled={disabled || cgmId === 'not_yet_determined'}
            onClick={() => onChangeCgm('not_yet_determined')}
            className="px-2.5 py-1 rounded-md border border-border bg-bg-surface text-[11px] text-text-secondary hover:text-text-primary disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          {customerGrowthMotions.map((motion) => {
            const active = cgmId === motion.id;
            return (
              <button
                key={motion.id}
                type="button"
                disabled={disabled}
                onClick={() => onChangeCgm(motion.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'border-accent bg-accent/10'
                    : 'border-border bg-bg-surface hover:border-text-secondary/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-text-primary">
                    {motion.name}
                  </span>
                  {active && <Check className="h-3.5 w-3.5 text-accent shrink-0" />}
                </div>
                <p className="text-[11px] text-text-secondary mt-0.5 line-clamp-2">
                  {motion.definition}
                </p>
                {Array.isArray(motion.subtypes) && motion.subtypes.length > 0 && (
                  <p className="text-[10px] font-mono text-text-secondary mt-1">
                    Subtypes:{' '}
                    {motion.subtypes
                      .map((st) => String(st.name || st.subtype_name || st.id || ''))
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export interface SolutionCategorySelectorProps {
  domains: VESolutionDomain[];
  primaryCategoryId: string;
  secondaryCategoryIds: string[];
  onChangePrimary: (categoryId: string) => void;
  onChangeSecondary: (categoryIds: string[]) => void;
  disabled?: boolean;
}

export const SolutionCategorySelector: React.FC<SolutionCategorySelectorProps> = ({
  domains,
  primaryCategoryId,
  secondaryCategoryIds,
  onChangePrimary,
  onChangeSecondary,
  disabled = false
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDomainId, setSelectedDomainId] = useState<string>(() => {
    for (const domain of domains) {
      if (domain.categories.some((c) => c.id === primaryCategoryId)) {
        return domain.id;
      }
    }
    return domains[0]?.id || '';
  });

  const flatCategories = useMemo(
    () =>
      domains.flatMap((domain) =>
        domain.categories.map((cat) => ({
          domainId: domain.id,
          domainName: domain.name,
          category: cat
        }))
      ),
    [domains]
  );

  const selectedEntry = useMemo(
    () => flatCategories.find((x) => x.category.id === primaryCategoryId) || null,
    [flatCategories, primaryCategoryId]
  );

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    return flatCategories.filter(
      (item) =>
        item.category.name.toLowerCase().includes(q) ||
        item.category.description.toLowerCase().includes(q) ||
        item.domainName.toLowerCase().includes(q)
    );
  }, [flatCategories, searchQuery]);

  const activeDomain = useMemo(
    () => domains.find((d) => d.id === selectedDomainId) || domains[0] || null,
    [domains, selectedDomainId]
  );

  const toggleSecondaryCategory = (catId: string) => {
    if (disabled || catId === primaryCategoryId) return;
    if (secondaryCategoryIds.includes(catId)) {
      onChangeSecondary(secondaryCategoryIds.filter((id) => id !== catId));
    } else if (secondaryCategoryIds.length < 5) {
      onChangeSecondary([...secondaryCategoryIds, catId]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/70">
        <div>
          <p className="text-xs font-semibold text-text-primary">
            Primary Solution Category:{' '}
            <span className="text-accent">
              {selectedEntry
                ? `${selectedEntry.domainName} / ${selectedEntry.category.name}`
                : 'Not Yet Determined'}
            </span>
          </p>
          <p className="text-[11px] text-text-secondary">
            Identifies general solution domain intelligence (distinct from the customer&apos;s specific proposed product).
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || primaryCategoryId === 'not_yet_determined'}
          onClick={() => onChangePrimary('not_yet_determined')}
          className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-medium text-text-secondary hover:text-text-primary disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Set Not Yet Determined
        </button>
      </div>

      <div className="relative">
        <Search className="h-3.5 w-3.5 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          disabled={disabled}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search 15 solution domains and 66 solution categories..."
          className="w-full pl-9 pr-8 py-2 rounded-xl border border-border bg-bg-primary text-xs text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:border-accent"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary"
            aria-label="Clear category search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {filteredMatches ? (
        <div className="max-h-64 overflow-y-auto custom-scrollbar-vertical rounded-xl border border-border divide-y divide-border bg-bg-primary/40">
          {filteredMatches.length === 0 ? (
            <div className="p-4 text-xs text-text-secondary text-center">
              No solution categories match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredMatches.map(({ domainId, domainName, category }) => {
              const isPrimary = primaryCategoryId === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChangePrimary(category.id);
                    setSelectedDomainId(domainId);
                    if (secondaryCategoryIds.includes(category.id)) {
                      onChangeSecondary(secondaryCategoryIds.filter((x) => x !== category.id));
                    }
                  }}
                  className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                    isPrimary ? 'bg-accent/10' : 'hover:bg-bg-surface'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-text-secondary">
                      {domainName}
                    </div>
                    <div className="text-xs font-semibold text-text-primary">
                      {category.name}
                    </div>
                    <div className="text-[11px] text-text-secondary line-clamp-2 mt-0.5">
                      {category.description}
                    </div>
                  </div>
                  {isPrimary && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent shrink-0 mt-0.5">
                      <Check className="h-3.5 w-3.5" />
                      Primary
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 max-h-64 overflow-y-auto custom-scrollbar-vertical rounded-xl border border-border divide-y divide-border bg-bg-primary/40">
            {domains.map((domain) => {
              const active = activeDomain?.id === domain.id;
              return (
                <button
                  key={domain.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedDomainId(domain.id)}
                  className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    active
                      ? 'bg-accent/10 text-text-primary font-semibold'
                      : 'text-text-secondary hover:bg-bg-surface hover:text-text-primary'
                  }`}
                >
                  <span className="truncate">{domain.name}</span>
                  <span className="text-[10px] font-mono tabular-nums opacity-75 shrink-0">
                    {domain.categories.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="md:col-span-7 max-h-64 overflow-y-auto custom-scrollbar-vertical rounded-xl border border-border divide-y divide-border bg-bg-primary/40">
            {activeDomain?.categories.map((category) => {
              const isPrimary = primaryCategoryId === category.id;
              const isSecondary = secondaryCategoryIds.includes(category.id);
              return (
                <div
                  key={category.id}
                  className={`px-3.5 py-2.5 flex items-start justify-between gap-3 ${
                    isPrimary ? 'bg-accent/10' : 'hover:bg-bg-surface/80'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      onChangePrimary(category.id);
                      if (isSecondary) {
                        onChangeSecondary(secondaryCategoryIds.filter((x) => x !== category.id));
                      }
                    }}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                      <span>{category.name}</span>
                      {isPrimary && <Check className="h-3.5 w-3.5 text-accent shrink-0" />}
                    </div>
                    <p className="text-[11px] text-text-secondary mt-0.5 line-clamp-2">
                      {category.description}
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={disabled || isPrimary}
                    onClick={() => toggleSecondaryCategory(category.id)}
                    className={`px-2 py-1 rounded-md border text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                      isSecondary
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-border bg-bg-surface text-text-secondary hover:text-text-primary'
                    }`}
                    title="Add or remove as secondary solution category"
                  >
                    {isSecondary ? 'Secondary ✓' : '+ Secondary'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {secondaryCategoryIds.length > 0 && (
        <div className="flex items-center flex-wrap gap-2 pt-1">
          <span className="text-[11px] font-medium text-text-secondary">
            Secondary Categories ({secondaryCategoryIds.length}):
          </span>
          {secondaryCategoryIds.map((id) => {
            const match = flatCategories.find((x) => x.category.id === id);
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => toggleSecondaryCategory(id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border bg-bg-primary text-[11px] text-text-primary hover:border-rose-500/40 cursor-pointer"
              >
                <span>{match?.category.name || id}</span>
                <X className="h-3 w-3 text-text-secondary" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
