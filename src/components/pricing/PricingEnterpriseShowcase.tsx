import { useState, useEffect } from 'react';
import { ArrowRight, Building2, Calculator, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  computeEnterpriseSeatEstimate,
  formatPricingMoney,
  type PublicEnterpriseCapability,
  type PublicEnterprisePricing
} from '../../services/publicPricingService';

interface PricingEnterpriseShowcaseProps {
  enterprisePricing: PublicEnterprisePricing;
  capabilities: PublicEnterpriseCapability[];
}

export function PricingEnterpriseShowcase({
  enterprisePricing,
  capabilities
}: PricingEnterpriseShowcaseProps) {
  const isPerSeat = enterprisePricing.pricing_model === 'PER_SEAT';
  const minSeats = isPerSeat ? Math.max(1, enterprisePricing.minimum_seats) : 1;
  const maxSeats = isPerSeat
    ? Math.max(
        minSeats,
        enterprisePricing.maximum_display_seats ?? Math.max(minSeats * 10, 250)
      )
    : 100;

  const [seatCount, setSeatCount] = useState<number>(
    isPerSeat ? enterprisePricing.default_seats : 10
  );

  useEffect(() => {
    if (enterprisePricing.pricing_model === 'PER_SEAT') {
      setSeatCount(enterprisePricing.default_seats);
    }
  }, [enterprisePricing]);

  const estimate = isPerSeat
    ? computeEnterpriseSeatEstimate(enterprisePricing, seatCount)
    : null;

  const sortedCapabilities = [...capabilities].sort(
    (a, b) => a.display_order - b.display_order
  );

  return (
    <section
      id="enterprise"
      className="rounded-2xl border border-border bg-bg-surface p-6 sm:p-8 lg:p-10 shadow-sm"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Commercial & Seat Estimator Panel */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
              <Building2 className="w-4 h-4" />
              <span>Enterprise Commercial Agreement</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
              {isPerSeat
                ? 'Enterprise Seat & Term Estimator'
                : 'Tailored Enterprise Agreements'}
            </h2>

            <p className="text-sm text-text-secondary leading-relaxed">
              Enterprise deployments operate under dedicated organization licensing contracts executed offline with RevOS Sales — never automated self-serve checkout.
            </p>
          </div>

          {isPerSeat && estimate ? (
            <div className="rounded-xl border border-border bg-bg-primary/60 p-5 space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-border">
                <div>
                  <div className="text-xs font-medium uppercase tracking-wider text-text-secondary">
                    Indicative Rate
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl sm:text-3xl font-bold text-text-primary tabular-nums">
                      {formatPricingMoney(
                        enterprisePricing.indicative_price_per_seat,
                        enterprisePricing.currency_code
                      )}
                    </span>
                    <span className="text-sm text-text-secondary">
                      / seat /{' '}
                      {enterprisePricing.reference_period === 'YEAR'
                        ? 'year'
                        : 'month'}
                    </span>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-xs font-medium uppercase tracking-wider text-text-secondary">
                    Minimum Commitment
                  </div>
                  <div className="mt-1 text-sm font-semibold text-text-primary tabular-nums">
                    {enterprisePricing.minimum_term_months} months{' '}
                    {enterprisePricing.prepaid_required ? '(prepaid)' : ''}
                  </div>
                </div>
              </div>

              {enterprisePricing.show_calculator && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <label
                      htmlFor="enterprise-seat-slider"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-text-primary"
                    >
                      <Calculator className="w-4 h-4 text-accent" />
                      <span>Estimated Licensed Seats</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <input
                        id="enterprise-seat-input"
                        type="number"
                        min={minSeats}
                        max={maxSeats}
                        value={estimate.seats}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          if (!Number.isNaN(parsed)) {
                            setSeatCount(parsed);
                          }
                        }}
                        aria-label="Estimated licensed seats"
                        className="w-20 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-right text-sm font-semibold text-text-primary tabular-nums focus:border-accent focus:outline-none"
                      />
                      <span className="text-xs text-text-secondary">seats</span>
                    </div>
                  </div>

                  <input
                    id="enterprise-seat-slider"
                    type="range"
                    min={minSeats}
                    max={maxSeats}
                    value={estimate.seats}
                    onChange={(e) => setSeatCount(Number(e.target.value))}
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />

                  <div className="flex justify-between text-[11px] text-text-secondary tabular-nums">
                    <span>Min {minSeats} seats</span>
                    <span>Calculator preview up to {maxSeats} seats</span>
                  </div>
                </div>
              )}

              {/* Live Calculation Output */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="rounded-lg border border-border bg-bg-surface p-3.5">
                  <div className="text-[11px] font-medium text-text-secondary">
                    Monthly Equivalent
                  </div>
                  <div className="mt-1 text-lg font-bold text-text-primary tabular-nums">
                    {formatPricingMoney(
                      estimate.monthly_total,
                      estimate.currency_code
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-bg-surface p-3.5">
                  <div className="text-[11px] font-medium text-text-secondary">
                    Annualized Run-Rate
                  </div>
                  <div className="mt-1 text-lg font-bold text-text-primary tabular-nums">
                    {formatPricingMoney(
                      estimate.annual_total,
                      estimate.currency_code
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-accent/40 bg-bg-surface p-3.5">
                  <div className="text-[11px] font-medium text-text-secondary">
                    {estimate.minimum_term_months}-Mo Contract Est.
                  </div>
                  <div className="mt-1 text-lg font-bold text-accent tabular-nums">
                    {formatPricingMoney(
                      estimate.minimum_contract_total,
                      estimate.currency_code
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-bg-primary/60 p-5 space-y-2">
              <div className="text-sm font-semibold text-text-primary">
                Contact Sales for Commercial Sizing
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                Public per-seat indicative pricing is hidden for the active pricing schedule. Our team will scope seat allocations, multi-year terms, and engine entitlements directly with your organization.
              </p>
            </div>
          )}

          {enterprisePricing.pricing_disclaimer && (
            <p className="text-xs text-text-secondary leading-relaxed">
              {enterprisePricing.pricing_disclaimer}
            </p>
          )}

          <div className="pt-1">
            <Link
              to={enterprisePricing.cta_route || '/about/contact'}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-slate-950 transition-opacity hover:opacity-90"
            >
              <span>{enterprisePricing.cta_label || 'Contact Sales'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Right: Verified UOAMS Organizational Capabilities */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
            <h3 className="text-lg font-bold text-text-primary">
              Organization &amp; Governance Capabilities
            </h3>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>UOAMS Verified</span>
            </span>
          </div>

          {sortedCapabilities.length === 0 ? (
            <p className="text-sm text-text-secondary">
              Enterprise organizational governance controls are included as part of contracted deployments.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {sortedCapabilities.map((cap) => (
                <div
                  key={cap.capability_code}
                  className="rounded-xl border border-border bg-bg-primary/40 p-4 space-y-1.5"
                >
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                    <h4 className="text-sm font-semibold text-text-primary leading-snug">
                      {cap.capability_name}
                    </h4>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed pl-6">
                    {cap.capability_description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
