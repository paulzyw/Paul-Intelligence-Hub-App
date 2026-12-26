import { useState } from 'react';
import { ArrowRight, ChevronDown, HelpCircle, Scale } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import type {
  PublicFaqItem,
  PublicLegalDisclosures,
  PublicPricingPlan
} from '../../services/publicPricingService';

interface PricingGuidanceFaqAndDisclosuresProps {
  plans: PublicPricingPlan[];
  faqs: PublicFaqItem[];
  disclosures: PublicLegalDisclosures | undefined;
  onJumpToPlans: () => void;
}

export function PricingGuidanceFaqAndDisclosures({
  plans,
  faqs,
  disclosures,
  onJumpToPlans
}: PricingGuidanceFaqAndDisclosuresProps) {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const sortedPlans = [...plans].sort((a, b) => a.display_order - b.display_order);

  return (
    <div className="space-y-12">
      {/* Section: How to Choose Your Plan */}
      <section className="space-y-5">
        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
            How to Choose Your Plan
          </h2>
          <p className="text-sm text-text-secondary max-w-2xl">
            Match your commercial workflow and team structure to the tier designed for your operating scope.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {sortedPlans.map((plan) => (
            <div
              key={plan.plan_code}
              className="flex flex-col justify-between rounded-2xl border border-border bg-bg-surface p-5 space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-text-primary">
                    {plan.display_name}
                  </h3>
                  {plan.highlighted && (
                    <span className="text-[11px] font-semibold text-accent">
                      Popular
                    </span>
                  )}
                </div>

                {plan.target_customer_description && (
                  <p className="text-xs font-medium text-text-primary leading-relaxed">
                    {plan.target_customer_description}
                  </p>
                )}

                {plan.value_proposition && (
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {plan.value_proposition}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-border">
                {plan.plan_code === 'ENTERPRISE' ? (
                  <Link
                    to={plan.cta_route || '/about/contact'}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
                  >
                    <span>{plan.cta_label || 'Contact Sales'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                ) : plan.plan_code === 'FREE' ? (
                  <Link
                    to={plan.cta_route || '/auth?mode=signup'}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
                  >
                    <span>{plan.cta_label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={onJumpToPlans}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline cursor-pointer"
                  >
                    <span>Compare {plan.display_name} options</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section: Pricing & Renewal FAQ */}
      {faqs.length > 0 && (
        <section className="space-y-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
              <HelpCircle className="w-4 h-4" />
              <span>Frequently Asked Questions</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
              Billing, Renewal &amp; Governance Questions
            </h2>
          </div>

          <div className="divide-y divide-border rounded-2xl border border-border bg-bg-surface overflow-hidden">
            {faqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left hover:bg-bg-primary/40 transition-colors cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-text-primary">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 text-text-secondary shrink-0 transition-transform duration-200',
                        isOpen && 'rotate-180 text-accent'
                      )}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-6 pb-5 pt-1 text-sm text-text-secondary leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Section: Commercial & Legal Disclosures */}
      {disclosures && (
        <section
          id="disclosures"
          className="rounded-2xl border border-border bg-bg-surface p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-text-primary">
            <Scale className="w-4 h-4 text-accent" />
            <span>Commercial &amp; Legal Disclosures</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-text-secondary leading-relaxed">
            <p>
              <strong className="text-text-primary">Tax &amp; Evaluation Terms:</strong>{' '}
              All published prices are exclusive of applicable taxes (VAT/GST/sales tax). Free evaluation access lasts {disclosures.free_validity_days} days from account activation.
            </p>
            {disclosures.renewal_notice && (
              <p>
                <strong className="text-text-primary">Renewal Governance:</strong>{' '}
                {disclosures.renewal_notice}
              </p>
            )}
            {disclosures.annual_discount_notice && (
              <p>
                <strong className="text-text-primary">12-Month Prepaid Offers:</strong>{' '}
                {disclosures.annual_discount_notice}
              </p>
            )}
            {disclosures.terms_notice && (
              <p>
                <strong className="text-text-primary">Commercial Policies:</strong>{' '}
                {disclosures.terms_notice}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-border text-xs font-medium">
            <Link
              to={disclosures.legal_links.terms_of_service || '/terms-of-service'}
              className="text-text-secondary hover:text-accent transition-colors"
            >
              Terms of Service
            </Link>
            <Link
              to={disclosures.legal_links.privacy_policy || '/privacy-policy'}
              className="text-text-secondary hover:text-accent transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              to={disclosures.legal_links.refund_policy || '/refund-policy'}
              className="text-text-secondary hover:text-accent transition-colors"
            >
              Refund &amp; Cancellation Policy
            </Link>
            <Link
              to={disclosures.legal_links.contact_sales || '/about/contact'}
              className="text-text-secondary hover:text-accent transition-colors"
            >
              Contact Sales
            </Link>
          </div>
        </section>
      )}

      {/* Bottom Conversion Banner */}
      <section className="rounded-2xl border border-border-hero bg-bg-hero-primary text-text-hero-primary p-8 sm:p-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Start evaluating RevOS or plan your organization rollout
            </h2>
            <p className="text-sm sm:text-base text-text-hero-secondary leading-relaxed">
              Begin with an introductory Free evaluation account or speak directly with RevOS Sales for multi-seat Enterprise licensing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/auth?mode=signup"
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-slate-950 hover:opacity-90 transition-opacity"
            >
              <span>Start Free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/about/contact"
              className="inline-flex items-center gap-2 rounded-xl border border-border-hero bg-bg-hero-surface/70 px-5 py-3 text-sm font-semibold text-text-hero-primary hover:border-accent hover:text-accent transition-colors"
            >
              <span>Contact Sales</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
