import { ArrowDown, ArrowRight, RefreshCw, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import type {
  PublicBillingSelection,
  PublicCommercialOffer,
  PublicLegalDisclosures,
  PublicPageContentItem
} from '../../services/publicPricingService';
import { extractContentText } from '../../services/publicPricingService';

interface PricingHeroAndOfferControlsProps {
  heroContent: PublicPageContentItem | undefined;
  currencyCode: string;
  taxDisplay: 'EXCLUSIVE';
  selection: PublicBillingSelection;
  onSelectionChange: (next: PublicBillingSelection) => void;
  offers: PublicCommercialOffer[];
  disclosures: PublicLegalDisclosures | undefined;
  onExplorePlansClick: () => void;
  freePlanRoute?: string;
}

export function PricingHeroSection({
  heroContent,
  currencyCode,
  taxDisplay,
  onExplorePlansClick,
  freePlanRoute = '/auth?mode=signup'
}: Pick<
  PricingHeroAndOfferControlsProps,
  'heroContent' | 'currencyCode' | 'taxDisplay' | 'onExplorePlansClick' | 'freePlanRoute'
>) {
  const headline =
    heroContent?.content_title?.trim() || 'RevOS Pricing & Plans';
  const bodyCopy = extractContentText(heroContent);

  return (
    <section className="relative overflow-hidden bg-bg-hero-primary text-text-hero-primary border-b border-border-hero">
      {/* Subtle architectural line grid (clean, CSS-only texture) */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
          backgroundSize: '48px 48px'
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-bg-hero-primary to-transparent"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 lg:py-24">
        <div className="max-w-4xl space-y-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium tracking-wide uppercase text-text-hero-secondary">
            <span>Commercial Plans</span>
            <span aria-hidden="true" className="text-border-hero">/</span>
            <span>Currency: {currencyCode}</span>
            <span aria-hidden="true" className="text-border-hero">/</span>
            <span>
              Taxes {taxDisplay === 'EXCLUSIVE' ? 'Excluded' : 'Included'}
            </span>
          </div>

          <h1
            className="font-bold tracking-tight text-text-hero-primary leading-[1.08]"
            style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
          >
            {headline}
          </h1>

          {bodyCopy && (
            <p className="text-base sm:text-lg text-text-hero-secondary leading-relaxed max-w-2xl">
              {bodyCopy}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={onExplorePlansClick}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-slate-950 transition-opacity hover:opacity-90 cursor-pointer"
            >
              <span>Explore Plans</span>
              <ArrowDown className="w-4 h-4" />
            </button>

            <Link
              to={freePlanRoute}
              className="inline-flex items-center gap-2 rounded-xl border border-border-hero bg-bg-hero-surface/70 px-5 py-3 text-sm font-medium text-text-hero-primary transition-colors hover:border-accent hover:text-accent"
            >
              <span>Start Free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

const OFFER_MODES: Array<{
  id: PublicBillingSelection;
  label: string;
  shortLabel: string;
  badgeText?: string;
}> = [
  {
    id: 'MONTHLY',
    label: 'Monthly',
    shortLabel: 'Monthly'
  },
  {
    id: 'ANNUAL_AUTO',
    label: 'Annual – Auto Renewal',
    shortLabel: 'Annual (Auto)'
  },
  {
    id: 'ANNUAL_MANUAL',
    label: 'Annual – Manual Renewal',
    shortLabel: 'Annual (Manual)'
  }
];

export function BillingOfferSwitcher({
  selection,
  onSelectionChange,
  offers,
  disclosures
}: Pick<
  PricingHeroAndOfferControlsProps,
  'selection' | 'onSelectionChange' | 'offers' | 'disclosures'
>) {
  // Derive highest published annual discount dynamically from API offers (zero hardcoded rates)
  const maxAnnualDiscount = offers
    .filter((o) => o.billing_interval === 'ANNUAL' && o.discount_percentage > 0)
    .reduce((max, o) => Math.max(max, o.discount_percentage), 0);

  const selectedModeContext = (() => {
    if (selection === 'MONTHLY') {
      return 'Monthly recurring subscription. Automatically renews each billing month until canceled.';
    }
    if (selection === 'ANNUAL_AUTO') {
      return (
        disclosures?.renewal_notice ||
        '12-month prepaid term. Automatically renews for another 12-month term unless canceled prior to renewal.'
      );
    }
    return '12-month prepaid term with manual renewal. Does not auto-renew or charge automatically when your term ends.';
  })();

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
            Select Your Billing &amp; Renewal Structure
          </h2>
          <p className="text-sm text-text-secondary mt-1">
            Compare flexible monthly subscriptions with 12-month prepaid auto-renewal and manual-renewal options.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Billing and renewal cycle"
          className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 rounded-xl border border-border bg-bg-surface p-1.5 shadow-sm"
        >
          {OFFER_MODES.map((mode) => {
            const active = selection === mode.id;
            const showDiscountHint = mode.id !== 'MONTHLY' && maxAnnualDiscount > 0;

            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectionChange(mode.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap',
                  active
                    ? 'bg-accent text-slate-950 font-semibold shadow-sm'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-primary/60'
                )}
              >
                <span className="hidden sm:inline">{mode.label}</span>
                <span className="sm:hidden">{mode.shortLabel}</span>
                {showDiscountHint && (
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                      active
                        ? 'bg-slate-950/15 text-slate-950'
                        : 'bg-accent/15 text-accent'
                    )}
                  >
                    -{maxAnnualDiscount}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Distinct Billing / Renewal Context Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-bg-surface px-4 py-3 text-xs sm:text-sm text-text-secondary">
        <div className="flex items-start sm:items-center gap-2.5">
          {selection === 'ANNUAL_MANUAL' ? (
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5 sm:mt-0" />
          ) : (
            <RefreshCw className="w-4 h-4 text-accent shrink-0 mt-0.5 sm:mt-0" />
          )}
          <span>{selectedModeContext}</span>
        </div>

        {selection !== 'MONTHLY' && disclosures?.annual_discount_notice && (
          <span className="text-xs font-medium text-text-primary sm:text-right shrink-0">
            Prepaid 12-month term
          </span>
        )}
      </div>
    </div>
  );
}
