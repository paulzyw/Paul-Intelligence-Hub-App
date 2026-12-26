import { useEffect } from 'react';
import { ArrowRight, CheckCircle2, Info, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  formatPricingMoney,
  type PublicCommercialOffer,
  type PublicPricingPlan
} from '../../services/publicPricingService';

interface PricingPendingCheckoutModalProps {
  plan: PublicPricingPlan;
  offer: PublicCommercialOffer | null;
  versionCode: string;
  onClose: () => void;
}

export function PricingPendingCheckoutModal({
  plan,
  offer,
  versionCode,
  onClose
}: PricingPendingCheckoutModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="selected-plan-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border bg-bg-surface p-6 sm:p-7 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-accent">
              Selected Commercial Offer
            </div>
            <h3
              id="selected-plan-dialog-title"
              className="mt-1 text-xl font-bold text-text-primary"
            >
              {plan.display_name} Plan
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plan selection dialog"
            className="rounded-lg p-1.5 text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {offer && (
          <div className="rounded-xl border border-border bg-bg-primary/60 p-4 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="text-xs text-text-secondary">Offer</div>
                <div className="text-sm font-semibold text-text-primary">
                  {offer.offer_name}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xl font-bold text-text-primary tabular-nums">
                  {formatPricingMoney(offer.price_amount, offer.currency_code)}
                </div>
                <div className="text-[11px] text-text-secondary">
                  {offer.billing_interval === 'ANNUAL' ? 'per 12-month term' : 'per month'} ·
                  Taxes excluded
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-border text-xs text-text-secondary space-y-1">
              <div className="flex items-center gap-1.5 text-text-primary font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-accent" />
                <span>Offer Code: {offer.offer_code}</span>
              </div>
              <p>{offer.renewal_disclosure}</p>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-border bg-bg-primary/40 p-4 flex items-start gap-2.5 text-xs text-text-secondary leading-relaxed">
          <Info className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <div>
            Self-serve online checkout for <strong className="text-text-primary">{plan.display_name}</strong> ({versionCode}) is prepared for payment integration activation. You can start immediately with a Free evaluation account or contact our commercial team for assisted onboarding.
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-1">
          <Link
            to="/about/contact"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-bg-primary px-4 py-2.5 text-sm font-semibold text-text-primary hover:border-accent hover:text-accent transition-colors"
          >
            <span>Contact Sales</span>
          </Link>
          <Link
            to="/auth?mode=signup"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-slate-950 hover:opacity-90 transition-opacity"
          >
            <span>Start Free Evaluation</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
