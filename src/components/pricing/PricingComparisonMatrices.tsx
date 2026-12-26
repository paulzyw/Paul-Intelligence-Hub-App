import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Info, Minus, Search } from 'lucide-react';
import { cn } from '../../lib/utils';
import type {
  PublicFeatureCategory,
  PublicPlanCode,
  PublicPricingPlan,
  PublicUsageEntitlement
} from '../../services/publicPricingService';

interface PricingComparisonMatricesProps {
  plans: PublicPricingPlan[];
  categories: PublicFeatureCategory[];
  entitlements: PublicUsageEntitlement[];
  freeValidityDays: number;
}

const PLAN_COLUMN_ORDER: PublicPlanCode[] = [
  'FREE',
  'PAID',
  'SUPER_PAID',
  'ENTERPRISE'
];

export function PricingComparisonMatrices({
  plans,
  categories,
  entitlements,
  freeValidityDays
}: PricingComparisonMatricesProps) {
  const orderedPlans = useMemo(() => {
    const byCode = new Map(plans.map((p) => [p.plan_code, p]));
    return PLAN_COLUMN_ORDER.map((code) => byCode.get(code)).filter(
      (p): p is PublicPricingPlan => Boolean(p)
    );
  }, [plans]);

  const sortedCategories = useMemo(
    () =>
      [...categories]
        .sort((a, b) => a.display_order - b.display_order)
        .map((cat) => ({
          ...cat,
          features: [...cat.features].sort((a, b) => a.display_order - b.display_order)
        })),
    [categories]
  );

  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [expandedFeatureId, setExpandedFeatureId] = useState<string | null>(null);
  const [featureQuery, setFeatureQuery] = useState('');
  const [mobileSelectedPlan, setMobileSelectedPlan] = useState<PublicPlanCode>('PAID');
  const [showAiCreditExplanation, setShowAiCreditExplanation] = useState(false);

  const toggleCategory = (categoryCode: string) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [categoryCode]: !prev[categoryCode]
    }));
  };

  const setAllCategoriesExpanded = (expand: boolean) => {
    const next: Record<string, boolean> = {};
    for (const cat of sortedCategories) {
      next[cat.category_code] = !expand;
    }
    setCollapsedCategories(next);
  };

  const filteredCategories = useMemo(() => {
    const q = featureQuery.trim().toLowerCase();
    if (!q) return sortedCategories;
    return sortedCategories
      .map((cat) => ({
        ...cat,
        features: cat.features.filter(
          (f) =>
            f.display_name.toLowerCase().includes(q) ||
            (f.short_description && f.short_description.toLowerCase().includes(q)) ||
            (f.detailed_description && f.detailed_description.toLowerCase().includes(q)) ||
            cat.category_name.toLowerCase().includes(q)
        )
      }))
      .filter((cat) => cat.features.length > 0);
  }, [sortedCategories, featureQuery]);

  const sortedEntitlements = useMemo(
    () => [...entitlements].sort((a, b) => a.display_order - b.display_order),
    [entitlements]
  );

  const totalFeatureCount = useMemo(
    () => sortedCategories.reduce((acc, c) => acc + c.features.length, 0),
    [sortedCategories]
  );

  return (
    <div className="space-y-12" id="comparison">
      {/* SECTION A: Quantitative Usage Entitlements Matrix */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
              Usage Quotas &amp; Entitlements
            </h2>
            <p className="text-sm text-text-secondary max-w-2xl">
              Monthly and workspace limits across plans. Enterprise entitlements with linear per-seat scaling grow dynamically with purchased seat licenses.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAiCreditExplanation((v) => !v)}
            aria-expanded={showAiCreditExplanation}
            className="inline-flex items-center gap-2 self-start md:self-auto rounded-xl border border-border bg-bg-surface px-3.5 py-2 text-xs font-medium text-text-primary hover:border-accent transition-colors cursor-pointer"
          >
            <Info className="w-4 h-4 text-accent" />
            <span>How Monthly AI Credits Work</span>
          </button>
        </div>

        {showAiCreditExplanation && (
          <div className="rounded-xl border border-border bg-bg-surface p-4 text-xs sm:text-sm text-text-secondary leading-relaxed">
            Monthly AI Credits reset each calendar month in Pacific Time (America/Los_Angeles). Individual tiers receive their per-account monthly allocation, while Enterprise workspaces pool their per-seat credit allocation across licensed seats. Free accounts remain active for a {freeValidityDays}-day introductory evaluation window; separate post-expiration data retention controls preserve data recovery windows after expiration.
          </div>
        )}

        {/* Desktop & Tablet Usage Table */}
        <div className="hidden md:block rounded-2xl border border-border bg-bg-surface shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-bg-primary/70">
                  <th className="w-[40%] px-6 py-4 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                    Entitlement &amp; Metering Basis
                  </th>
                  {orderedPlans.map((plan) => (
                    <th
                      key={plan.plan_code}
                      scope="col"
                      className={cn(
                        'w-[15%] px-4 py-4 text-center text-sm font-bold',
                        plan.highlighted ? 'text-accent' : 'text-text-primary'
                      )}
                    >
                      {plan.display_name}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-border">
                {sortedEntitlements.map((ent) => (
                  <tr
                    key={ent.entitlement_id}
                    className="hover:bg-bg-primary/40 transition-colors"
                  >
                    <td className="px-6 py-4 align-top">
                      <div className="text-sm font-semibold text-text-primary">
                        {ent.display_name}
                      </div>
                      {ent.short_description && (
                        <div className="text-xs text-text-secondary mt-1 leading-snug">
                          {ent.short_description}
                        </div>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-secondary">
                        {ent.period_label && <span>Cycle: {ent.period_label}</span>}
                        {ent.enterprise_scaling_note && (
                          <span className="text-accent font-medium">
                            {ent.enterprise_scaling_note}
                          </span>
                        )}
                      </div>
                    </td>

                    {orderedPlans.map((plan) => {
                      const cell = ent.values?.[plan.plan_code];
                      return (
                        <td
                          key={plan.plan_code}
                          className={cn(
                            'px-4 py-4 text-center align-middle text-sm font-semibold tabular-nums',
                            plan.highlighted
                              ? 'text-text-primary bg-accent/[0.04]'
                              : 'text-text-primary'
                          )}
                        >
                          {cell?.display_value || '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Entitlements Cards */}
        <div className="md:hidden space-y-3">
          <div
            role="tablist"
            aria-label="Select plan to view usage quotas"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-bg-surface p-1.5"
          >
            {orderedPlans.map((plan) => {
              const active = mobileSelectedPlan === plan.plan_code;
              return (
                <button
                  key={plan.plan_code}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMobileSelectedPlan(plan.plan_code)}
                  className={cn(
                    'rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer text-center',
                    active
                      ? 'bg-accent text-slate-950'
                      : 'text-text-secondary hover:text-text-primary'
                  )}
                >
                  {plan.display_name}
                </button>
              );
            })}
          </div>

          {sortedEntitlements.map((ent) => {
            const cell = ent.values?.[mobileSelectedPlan];
            return (
              <div
                key={ent.entitlement_id}
                className="rounded-xl border border-border bg-bg-surface p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-text-primary">
                      {ent.display_name}
                    </div>
                    {ent.short_description && (
                      <p className="text-xs text-text-secondary mt-0.5 leading-snug">
                        {ent.short_description}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 text-right font-bold text-sm text-accent tabular-nums">
                    {cell?.display_value || '—'}
                  </div>
                </div>

                {(ent.period_label || ent.enterprise_scaling_note) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-secondary pt-1 border-t border-border">
                    {ent.period_label && <span>Cycle: {ent.period_label}</span>}
                    {mobileSelectedPlan === 'ENTERPRISE' &&
                      ent.enterprise_scaling_note && (
                        <span className="text-accent font-medium">
                          {ent.enterprise_scaling_note}
                        </span>
                      )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION B: Categorized Dynamic Feature Availability Matrix */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
              Feature Availability Comparison
            </h2>
            <p className="text-sm text-text-secondary max-w-2xl">
              Live customer-facing capabilities governed by the active pricing schedule and real-time RevOS feature matrix ({totalFeatureCount} capabilities across {sortedCategories.length} functional areas).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={featureQuery}
                onChange={(e) => setFeatureQuery(e.target.value)}
                placeholder="Filter features..."
                aria-label="Filter features in comparison matrix"
                className="w-48 sm:w-56 rounded-xl border border-border bg-bg-surface pl-9 pr-3 py-2 text-xs sm:text-sm text-text-primary placeholder:text-text-secondary focus:border-accent focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setAllCategoriesExpanded(true)}
              className="rounded-xl border border-border bg-bg-surface px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary hover:border-accent transition-colors cursor-pointer"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={() => setAllCategoriesExpanded(false)}
              className="rounded-xl border border-border bg-bg-surface px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary hover:border-accent transition-colors cursor-pointer"
            >
              Collapse All
            </button>
          </div>
        </div>

        {/* Desktop & Tablet Comparison Table */}
        <div className="hidden md:block rounded-2xl border border-border bg-bg-surface shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-bg-primary/70">
                  <th className="w-[40%] px-6 py-4 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                    Capability &amp; Category
                  </th>
                  {orderedPlans.map((plan) => (
                    <th
                      key={plan.plan_code}
                      scope="col"
                      className={cn(
                        'w-[15%] px-4 py-4 text-center text-sm font-bold',
                        plan.highlighted ? 'text-accent' : 'text-text-primary'
                      )}
                    >
                      <div>{plan.display_name}</div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-border">
                {filteredCategories.length === 0 ? (
                  <tr>
                    <td
                      colSpan={orderedPlans.length + 1}
                      className="px-6 py-10 text-center text-sm text-text-secondary"
                    >
                      No features matched "{featureQuery}".
                    </td>
                  </tr>
                ) : (
                  filteredCategories.map((category) => {
                    const isCollapsed = Boolean(
                      !featureQuery.trim() && collapsedCategories[category.category_code]
                    );

                    return (
                      <CategoryRowsBlock
                        key={category.category_code}
                        category={category}
                        orderedPlans={orderedPlans}
                        isCollapsed={isCollapsed}
                        onToggleCategory={() => toggleCategory(category.category_code)}
                        expandedFeatureId={expandedFeatureId}
                        onToggleFeatureDetail={(fid) =>
                          setExpandedFeatureId((prev) => (prev === fid ? null : fid))
                        }
                      />
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Single-Plan Selector View (avoids horizontal cramming) */}
        <div className="md:hidden space-y-4">
          <div
            role="tablist"
            aria-label="Select plan to view included features"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-bg-surface p-1.5"
          >
            {orderedPlans.map((plan) => {
              const active = mobileSelectedPlan === plan.plan_code;
              return (
                <button
                  key={plan.plan_code}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMobileSelectedPlan(plan.plan_code)}
                  className={cn(
                    'rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer text-center',
                    active
                      ? 'bg-accent text-slate-950'
                      : 'text-text-secondary hover:text-text-primary'
                  )}
                >
                  {plan.display_name}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {filteredCategories.map((category) => {
              const isCollapsed = Boolean(
                !featureQuery.trim() && collapsedCategories[category.category_code]
              );
              return (
                <div
                  key={category.category_code}
                  className="rounded-xl border border-border bg-bg-surface overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(category.category_code)}
                    className="w-full flex items-center justify-between gap-2 bg-bg-primary/60 px-4 py-3 text-left cursor-pointer"
                    aria-expanded={!isCollapsed}
                  >
                    <div>
                      <div className="text-sm font-bold text-text-primary">
                        {category.category_name}
                      </div>
                      {category.category_description && (
                        <div className="text-xs text-text-secondary mt-0.5">
                          {category.category_description}
                        </div>
                      )}
                    </div>
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-text-secondary shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-text-secondary shrink-0" />
                    )}
                  </button>

                  {!isCollapsed && (
                    <ul className="divide-y divide-border">
                      {category.features.map((feat) => {
                        const included = Boolean(feat.eligibility?.[mobileSelectedPlan]);
                        return (
                          <li
                            key={feat.feature_id}
                            className="flex items-start justify-between gap-3 px-4 py-3"
                          >
                            <div className="space-y-0.5">
                              <div className="text-sm font-medium text-text-primary">
                                {feat.display_name}
                              </div>
                              {(feat.short_description || feat.detailed_description) && (
                                <p className="text-xs text-text-secondary leading-snug">
                                  {feat.short_description || feat.detailed_description}
                                </p>
                              )}
                            </div>

                            <span className="shrink-0 pt-0.5">
                              {included ? (
                                <span
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                  aria-label="Included"
                                >
                                  <Check className="w-4 h-4" />
                                </span>
                              ) : (
                                <span
                                  className="inline-flex h-6 w-6 items-center justify-center text-text-secondary/50"
                                  aria-label="Not included"
                                >
                                  <Minus className="w-4 h-4" />
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

function CategoryRowsBlock({
  category,
  orderedPlans,
  isCollapsed,
  onToggleCategory,
  expandedFeatureId,
  onToggleFeatureDetail
}: {
  category: PublicFeatureCategory;
  orderedPlans: PublicPricingPlan[];
  isCollapsed: boolean;
  onToggleCategory: () => void;
  expandedFeatureId: string | null;
  onToggleFeatureDetail: (featureId: string) => void;
}) {
  return (
    <>
      <tr className="bg-bg-primary/45">
        <td colSpan={orderedPlans.length + 1} className="px-6 py-3">
          <button
            type="button"
            onClick={onToggleCategory}
            aria-expanded={!isCollapsed}
            className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
          >
            <div>
              <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                {category.category_name}
              </div>
              {category.category_description && (
                <div className="text-xs text-text-secondary mt-0.5">
                  {category.category_description}
                </div>
              )}
            </div>
            <div className="inline-flex items-center gap-2 text-xs text-text-secondary shrink-0">
              <span className="tabular-nums">{category.features.length}</span>
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </div>
          </button>
        </td>
      </tr>

      {!isCollapsed &&
        category.features.map((feature) => {
          const isDetailExpanded = expandedFeatureId === feature.feature_id;
          const hasExtraDetail = Boolean(feature.detailed_description);

          return (
            <tr
              key={feature.feature_id}
              className="hover:bg-bg-primary/30 transition-colors"
            >
              <td className="px-6 py-3.5 align-top">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-text-primary">
                      {feature.display_name}
                    </div>
                    {feature.short_description && (
                      <p className="text-xs text-text-secondary mt-0.5 leading-snug">
                        {feature.short_description}
                      </p>
                    )}
                    {isDetailExpanded && feature.detailed_description && (
                      <p className="mt-2 rounded-lg border border-border bg-bg-primary/60 p-2.5 text-xs text-text-secondary leading-relaxed">
                        {feature.detailed_description}
                      </p>
                    )}
                  </div>

                  {hasExtraDetail && (
                    <button
                      type="button"
                      onClick={() => onToggleFeatureDetail(feature.feature_id)}
                      aria-expanded={isDetailExpanded}
                      aria-label={`More details about ${feature.display_name}`}
                      className="shrink-0 rounded-md p-1 text-text-secondary hover:text-accent hover:bg-bg-primary transition-colors cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </td>

              {orderedPlans.map((plan) => {
                const included = Boolean(feature.eligibility?.[plan.plan_code]);
                return (
                  <td
                    key={plan.plan_code}
                    className={cn(
                      'px-4 py-3.5 text-center align-middle',
                      plan.highlighted && 'bg-accent/[0.04]'
                    )}
                  >
                    {included ? (
                      <span
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        title={`Included in ${plan.display_name}`}
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span className="sr-only">Included</span>
                      </span>
                    ) : (
                      <span
                        className="inline-flex h-6 w-6 items-center justify-center text-text-secondary/45"
                        title={`Not included in ${plan.display_name}`}
                      >
                        <Minus className="w-4 h-4" aria-hidden="true" />
                        <span className="sr-only">Not included</span>
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          );
        })}
    </>
  );
}
