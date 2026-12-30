import React, { useEffect, useState } from 'react';
import { Lock, Save, Calculator, PlusCircle } from 'lucide-react';
import {
  computeAnnualPreview,
  computeAnnualPriceFromDiscount,
  computeMonthlyPriceFromDiscount,
  computeMonthlyPromoDiscountPct,
  formatPmsMoney,
  type PmsAccountPlan,
  type PmsPlanVersionConfig,
  type PmsPricingOffer,
  type PmsPricingVersion
} from '../../services/pmsAdminService';

interface PmsOffersMonetaryPanelProps {
  version: PmsPricingVersion;
  accountPlans: PmsAccountPlan[];
  planConfigs: PmsPlanVersionConfig[];
  offers: PmsPricingOffer[];
  isEditable: boolean;
  canEdit: boolean;
  busyAction: boolean;
  liveFreeValidityDays?: number | null;
  onInitializeScaffold?: () => Promise<void>;
  onSaveOffer: (
    offerId: string,
    patch: {
      offer_name: string;
      price_amount: number;
      reference_monthly_price?: number | null;
      discount_percentage: number;
      renewal_price_policy: PmsPricingOffer['renewal_price_policy'];
      renewal_price_amount: number | null;
      is_available: boolean;
      commercial_notes: string | null;
    }
  ) => Promise<void>;
}

interface OfferDraftRow {
  offer_name: string;
  price_amount: string;
  reference_monthly_price: string;
  discount_percentage: string;
  renewal_price_policy: PmsPricingOffer['renewal_price_policy'];
  renewal_price_amount: string;
  is_available: boolean;
  commercial_notes: string;
}

export const PmsOffersMonetaryPanel: React.FC<PmsOffersMonetaryPanelProps> = ({
  version,
  accountPlans,
  planConfigs,
  offers,
  isEditable,
  canEdit,
  busyAction,
  liveFreeValidityDays,
  onInitializeScaffold,
  onSaveOffer
}) => {
  const [drafts, setDrafts] = useState<Record<string, OfferDraftRow>>({});

  useEffect(() => {
    const initial: Record<string, OfferDraftRow> = {};
    for (const o of offers) {
      initial[o.id] = {
        offer_name: o.offer_name,
        price_amount: String(o.price_amount),
        reference_monthly_price:
          o.reference_monthly_price !== null && o.reference_monthly_price !== undefined
            ? String(o.reference_monthly_price)
            : String(o.price_amount),
        discount_percentage: String(o.discount_percentage ?? 0),
        renewal_price_policy: o.renewal_price_policy,
        renewal_price_amount: o.renewal_price_amount !== null && o.renewal_price_amount !== undefined ? String(o.renewal_price_amount) : '',
        is_available: o.is_available,
        commercial_notes: o.commercial_notes || ''
      };
    }
    setDrafts(initial);
  }, [offers]);

  const planById = new Map(accountPlans.map((p) => [p.id, p]));
  const cfgByPlanId = new Map(planConfigs.map((c) => [c.plan_id, c]));

  const readOnly = !isEditable || !canEdit;

  const renderPlanOffersSection = (planCode: 'PAID' | 'SUPER_PAID', title: string) => {
    const plan = accountPlans.find((p) => p.plan_code === planCode);
    if (!plan) return null;
    const planCfg = cfgByPlanId.get(plan.id);
    const planOffers = offers.filter((o) => o.plan_id === plan.id);

    const monthlyOffer = planOffers.find(
      (o) => o.offer_code === 'PAID_MONTHLY' || o.offer_code === 'SUPER_PAID_MONTHLY'
    );
    const annualAuto = planOffers.find(
      (o) => o.offer_code === 'PAID_ANNUAL_AUTO' || o.offer_code === 'SUPER_PAID_ANNUAL_AUTO'
    );
    const annualManual = planOffers.find(
      (o) => o.offer_code === 'PAID_ANNUAL_MANUAL' || o.offer_code === 'SUPER_PAID_ANNUAL_MANUAL'
    );

    const monthlyDraft = monthlyOffer ? drafts[monthlyOffer.id] : undefined;
    const rawMonthlyPrice = Number(monthlyDraft?.price_amount ?? monthlyOffer?.price_amount ?? 0);
    const rawListMonthly = Number(
      monthlyDraft?.reference_monthly_price ?? monthlyOffer?.reference_monthly_price ?? 0
    );
    const rawMonthlyDiscount = Number(
      monthlyDraft?.discount_percentage ?? monthlyOffer?.discount_percentage ?? 0
    );
    // Annual prepaid baseline ALWAYS uses the non-promo List / Original Monthly Price when present
    const monthlyPrice =
      rawListMonthly > 0 && (rawMonthlyDiscount > 0 || rawListMonthly !== rawMonthlyPrice)
        ? rawListMonthly
        : rawMonthlyPrice;
    const autoAnnualPrice = Number(drafts[annualAuto?.id || '']?.price_amount ?? annualAuto?.price_amount ?? 0);
    const preview = computeAnnualPreview(monthlyPrice, autoAnnualPrice);

    return (
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              {planCfg?.display_name || title} ({plan.efme_role_key})
            </h3>
            <p className="text-xs text-text-secondary">
              Configure monthly subscription, 12-month auto-renewing prepaid, and 12-month manual renewal pricing.
            </p>
          </div>
          {monthlyOffer && annualAuto && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs tabular-nums">
              <Calculator size={14} className="text-accent" />
              <span className="text-text-secondary">12× Monthly:</span>
              <span className="font-semibold text-text-primary">
                {formatPmsMoney(preview.annualReferenceTotal, version.currency_code)}
              </span>
              <span className="text-text-secondary">· Savings:</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                {formatPmsMoney(preview.annualSavings, version.currency_code)} ({preview.actualDiscountPct}%)
              </span>
              <span className="text-text-secondary">· Eff/mo:</span>
              <span className="font-semibold text-text-primary">
                {formatPmsMoney(preview.effectiveMonthly, version.currency_code)}
              </span>
            </div>
          )}
        </div>

        <div className="divide-y divide-border">
          {planOffers.length === 0 && (
            <div className="p-5 flex flex-wrap items-center justify-between gap-3 text-xs text-text-secondary">
              <span>No commercial pricing offers are configured for {planCfg?.display_name || title} yet.</span>
              {!readOnly && onInitializeScaffold && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void onInitializeScaffold()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <PlusCircle size={13} />
                  <span>Initialize Default Offers</span>
                </button>
              )}
            </div>
          )}
          {planOffers.map((offer) => {
            const row = drafts[offer.id];
            if (!row) return null;
            const isAnnual = offer.billing_model === 'PREPAID_TERM';
            const isMonthlySub = offer.billing_model === 'SUBSCRIPTION';
            const rowListPrice = Number(row.reference_monthly_price || 0);
            const rowActualMonthlyDiscount = isMonthlySub
              ? computeMonthlyPromoDiscountPct(rowListPrice, Number(row.price_amount || 0))
              : 0;
            const rowPreview = isAnnual
              ? computeAnnualPreview(monthlyPrice, Number(row.price_amount || 0))
              : null;

            return (
              <div key={offer.id} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-text-primary">
                      {offer.offer_code}
                    </span>
                    <span className="px-2 py-0.5 rounded border border-border bg-bg-primary text-[11px] text-text-secondary">
                      {offer.billing_model} · {offer.renewal_mode}
                    </span>
                    {offer.is_online_checkout_allowed && (
                      <span className="px-2 py-0.5 rounded border border-sky-500/25 bg-sky-500/10 text-[11px] text-sky-600 dark:text-sky-400">
                        Online Checkout Eligible
                      </span>
                    )}
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => {
                        const discountNum = Number(row.discount_percentage || 0);
                        const priceNum = Number(row.price_amount);
                        const refListNum =
                          row.reference_monthly_price.trim() !== ''
                            ? Number(row.reference_monthly_price)
                            : isMonthlySub && discountNum === 0
                              ? priceNum
                              : undefined;
                        void onSaveOffer(offer.id, {
                          offer_name: row.offer_name.trim(),
                          price_amount: priceNum,
                          ...(isMonthlySub ? { reference_monthly_price: refListNum ?? null } : {}),
                          discount_percentage: discountNum,
                          renewal_price_policy: row.renewal_price_policy,
                          renewal_price_amount:
                            row.renewal_price_policy === 'FIXED_RENEWAL_PRICE' && row.renewal_price_amount.trim() !== ''
                              ? Number(row.renewal_price_amount)
                              : null,
                          is_available: row.is_available,
                          commercial_notes: row.commercial_notes.trim() || null
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                    >
                      <Save size={13} />
                      <span>Save {offer.offer_code}</span>
                    </button>
                  )}
                </div>

                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 ${
                    isMonthlySub ? 'lg:grid-cols-6' : 'lg:grid-cols-5'
                  } gap-3`}
                >
                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      Offer Label
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={row.offer_name}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [offer.id]: { ...prev[offer.id], offer_name: e.target.value }
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary disabled:opacity-60"
                    />
                  </div>

                  {isMonthlySub && (
                    <div>
                      <label className="block text-[11px] font-medium text-text-secondary mb-1">
                        List / Original ({offer.currency_code})
                      </label>
                      <input
                        type="number"
                        step={offer.currency_code === 'JPY' ? '1' : '0.01'}
                        min="0"
                        disabled={readOnly}
                        title="Regular non-promo monthly rate. Also used as the 12-month prepaid baseline."
                        value={row.reference_monthly_price}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [offer.id]: { ...prev[offer.id], reference_monthly_price: e.target.value }
                          }))
                        }
                        className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary tabular-nums disabled:opacity-60"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      {isMonthlySub ? `Promo / Price (${offer.currency_code})` : `Price (${offer.currency_code})`}
                    </label>
                    <input
                      type="number"
                      step={offer.currency_code === 'JPY' ? '1' : '0.01'}
                      min="0"
                      disabled={readOnly}
                      value={row.price_amount}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [offer.id]: { ...prev[offer.id], price_amount: e.target.value }
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary tabular-nums font-semibold disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      Discount (%)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="95"
                        disabled={readOnly || (!isAnnual && !isMonthlySub)}
                        title={
                          isAnnual
                            ? 'Press Enter to calculate the annual price from the List monthly baseline and this discount %.'
                            : isMonthlySub
                              ? 'Press Enter to calculate the discounted monthly price from List / Original Price. Does not change the 12-month prepaid baseline.'
                              : 'Discounts apply to monthly promotional or 12-month prepaid offers.'
                        }
                        value={row.discount_percentage}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [offer.id]: { ...prev[offer.id], discount_percentage: e.target.value }
                          }))
                        }
                        onKeyDown={(e) => {
                          if (readOnly || e.key !== 'Enter') return;
                          e.preventDefault();
                          const rawPct = Number(row.discount_percentage || 0);
                          if (!Number.isFinite(rawPct)) return;
                          const clampedPct = Math.min(95, Math.max(0, rawPct));
                          if (isAnnual) {
                            const calculatedAnnual = computeAnnualPriceFromDiscount(
                              monthlyPrice,
                              clampedPct,
                              offer.currency_code
                            );
                            if (calculatedAnnual === null) return;
                            setDrafts((prev) => ({
                              ...prev,
                              [offer.id]: {
                                ...prev[offer.id],
                                discount_percentage: String(clampedPct),
                                price_amount: String(calculatedAnnual)
                              }
                            }));
                          } else if (isMonthlySub) {
                            const listBase = rowListPrice > 0 ? rowListPrice : Number(row.price_amount || 0);
                            const calculatedMonthly = computeMonthlyPriceFromDiscount(
                              listBase,
                              clampedPct,
                              offer.currency_code
                            );
                            if (calculatedMonthly === null) return;
                            setDrafts((prev) => ({
                              ...prev,
                              [offer.id]: {
                                ...prev[offer.id],
                                reference_monthly_price: String(listBase),
                                discount_percentage: String(clampedPct),
                                price_amount: String(calculatedMonthly)
                              }
                            }));
                          }
                        }}
                        className="w-full rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary tabular-nums disabled:opacity-60"
                      />
                      {isAnnual && rowPreview && !readOnly && (
                        <button
                          type="button"
                          title="Sync percentage from current annual baseline"
                          onClick={() =>
                            setDrafts((prev) => ({
                              ...prev,
                              [offer.id]: {
                                ...prev[offer.id],
                                discount_percentage: String(rowPreview.actualDiscountPct)
                              }
                            }))
                          }
                          className="px-2 rounded-lg border border-border bg-bg-primary text-[11px] text-text-secondary hover:text-text-primary whitespace-nowrap"
                        >
                          Auto
                        </button>
                      )}
                      {isMonthlySub && !readOnly && (
                        <button
                          type="button"
                          title="Sync percentage from List / Original Price vs Promo Price"
                          onClick={() =>
                            setDrafts((prev) => ({
                              ...prev,
                              [offer.id]: {
                                ...prev[offer.id],
                                discount_percentage: String(rowActualMonthlyDiscount)
                              }
                            }))
                          }
                          className="px-2 rounded-lg border border-border bg-bg-primary text-[11px] text-text-secondary hover:text-text-primary whitespace-nowrap"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-text-secondary mb-1">
                      Renewal Policy
                    </label>
                    <select
                      disabled={readOnly}
                      value={row.renewal_price_policy}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [offer.id]: {
                            ...prev[offer.id],
                            renewal_price_policy: e.target.value as PmsPricingOffer['renewal_price_policy']
                          }
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-1.5 text-xs text-text-primary disabled:opacity-60"
                    >
                      <option value="SAME_AS_INITIAL">Same as Initial</option>
                      <option value="CURRENT_PUBLISHED_PRICE">Current Published Price</option>
                      <option value="FIXED_RENEWAL_PRICE">Fixed Renewal Price</option>
                    </select>
                  </div>

                  <div className="flex items-end justify-between gap-2 pb-1">
                    {row.renewal_price_policy === 'FIXED_RENEWAL_PRICE' ? (
                      <div className="w-full">
                        <label className="block text-[11px] font-medium text-text-secondary mb-1">
                          Fixed Renewal
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={readOnly}
                          value={row.renewal_price_amount}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [offer.id]: { ...prev[offer.id], renewal_price_amount: e.target.value }
                            }))
                          }
                          className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-1.5 text-xs text-text-primary tabular-nums"
                        />
                      </div>
                    ) : (
                      <label className="inline-flex items-center gap-2 text-xs text-text-primary cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={row.is_available}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [offer.id]: { ...prev[offer.id], is_available: e.target.checked }
                            }))
                          }
                          className="rounded border-border accent-accent"
                        />
                        <span>Offer Active</span>
                      </label>
                    )}
                  </div>
                </div>

                {isMonthlySub && Number(row.discount_percentage || 0) > 0 && rowListPrice > Number(row.price_amount || 0) && (
                  <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      Monthly Promo: {formatPmsMoney(Number(row.price_amount || 0), offer.currency_code)}/mo
                      {' '}(was {formatPmsMoney(rowListPrice, offer.currency_code)}/mo · {row.discount_percentage}% off)
                    </span>
                    <span>
                      · 12-month prepaid baseline stays {formatPmsMoney(monthlyPrice, offer.currency_code)}/mo
                    </span>
                  </div>
                )}

                {isAnnual && rowPreview && (
                  <div className="text-[11px] text-text-secondary flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                    <span>Effective Monthly: {formatPmsMoney(rowPreview.effectiveMonthly, offer.currency_code)}/mo</span>
                    <span>
                      Annual Savings vs 12× Baseline ({formatPmsMoney(monthlyPrice, offer.currency_code)}/mo):{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {formatPmsMoney(rowPreview.annualSavings, offer.currency_code)} ({rowPreview.actualDiscountPct}%)
                      </strong>
                    </span>
                    {annualAuto && annualManual && Number(annualAuto.price_amount) !== Number(annualManual.price_amount) && (
                      <span className="text-amber-600 dark:text-amber-400">
                        Note: Auto vs Manual annual offers currently differ in price.
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const freeOffer = offers.find((o) => o.offer_code === 'FREE_ACCESS');
  const freePlan = freeOffer ? planById.get(freeOffer.plan_id) : undefined;
  const freeCfg = freePlan ? cfgByPlanId.get(freePlan.id) : undefined;
  const paidPlan = accountPlans.find((p) => p.plan_code === 'PAID');
  const superPlan = accountPlans.find((p) => p.plan_code === 'SUPER_PAID');
  const paidOffersCount = paidPlan ? offers.filter((o) => o.plan_id === paidPlan.id).length : 0;
  const superOffersCount = superPlan ? offers.filter((o) => o.plan_id === superPlan.id).length : 0;
  const hasMissingOffers =
    !freeOffer || paidOffersCount < 3 || superOffersCount < 3 || !offers.some((o) => o.offer_code === 'ENTERPRISE_PER_SEAT');

  return (
    <div className="space-y-6">
      {readOnly && (
        <div className="rounded-xl border border-border bg-bg-surface px-4 py-3 flex items-center gap-2.5 text-xs text-text-secondary">
          <Lock size={14} className="text-amber-500 shrink-0" />
          <span>
            {isEditable
              ? 'Read-only access: your role does not permit commercial pricing mutations.'
              : `Version "${version.version_code}" is locked (${version.status}). Clone into a new Draft to edit prices.`}
          </span>
        </div>
      )}

      {!readOnly && hasMissingOffers && onInitializeScaffold && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-amber-700 dark:text-amber-300">
            This draft is missing one or more required plan configurations or commercial pricing offers ({offers.length}/8 offers present).
          </span>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void onInitializeScaffold()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
          >
            <PlusCircle size={13} />
            <span>Initialize Default Offers</span>
          </button>
        </div>
      )}

      {/* Fixed Free Tier Card */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-text-primary">
              {freeCfg?.display_name || 'Free'} (free_user) — Governed Zero-Price Entry Tier
            </h3>
            <span className="px-2 py-0.5 rounded border border-border bg-bg-primary text-[11px] font-mono text-text-secondary">
              {freeOffer ? 'FREE_ACCESS Locked' : 'FREE_ACCESS Not Initialized'}
            </span>
          </div>
          <p className="text-xs text-text-secondary">
            Zero price ({formatPmsMoney(0, version.currency_code)}), {liveFreeValidityDays ?? freeCfg?.validity_days ?? 7}-day evaluation validity (synced from EFME ENT-010 PT timezone), no online checkout required.
          </p>
        </div>
        <div className="text-right tabular-nums">
          <p className="text-lg font-bold text-text-primary">{formatPmsMoney(0, version.currency_code)}</p>
          <p className="text-[11px] text-text-secondary">{liveFreeValidityDays ?? freeCfg?.validity_days ?? 7} Days Validity (EFME ENT-010)</p>
        </div>
      </div>

      {renderPlanOffersSection('PAID', 'Professional (Paid)')}
      {renderPlanOffersSection('SUPER_PAID', 'Elite (Super Paid)')}
    </div>
  );
};
