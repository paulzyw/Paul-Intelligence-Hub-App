import { ArrowRight, Check, Info } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { cn } from '../../lib/utils';
import {
  formatPricingMoney,
  getOfferForPlanAndSelection,
  sanitizeSafePublicRoute,
  type PublicBillingSelection,
  type PublicCommercialOffer,
  type PublicEnterprisePricing,
  type PublicPricingPlan
} from '../../services/publicPricingService';

interface PricingPlanCardsGridProps {
  plans: PublicPricingPlan[];
  offers: PublicCommercialOffer[];
  enterprisePricing: PublicEnterprisePricing | undefined;
  selection: PublicBillingSelection;
  onSelectPaidPendingCheckout: (
    plan: PublicPricingPlan,
    offer: PublicCommercialOffer | null
  ) => void;
}

export function PricingPlanCardsGrid({
  plans,
  offers,
  enterprisePricing,
  selection,
  onSelectPaidPendingCheckout
}: PricingPlanCardsGridProps) {
  const navigate = useNavigate();

  const sortedPlans = [...plans].sort((a, b) => a.display_order - b.display_order);
  const maxAnnualDiscount = offers
    .filter((o) => o.billing_interval === 'ANNUAL' && o.discount_percentage > 0)
    .reduce((max, o) => Math.max(max, o.discount_percentage), 0);

  const handlePlanAction = (
    plan: PublicPricingPlan,
    activeOffer: PublicCommercialOffer | null
  ) => {
    const rawRoute = (plan.cta_route || '').trim();
    if (plan.plan_code === 'ENTERPRISE') {
      navigate(sanitizeSafePublicRoute(rawRoute, '/about/contact'));
      return;
    }
    if (plan.plan_code === 'FREE') {
      navigate(sanitizeSafePublicRoute(rawRoute, '/auth?mode=signup'));
      return;
    }
    if (rawRoute) {
      const safeRoute = sanitizeSafePublicRoute(rawRoute, '');
      if (safeRoute) {
        if (/^https?:\/\//i.test(safeRoute)) {
          window.location.assign(safeRoute);
        } else {
          navigate(safeRoute);
        }
        return;
      }
    }
    // Pre-Paddle V1 configured blank route -> open clear Plan Selection Summary
    onSelectPaidPendingCheckout(plan, activeOffer);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
      {sortedPlans.map((plan) => {
        const activeOffer = getOfferForPlanAndSelection(
          offers,
          plan.plan_code,
          selection
        );
        const isFree = plan.plan_code === 'FREE';
        const isEnterprise = plan.plan_code === 'ENTERPRISE';
        const isHighlighted = Boolean(plan.highlighted);
        const sortedBenefits = [...(plan.benefits || [])].sort(
          (a, b) => a.display_order - b.display_order
        );

        return (
          <article
            key={plan.plan_code}
            className={cn(
              'relative flex flex-col rounded-2xl border bg-bg-surface p-6 transition-shadow',
              isHighlighted
                ? 'border-accent shadow-lg ring-1 ring-accent/40'
                : 'border-border shadow-sm hover:shadow-md'
            )}
          >
            {/* Header Row */}
            <div className="flex items-start justify-between gap-2 min-h-[32px]">
              <h3 className="text-xl font-bold tracking-tight text-text-primary">
                {plan.display_name}
              </h3>

              {plan.display_badge && (
                <span
                  className={cn(
                    'shrink-0 rounded-md px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
                    isHighlighted
                      ? 'bg-accent text-slate-950'
                      : 'border border-border bg-bg-primary text-text-secondary'
                  )}
                >
                  {plan.display_badge}
                </span>
              )}
            </div>

            <p className="mt-2 text-sm text-text-secondary leading-relaxed min-h-[44px] md:min-h-[70px]">
              {plan.short_description}
            </p>

            {/* Commercial Pricing Block */}
            <div className="mt-5 pb-5 border-b border-border min-h-[126px] md:min-h-[172px] flex flex-col justify-start">
              {isFree && (
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl sm:text-4xl font-bold tracking-tight text-text-primary tabular-nums">
                      {formatPricingMoney(
                        activeOffer?.price_amount ?? 0,
                        activeOffer?.currency_code || 'USD'
                      )}
                    </span>
                    <span className="text-sm font-medium text-text-secondary">
                      / {plan.validity_days ?? 7}-day access
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-text-secondary">
                    {activeOffer?.renewal_disclosure ||
                      `Valid for ${plan.validity_days ?? 7} days from activation.`}
                  </p>
                </div>
              )}

              {!isFree && !isEnterprise && activeOffer && (
                <div>
                  {selection === 'MONTHLY' ? (
                    <>
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-3xl sm:text-4xl font-bold tracking-tight text-text-primary tabular-nums">
                          {formatPricingMoney(
                            activeOffer.price_amount,
                            activeOffer.currency_code
                          )}
                        </span>
                        <span className="text-sm font-medium text-text-secondary">
                          / month
                        </span>
                        {activeOffer.discount_percentage > 0 &&
                          typeof activeOffer.original_price_amount === 'number' &&
                          activeOffer.original_price_amount > activeOffer.price_amount && (
                            <>
                              <span className="text-sm font-medium text-text-secondary line-through tabular-nums">
                                {formatPricingMoney(
                                  activeOffer.original_price_amount,
                                  activeOffer.currency_code
                                )}
                              </span>
                              <span className="rounded-md px-2 py-0.5 text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 tabular-nums">
                                {activeOffer.discount_percentage}% OFF
                              </span>
                            </>
                          )}
                      </div>
                      <p className="mt-2 text-xs text-text-secondary">
                        Taxes excluded
                        {maxAnnualDiscount > 0
                          ? ` · Save ${maxAnnualDiscount}% on 12-month prepaid`
                          : ''}
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-3xl sm:text-4xl font-bold tracking-tight text-text-primary tabular-nums">
                          {formatPricingMoney(
                            activeOffer.price_amount,
                            activeOffer.currency_code
                          )}
                        </span>
                        <span className="text-sm font-medium text-text-secondary">
                          / 12-month term
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        {activeOffer.effective_monthly_equivalent !== null && (
                          <span className="font-semibold text-text-primary tabular-nums">
                            {formatPricingMoney(
                              activeOffer.effective_monthly_equivalent,
                              activeOffer.currency_code
                            )}
                            /mo equiv.
                          </span>
                        )}
                        {activeOffer.annual_savings !== null &&
                          activeOffer.annual_savings > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                              Save{' '}
                              {formatPricingMoney(
                                activeOffer.annual_savings,
                                activeOffer.currency_code
                              )}
                            </span>
                          )}
                        <span className="text-text-secondary">· Taxes excluded</span>
                      </div>
                    </>
                  )}

                  <p className="mt-2 text-xs text-text-secondary leading-snug">
                    {activeOffer.renewal_disclosure}
                  </p>
                </div>
              )}

              {isEnterprise && (
                <div>
                  {enterprisePricing?.indicative_pricing_available ? (
                    <>
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-3xl sm:text-4xl font-bold tracking-tight text-text-primary tabular-nums">
                          {formatPricingMoney(
                            enterprisePricing.indicative_price_per_seat,
                            enterprisePricing.currency_code
                          )}
                        </span>
                        <span className="text-sm font-medium text-text-secondary">
                          / seat /{' '}
                          {enterprisePricing.reference_period === 'YEAR'
                            ? 'year'
                            : 'month'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-text-secondary tabular-nums">
                        Min. {enterprisePricing.minimum_term_months} months{' '}
                        {enterprisePricing.prepaid_required ? 'prepaid' : 'term'} ·
                        Indicative, taxes excluded
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
                        Custom Quote
                      </div>
                      <p className="mt-2 text-xs text-text-secondary">
                        Offline Enterprise agreement sized for your organization.
                      </p>
                    </>
                  )}

                  <p className="mt-2 text-xs text-text-secondary leading-snug">
                    Contracted directly with RevOS Sales (no online checkout).
                  </p>
                </div>
              )}
            </div>

            {/* Included Benefits */}
            <div className="mt-5 flex-1 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Included highlights
              </div>
              <ul className="space-y-2.5">
                {sortedBenefits.map((benefit) => (
                  <li
                    key={benefit.benefit_code}
                    className="flex items-start gap-2.5 text-sm text-text-primary"
                  >
                    <Check
                      className="w-4 h-4 text-accent shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="font-medium">{benefit.benefit_title}</span>
                      {benefit.benefit_description && (
                        <span className="block text-xs text-text-secondary mt-0.5 leading-snug">
                          {benefit.benefit_description}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Target Profile Micro-Note + Primary CTA */}
            <div className="mt-6 pt-4 border-t border-border space-y-3">
              {plan.target_customer_description && (
                <p className="text-xs text-text-secondary leading-relaxed flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-text-secondary" />
                  <span>{plan.target_customer_description}</span>
                </p>
              )}

              {isEnterprise ? (
                <Link
                  to={plan.cta_route || enterprisePricing?.cta_route || '/about/contact'}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-bg-primary px-4 py-3 text-sm font-semibold text-text-primary transition-colors hover:border-accent hover:text-accent"
                >
                  <span>{plan.cta_label || enterprisePricing?.cta_label || 'Contact Sales'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => handlePlanAction(plan, activeOffer)}
                  className={cn(
                    'w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all cursor-pointer',
                    isHighlighted
                      ? 'bg-accent text-slate-950 hover:opacity-90 shadow-sm'
                      : 'border border-border bg-bg-primary text-text-primary hover:border-accent hover:text-accent'
                  )}
                >
                  <span>{plan.cta_label}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
