import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  extractFaqItems,
  fetchPublicPricing,
  PublicPricingError,
  sanitizeSafePublicRoute,
  type PublicBillingSelection,
  type PublicCommercialOffer,
  type PublicPricingPayload,
  type PublicPricingPlan
} from '../services/publicPricingService';
import {
  BillingOfferSwitcher,
  PricingHeroSection
} from '../components/pricing/PricingHeroAndOfferControls';
import { PricingPlanCardsGrid } from '../components/pricing/PricingPlanCardsGrid';
import { PricingEnterpriseShowcase } from '../components/pricing/PricingEnterpriseShowcase';
import { PricingComparisonMatrices } from '../components/pricing/PricingComparisonMatrices';
import { PricingGuidanceFaqAndDisclosures } from '../components/pricing/PricingGuidanceFaqAndDisclosures';
import { PricingPendingCheckoutModal } from '../components/pricing/PricingPendingCheckoutModal';

export function Pricing() {
  const [payload, setPayload] = useState<PublicPricingPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorState, setErrorState] = useState<{
    message: string;
    code: string;
    contactSalesRoute: string;
  } | null>(null);
  const [selection, setSelection] = useState<PublicBillingSelection>('MONTHLY');
  const [pendingSelection, setPendingSelection] = useState<{
    plan: PublicPricingPlan;
    offer: PublicCommercialOffer | null;
  } | null>(null);

  const plansSectionRef = useRef<HTMLDivElement>(null);

  const loadPricing = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorState(null);
    const controller = new AbortController();
    try {
      const data = await fetchPublicPricing({
        refresh: forceRefresh,
        signal: controller.signal
      });
      setPayload(data);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      if (err instanceof PublicPricingError) {
        setErrorState({
          message: err.message,
          code: err.code,
          contactSalesRoute: err.contactSalesRoute || '/about/contact'
        });
      } else {
        setErrorState({
          message:
            'Pricing information is temporarily unavailable. Please try again shortly or contact RevOS Sales.',
          code: 'PMS_INTERNAL_ERROR',
          contactSalesRoute: '/about/contact'
        });
      }
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPricing(false);
  }, [loadPricing]);

  useEffect(() => {
    if (payload?.metadata?.version_name) {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute(
          'content',
          'Compare RevOS Free, Professional, Elite, and Enterprise plans, billing cycles, feature eligibility, and monthly usage quotas.'
        );
      }
    }
  }, [payload?.metadata?.version_name]);

  const scrollToPlans = useCallback(() => {
    plansSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const faqItems = useMemo(
    () => extractFaqItems(payload?.page_content?.by_key?.PRICING_FAQ),
    [payload?.page_content?.by_key?.PRICING_FAQ]
  );

  if (loading) {
    return <PricingLoadingSkeleton />;
  }

  if (errorState || !payload) {
    return (
      <div className="min-h-[70vh] bg-bg-primary text-text-primary flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-2xl border border-border bg-bg-surface p-8 text-center space-y-5 shadow-sm">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-bg-primary text-accent">
            <AlertCircle className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-bold text-text-primary">
              Pricing Temporarily Unavailable
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              {errorState?.message ||
                'Published pricing schedules are currently being updated. Please retry or reach out to our sales team.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void loadPricing(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-slate-950 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>

            <Link
              to={errorState?.contactSalesRoute || '/about/contact'}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-bg-primary px-5 py-2.5 text-sm font-semibold text-text-primary hover:border-accent hover:text-accent transition-colors"
            >
              <span>Contact Sales</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const plans = payload.pricing_plans || [];
  const offers = payload.commercial_offers || [];
  const enterprisePricing = payload.enterprise_pricing;
  const enterpriseCapabilities = payload.enterprise_capabilities?.capabilities || [];
  const featureCategories = payload.feature_comparison?.categories || [];
  const usageEntitlements = payload.usage_comparison?.entitlements || [];
  const heroContent = payload.page_content?.by_key?.PRICING_PAGE_HEADLINE;
  const freeValidityDays = payload.legal_disclosures?.free_validity_days ?? 7;
  const freePlan = plans.find((p) => p.plan_code === 'FREE');
  const freePlanRoute = sanitizeSafePublicRoute(
    (freePlan?.cta_route || '').trim(),
    '/auth?mode=signup'
  );

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary">
      <PricingHeroSection
        heroContent={heroContent}
        currencyCode={payload.metadata.currency_code}
        taxDisplay={payload.metadata.tax_display}
        onExplorePlansClick={scrollToPlans}
        freePlanRoute={freePlanRoute}
      />

      <div
        id="plans"
        ref={plansSectionRef}
        className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-16"
      >
        {/* Billing & Renewal Mode Switcher + 4 Plan Cards */}
        <section className="space-y-8">
          <BillingOfferSwitcher
            selection={selection}
            onSelectionChange={setSelection}
            offers={offers}
            disclosures={payload.legal_disclosures}
          />

          <PricingPlanCardsGrid
            plans={plans}
            offers={offers}
            enterprisePricing={enterprisePricing}
            selection={selection}
            onSelectPaidPendingCheckout={(plan, offer) =>
              setPendingSelection({ plan, offer })
            }
          />
        </section>

        {/* Usage Quotas Matrix + Categorized Feature Availability Matrix */}
        <PricingComparisonMatrices
          plans={plans}
          categories={featureCategories}
          entitlements={usageEntitlements}
          freeValidityDays={freeValidityDays}
        />

        {/* Enterprise Calculator & Verified UOAMS Capabilities */}
        {enterprisePricing && (
          <PricingEnterpriseShowcase
            enterprisePricing={enterprisePricing}
            capabilities={enterpriseCapabilities}
          />
        )}

        {/* Audience Fit, Dynamic FAQs, Legal Disclosures & Conversion CTA */}
        <PricingGuidanceFaqAndDisclosures
          plans={plans}
          faqs={faqItems}
          disclosures={payload.legal_disclosures}
          onJumpToPlans={scrollToPlans}
        />
      </div>

      {pendingSelection && (
        <PricingPendingCheckoutModal
          plan={pendingSelection.plan}
          offer={pendingSelection.offer}
          versionCode={payload.metadata.version_code}
          onClose={() => setPendingSelection(null)}
        />
      )}
    </div>
  );
}

function PricingLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-bg-primary text-text-primary animate-pulse">
      <div className="bg-bg-hero-primary border-b border-border-hero py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="h-4 w-48 rounded bg-bg-hero-surface" />
          <div className="h-11 w-full max-w-xl rounded bg-bg-hero-surface" />
          <div className="h-5 w-full max-w-2xl rounded bg-bg-hero-surface" />
          <div className="flex gap-3 pt-3">
            <div className="h-11 w-36 rounded-xl bg-bg-hero-surface" />
            <div className="h-11 w-36 rounded-xl bg-bg-hero-surface" />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 space-y-10">
        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <div className="h-8 w-72 rounded bg-bg-surface" />
          <div className="h-10 w-80 rounded-xl bg-bg-surface" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-[460px] rounded-2xl border border-border bg-bg-surface p-6 space-y-4"
            >
              <div className="h-6 w-32 rounded bg-bg-primary" />
              <div className="h-4 w-full rounded bg-bg-primary" />
              <div className="h-12 w-36 rounded bg-bg-primary" />
              <div className="space-y-2.5 pt-4">
                <div className="h-4 w-5/6 rounded bg-bg-primary" />
                <div className="h-4 w-4/6 rounded bg-bg-primary" />
                <div className="h-4 w-5/6 rounded bg-bg-primary" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
