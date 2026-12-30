import { loadGovernanceSettings } from "./auth.ts";
import {
  CUSTOMER_EFME_ROLES,
  INTERNAL_ADMIN_FEATURE_IDS,
  INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS,
  readLiveEfmeAndCatalog
} from "./efmeUoamsReader.ts";
import {
  calculateAnnualPricingBreakdown,
  calculateEnterpriseIndicativeTotal,
  normalizeCurrencyCode
} from "./monetary.ts";
import type { PmsGovernanceSettings, PmsPlanCode, SupabaseAdminLike } from "./types.ts";
import { loadFullVersionBundle, type ServiceResult } from "./versionService.ts";

interface CachedPublicationEntry {
  cacheKey: string;
  publicationId: string;
  contentHash: string;
  versionId: string;
  expiresAtMs: number;
  governance: PmsGovernanceSettings;
  bundle: NonNullable<Awaited<ReturnType<typeof loadFullVersionBundle>>>;
  plansById: Map<string, any>;
}

export interface PublicPricingHttpMeta {
  etag: string;
  cacheTtlSeconds: number;
  liveSyncEnabled: boolean;
  versionCode: string;
  publicationId: string;
}

export type PublicPricingServiceResult<T = unknown> = ServiceResult<T> & {
  httpMeta?: PublicPricingHttpMeta;
};

const VALID_PUBLIC_INCLUDES = new Set([
  "plans",
  "offers",
  "features",
  "usage",
  "enterprise",
  "content",
  "disclosures"
]);

const REQUIRED_PUBLIC_PLAN_CODES: readonly PmsPlanCode[] = [
  "FREE",
  "PAID",
  "SUPER_PAID",
  "ENTERPRISE"
];

const REQUIRED_ONLINE_OFFER_CODES = [
  "FREE_ACCESS",
  "PAID_MONTHLY",
  "PAID_ANNUAL_AUTO",
  "PAID_ANNUAL_MANUAL",
  "SUPER_PAID_MONTHLY",
  "SUPER_PAID_ANNUAL_AUTO",
  "SUPER_PAID_ANNUAL_MANUAL"
] as const;

let cachedPublicationSnapshot: CachedPublicationEntry | null = null;

export const invalidatePublicPricingCache = (): void => {
  cachedPublicationSnapshot = null;
};

const fnv1aHex = (input: string): string => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

const buildRenewalDisclosure = (offer: any, freeValidityDays = 7): string => {
  if (offer.billing_model === "FREE") {
    return `Free ${freeValidityDays}-day introductory evaluation. No payment required.`;
  }
  if (offer.billing_model === "OFFLINE_CONTRACT") {
    return "Offline Enterprise commercial contract executed directly with RevOS Sales.";
  }
  if (offer.billing_model === "SUBSCRIPTION") {
    return "Automatically renews every month until canceled.";
  }
  if (offer.billing_model === "PREPAID_TERM") {
    if (offer.renewal_mode === "AUTO") {
      return "12-month prepaid term. Automatically renews for another 12-month term unless canceled prior to renewal.";
    }
    return "12-month prepaid term. Manual renewal — does not auto-renew or charge automatically at term end.";
  }
  return "";
};

const mapFeatureToCategoryCode = (
  featureId: string,
  presentationsByFeatId: Map<string, any>,
  categoriesById: Map<string, any>
): string => {
  const pres = presentationsByFeatId.get(featureId);
  if (pres?.category_id) {
    const cat = categoriesById.get(String(pres.category_id));
    if (cat?.category_code) return String(cat.category_code);
  }
  if (["GTMOS-000", "LEAD-000", "PIPE-000"].includes(featureId)) return "CORE_ENGINES";
  if (featureId === "REV-000") return "REV_INT";
  if (featureId === "T-VE-000") return "VALUE_ENG";
  if (featureId.startsWith("GTMOS-")) return "GTMOS_ADV";
  if (featureId.startsWith("LEAD-")) return "LEAD_INT";
  if (featureId.startsWith("PIPE-")) return "PIPE_INT";
  return "CORE_ENGINES";
};

const resolveCellPresentationType = (cell: {
  value_numeric: number | null;
  value_text: string | null;
  is_unlimited: boolean;
}): "UNLIMITED" | "CONTRACT_BASED" | "CONFIGURED_QUANTITY" | "FIXED_QUANTITY" => {
  if (cell.is_unlimited) return "UNLIMITED";
  if (cell.value_numeric === null && cell.value_text) {
    const lowered = cell.value_text.toLowerCase();
    if (lowered.includes("contract") || lowered.includes("custom")) {
      return "CONTRACT_BASED";
    }
    return "CONFIGURED_QUANTITY";
  }
  if (cell.value_numeric !== null && cell.value_text) {
    return "CONFIGURED_QUANTITY";
  }
  return "FIXED_QUANTITY";
};

const extractPlainContentText = (body: unknown): string | null => {
  if (!body) return null;
  if (typeof body === "string") return body;
  if (typeof body === "object" && !Array.isArray(body)) {
    const text = (body as Record<string, unknown>).text;
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  return null;
};

export const getPublicPricingPayload = async (
  adminSupabase: SupabaseAdminLike,
  params: {
    currency?: string | null;
    locale?: string | null;
    include?: string | null;
    bypass_cache?: boolean;
  } = {}
): Promise<PublicPricingServiceResult> => {
  const rawCurrency = params.currency ? String(params.currency).trim() : null;
  if (rawCurrency) {
    const normalized = normalizeCurrencyCode(rawCurrency);
    if (!normalized) {
      return {
        ok: false,
        status: 400,
        code: "PMS_INVALID_INPUT",
        message: `Unsupported currency parameter "${rawCurrency}".`
      };
    }
  }

  const rawLocale = params.locale ? String(params.locale).trim() : "";
  if (rawLocale && !/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(rawLocale)) {
    return {
      ok: false,
      status: 400,
      code: "PMS_INVALID_INPUT",
      message: "Invalid locale query parameter format."
    };
  }
  const locale = rawLocale ? rawLocale.slice(0, 20) : "en-US";
  const effectiveLocale = "en-US";

  let includeSet: Set<string> | null = null;
  if (params.include !== undefined && params.include !== null && String(params.include).trim() !== "") {
    const requestedTokens = String(params.include)
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (requestedTokens.length === 0) {
      return {
        ok: false,
        status: 400,
        code: "PMS_INVALID_INPUT",
        message: "Empty include query parameter."
      };
    }
    const invalidTokens = requestedTokens.filter((t) => !VALID_PUBLIC_INCLUDES.has(t));
    if (invalidTokens.length > 0) {
      return {
        ok: false,
        status: 400,
        code: "PMS_INVALID_INPUT",
        message: `Unsupported include section(s): ${invalidTokens.join(", ")}.`
      };
    }
    includeSet = new Set(requestedTokens);
  }

  const nowMs = Date.now();
  let entry =
    !params.bypass_cache &&
    cachedPublicationSnapshot &&
    cachedPublicationSnapshot.expiresAtMs > nowMs
      ? cachedPublicationSnapshot
      : null;

  if (!entry) {
    const governance = await loadGovernanceSettings(adminSupabase);

    // Resolve ONLY the ACTIVE publication from pms_pricing_publications
    const { data: activePub, error: pubErr } = await adminSupabase
      .from("pms_pricing_publications")
      .select("id, pricing_version_id, publication_status, published_at, content_hash")
      .eq("publication_status", "ACTIVE")
      .maybeSingle();

    if (pubErr) {
      return {
        ok: false,
        status: 500,
        code: "PMS_DATA_RETRIEVAL_FAILED",
        message: "Unable to retrieve public pricing configuration."
      };
    }

    if (!activePub) {
      return {
        ok: false,
        status: 404,
        code: "PMS_NO_ACTIVE_PUBLICATION",
        message: "Pricing is temporarily unavailable while updates are finalized. Please contact RevOS Sales.",
        details: [{ contact_sales_route: "/about/contact" }]
      };
    }

    const bundle = await loadFullVersionBundle(adminSupabase, String(activePub.pricing_version_id));
    if (!bundle || bundle.version.status !== "PUBLISHED" || bundle.version.withdrawn_at) {
      return {
        ok: false,
        status: 404,
        code: "PMS_NO_ACTIVE_PUBLICATION",
        message: "No active published pricing configuration is currently effective.",
        details: [{ contact_sales_route: "/about/contact" }]
      };
    }

    // Verify effective date window
    const effFrom = bundle.version.effective_from ? new Date(bundle.version.effective_from).getTime() : null;
    const effUntil = bundle.version.effective_until ? new Date(bundle.version.effective_until).getTime() : null;
    if ((effFrom && nowMs < effFrom) || (effUntil && nowMs >= effUntil)) {
      return {
        ok: false,
        status: 404,
        code: "PMS_NO_ACTIVE_PUBLICATION",
        message: "Current pricing publication is outside its active effective schedule.",
        details: [{ contact_sales_route: "/about/contact" }]
      };
    }

    const { data: plans, error: plansErr } = await adminSupabase
      .from("pms_account_plans")
      .select("id, plan_code, efme_role_key, account_category, display_order")
      .order("display_order", { ascending: true });

    if (plansErr) {
      return {
        ok: false,
        status: 500,
        code: "PMS_DATA_RETRIEVAL_FAILED",
        message: "Unable to retrieve plan catalog for active publication."
      };
    }

    const plansById = new Map<string, any>((plans || []).map((p: any) => [String(p.id), p]));
    const ttlSeconds = Math.max(0, Number(governance.public_cache_ttl_seconds ?? 60));
    const ttlMs = ttlSeconds * 1000;

    entry = {
      cacheKey: `${activePub.id}:${activePub.content_hash}`,
      publicationId: String(activePub.id),
      contentHash: String(activePub.content_hash || bundle.version.id),
      versionId: String(bundle.version.id),
      expiresAtMs: nowMs + ttlMs,
      governance,
      bundle,
      plansById
    };

    if (ttlMs > 0) {
      cachedPublicationSnapshot = entry;
    }
  }

  const { bundle, governance, plansById, publicationId, contentHash } = entry;
  const version = bundle.version;
  const publishedCurrency = String(
    version.currency_code || governance.default_currency_code || "USD"
  ).toUpperCase();
  const liveSyncEnabled = governance.allow_live_efme_matrix_sync !== false;
  const cacheTtlSeconds = Math.max(0, Number(governance.public_cache_ttl_seconds ?? 60));

  // Confirmed Hybrid Real-Time EFME Sync: read live catalog & role matrices on request
  const liveEfme = await readLiveEfmeAndCatalog(adminSupabase, {
    hideInternalRateLimits: governance.hide_internal_rate_limits
  });

  // Assemble pricing_plans (strictly excluding internal audit/admin fields)
  const visiblePlanConfigs = (bundle.plan_configs || [])
    .filter((pc: any) => pc.is_visible !== false && String(pc.pricing_version_id || version.id) === String(version.id))
    .sort((a: any, b: any) => Number(a.display_order) - Number(b.display_order));

  const benefitByPlanId = new Map<string, any[]>();
  for (const b of bundle.benefit_profiles || []) {
    if (b.is_visible === false) continue;
    const pid = String(b.plan_id);
    if (!benefitByPlanId.has(pid)) benefitByPlanId.set(pid, []);
    benefitByPlanId.get(pid)!.push({
      benefit_code: b.benefit_code,
      benefit_title: b.benefit_title,
      benefit_description: b.benefit_description,
      benefit_category: b.benefit_category,
      display_order: Number(b.display_order)
    });
  }

  const liveEnt10 = liveEfme.entitlements.find((e) => e.id === "ENT-010");
  const rawLiveFreeDays = liveEnt10?.role_values?.free_user?.value_numeric;
  const liveFreeValidityDays =
    liveSyncEnabled &&
    rawLiveFreeDays !== null &&
    rawLiveFreeDays !== undefined &&
    Number.isFinite(Number(rawLiveFreeDays)) &&
    Number(rawLiveFreeDays) >= 1
      ? Math.round(Number(rawLiveFreeDays))
      : null;

  const pricingPlans = visiblePlanConfigs.map((pc: any) => {
    const planMeta = plansById.get(String(pc.plan_id)) || {};
    const planCode = String(planMeta.plan_code || "");
    const resolvedValidityDays =
      planCode === "FREE" && liveFreeValidityDays !== null
        ? liveFreeValidityDays
        : pc.validity_days !== null && pc.validity_days !== undefined
          ? Number(pc.validity_days)
          : null;
    return {
      plan_code: planCode,
      efme_role_key: planMeta.efme_role_key || null,
      display_name: pc.display_name,
      short_description: pc.short_description,
      long_description: pc.long_description,
      target_customer_description: pc.target_customer_description,
      value_proposition: pc.value_proposition,
      display_badge: pc.display_badge,
      highlighted: Boolean(pc.highlighted),
      display_order: Number(pc.display_order),
      validity_days: resolvedValidityDays,
      cta_label: pc.cta_label,
      cta_route: pc.cta_route ?? "",
      benefits: (benefitByPlanId.get(String(pc.plan_id)) || []).sort(
        (a, b) => a.display_order - b.display_order
      )
    };
  });

  // Assemble commercial_offers with backend-calculated annual breakdowns (excluding internal commercial_notes)
  const availableOffers = (bundle.offers || [])
    .filter(
      (o: any) =>
        o.is_available !== false &&
        String(o.pricing_version_id || version.id) === String(version.id)
    )
    .sort((a: any, b: any) => Number(a.display_order) - Number(b.display_order));

  const monthlyByPlanCode = new Map<string, number>();
  for (const o of availableOffers) {
    const baseline =
      o.reference_monthly_price !== null &&
      o.reference_monthly_price !== undefined &&
      Number(o.reference_monthly_price) > 0
        ? Number(o.reference_monthly_price)
        : Number(o.price_amount);
    if (o.offer_code === "PAID_MONTHLY") monthlyByPlanCode.set("PAID", baseline);
    if (o.offer_code === "SUPER_PAID_MONTHLY") monthlyByPlanCode.set("SUPER_PAID", baseline);
  }

  const commercialOffers = availableOffers.map((o: any) => {
    const planMeta = plansById.get(String(o.plan_id)) || {};
    const planCode = String(planMeta.plan_code || "");
    const priceAmount = Number(o.price_amount);
    const discountPct = Number(o.discount_percentage ?? 0);
    const rawRefMonthly =
      o.reference_monthly_price !== null && o.reference_monthly_price !== undefined
        ? Number(o.reference_monthly_price)
        : null;
    const refMonthly = rawRefMonthly ?? monthlyByPlanCode.get(planCode) ?? null;

    const originalPriceAmount =
      o.billing_model === "SUBSCRIPTION" &&
      discountPct > 0 &&
      rawRefMonthly !== null &&
      rawRefMonthly > priceAmount
        ? rawRefMonthly
        : null;

    const annualBreakdown =
      o.billing_model === "PREPAID_TERM" && refMonthly !== null
        ? calculateAnnualPricingBreakdown({
            monthlyPrice: refMonthly,
            annualPrice: priceAmount,
            configuredDiscountPercentage: discountPct,
            currencyCode: String(o.currency_code || publishedCurrency)
          })
        : null;

    const renewalPeriodMonths =
      o.renewal_mode === "AUTO"
        ? o.billing_interval === "ANNUAL"
          ? 12
          : 1
        : null;

    return {
      offer_code: o.offer_code,
      plan_code: planCode,
      entitlement_profile: planMeta.efme_role_key || null,
      offer_name: o.offer_name,
      billing_model: o.billing_model,
      billing_interval: o.billing_interval,
      term_months: o.term_months !== null && o.term_months !== undefined ? Number(o.term_months) : null,
      renewal_mode: o.renewal_mode,
      renewal_period_months: renewalPeriodMonths,
      price_amount: priceAmount,
      original_price_amount: originalPriceAmount,
      currency_code: o.currency_code,
      tax_display: "EXCLUSIVE" as const,
      price_unit: o.price_unit,
      price_reference_period: o.price_reference_period,
      discount_percentage: discountPct,
      effective_monthly_equivalent: annualBreakdown?.effective_monthly_equivalent ?? null,
      annual_reference_total: annualBreakdown?.annual_reference_total ?? null,
      annual_savings: annualBreakdown?.annual_savings ?? null,
      renewal_price_policy: o.renewal_price_policy,
      renewal_disclosure: buildRenewalDisclosure(
        o,
        liveFreeValidityDays ??
          pricingPlans.find((p) => p.plan_code === "FREE")?.validity_days ??
          7
      ),
      online_checkout_allowed:
        Boolean(o.is_online_checkout_allowed) && planCode !== "ENTERPRISE" && planCode !== "FREE",
      display_order: Number(o.display_order)
    };
  });

  // Enterprise per-seat pricing section (strictly online_checkout: false; supports Contact Sales-only mode)
  const enterpriseOffer = availableOffers.find((o: any) => o.offer_code === "ENTERPRISE_PER_SEAT");
  const entCfg = bundle.enterprise_config;
  const indicativePricingApproved = Boolean(
    entCfg &&
      Number(entCfg.indicative_price_per_seat) > 0 &&
      (enterpriseOffer ? enterpriseOffer.is_available !== false : true)
  );

  const enterprisePricing = indicativePricingApproved
    ? {
        pricing_model: "PER_SEAT" as const,
        commercial_model: "OFFLINE_CONTRACT" as const,
        indicative_pricing_available: true,
        online_checkout: false as const,
        indicative_price_per_seat: Number(entCfg.indicative_price_per_seat),
        currency_code: entCfg.currency_code,
        tax_display: "EXCLUSIVE" as const,
        reference_period: entCfg.reference_period,
        minimum_term_months: Number(entCfg.minimum_term_months),
        prepaid_required: Boolean(entCfg.prepaid_required),
        minimum_seats: Number(entCfg.minimum_seats),
        default_seats: Number(entCfg.default_seats),
        maximum_display_seats:
          entCfg.maximum_display_seats !== null && entCfg.maximum_display_seats !== undefined
            ? Number(entCfg.maximum_display_seats)
            : null,
        show_calculator: Boolean(entCfg.show_calculator),
        indicative_total: calculateEnterpriseIndicativeTotal({
          pricePerSeat: Number(entCfg.indicative_price_per_seat),
          seats: Number(entCfg.default_seats),
          referencePeriod: entCfg.reference_period,
          minimumTermMonths: Number(entCfg.minimum_term_months),
          currencyCode: String(entCfg.currency_code || publishedCurrency)
        }),
        pricing_disclaimer: entCfg.pricing_disclaimer,
        cta_label: entCfg.contact_sales_label || "Contact Sales",
        cta_route: entCfg.contact_sales_route || "/about/contact"
      }
    : {
        pricing_model: "CONTACT_SALES_ONLY" as const,
        commercial_model: "OFFLINE_CONTRACT" as const,
        indicative_pricing_available: false,
        online_checkout: false as const,
        pricing_disclaimer: entCfg?.pricing_disclaimer || null,
        cta_label: entCfg?.contact_sales_label || "Contact Sales",
        cta_route: entCfg?.contact_sales_route || "/about/contact"
      };

  // Feature Comparison Matrix (Hybrid Live EFME Matrix + Version Presentation Categories/Copy)
  const visibleCategories = (bundle.feature_categories || [])
    .filter((c: any) => c.is_visible !== false)
    .sort((a: any, b: any) => Number(a.display_order) - Number(b.display_order));
  const categoriesById = new Map<string, any>(visibleCategories.map((c: any) => [String(c.id), c]));

  const featurePresById = new Map<string, any>(
    (bundle.feature_presentations || []).map((fp: any) => [String(fp.feature_id), fp])
  );

  const groupedFeatures = new Map<string, any[]>();
  for (const cat of visibleCategories) {
    groupedFeatures.set(String(cat.category_code), []);
  }

  for (const liveFeat of liveEfme.customer_features) {
    const fid = String(liveFeat.id);
    // Double belt-and-suspenders guard excluding PA-001 & PA-002
    if (INTERNAL_ADMIN_FEATURE_IDS.has(fid)) continue;

    const pres = featurePresById.get(fid);
    if (!liveSyncEnabled && !pres) continue;
    if (pres && (pres.is_visible === false || pres.is_customer_facing === false)) {
      continue;
    }

    const catCode = mapFeatureToCategoryCode(fid, featurePresById, categoriesById);
    if (!groupedFeatures.has(catCode)) {
      groupedFeatures.set(catCode, []);
    }

    groupedFeatures.get(catCode)!.push({
      feature_id: fid,
      feature_key: liveFeat.feature_key,
      display_name: pres?.display_name || liveFeat.feature_name,
      short_description: pres?.short_description ?? liveFeat.description ?? null,
      detailed_description: pres?.detailed_description ?? null,
      display_order: Number(pres?.display_order ?? liveFeat.display_order ?? 999),
      eligibility: {
        FREE: Boolean(liveFeat.role_eligibility?.free_user),
        PAID: Boolean(liveFeat.role_eligibility?.paid_user),
        SUPER_PAID: Boolean(liveFeat.role_eligibility?.super_paid_user),
        ENTERPRISE: Boolean(liveFeat.role_eligibility?.enterprise_user)
      }
    });
  }

  const knownCatCodes = new Set(visibleCategories.map((c: any) => String(c.category_code)));
  const featureComparisonCategories = [
    ...visibleCategories.map((cat: any) => ({
      category_code: cat.category_code,
      category_name: cat.category_name,
      category_description: cat.category_description,
      display_order: Number(cat.display_order),
      features: (groupedFeatures.get(String(cat.category_code)) || []).sort(
        (a, b) => a.display_order - b.display_order
      )
    })),
    ...Array.from(groupedFeatures.entries())
      .filter(([code, feats]) => !knownCatCodes.has(code) && feats.length > 0)
      .map(([code, feats], idx) => ({
        category_code: code,
        category_name: code.replace(/_/g, " "),
        category_description: null,
        display_order: visibleCategories.length + idx + 1,
        features: feats.sort((a, b) => a.display_order - b.display_order)
      }))
  ].filter((cat: any) => cat.features.length > 0);

  // Usage Entitlement Comparison Matrix (Live EFME values + Version presentation metadata, hiding RPM/RPD)
  const entPresById = new Map<string, any>(
    (bundle.entitlement_presentations || []).map((ep: any) => [String(ep.entitlement_id), ep])
  );

  const usageEntitlements = liveEfme.customer_entitlements
    .filter((liveEnt) => {
      if (
        governance.hide_internal_rate_limits &&
        INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS.has(liveEnt.id)
      ) {
        return false;
      }
      const pres = entPresById.get(liveEnt.id);
      if (!liveSyncEnabled && !pres) return false;
      if (pres && (pres.is_internal_only === true || pres.is_visible === false)) {
        return false;
      }
      return true;
    })
    .map((liveEnt) => {
      const pres = entPresById.get(liveEnt.id);
      const valuesByPlan: Record<string, any> = {};
      const roleToPlan: Record<string, string> = {
        free_user: "FREE",
        paid_user: "PAID",
        super_paid_user: "SUPER_PAID",
        enterprise_user: "ENTERPRISE"
      };
      for (const role of CUSTOMER_EFME_ROLES) {
        const cell = liveEnt.role_values[role];
        valuesByPlan[roleToPlan[role]] = {
          value_numeric: cell.value_numeric,
          value_text: cell.value_text,
          is_unlimited: cell.is_unlimited,
          display_value: cell.display_value,
          presentation_type: resolveCellPresentationType(cell)
        };
      }

      const entPresentationType = Object.values(valuesByPlan).some((v: any) => v.presentation_type === "UNLIMITED")
        ? "UNLIMITED"
        : Object.values(valuesByPlan).some((v: any) => v.presentation_type === "CONTRACT_BASED")
        ? "CONTRACT_BASED"
        : Object.values(valuesByPlan).some((v: any) => v.presentation_type === "CONFIGURED_QUANTITY")
        ? "CONFIGURED_QUANTITY"
        : "FIXED_QUANTITY";

      return {
        entitlement_id: liveEnt.id,
        entitlement_key: liveEnt.entitlement_key,
        display_name: pres?.display_name || liveEnt.entitlement_name,
        short_description: pres?.short_description ?? liveEnt.description ?? null,
        unit_display_label: pres?.unit_display_label ?? liveEnt.unit_label ?? null,
        period_label: pres?.period_label ?? null,
        presentation_type: entPresentationType,
        seat_scalable: liveEnt.seat_scalable,
        enterprise_scaling_note: liveEnt.seat_scalable
          ? pres?.enterprise_scaling_note || "Scales linearly per purchased Enterprise seat"
          : null,
        display_order: Number(pres?.display_order ?? liveEnt.display_order ?? 999),
        values: valuesByPlan
      };
    })
    .sort((a, b) => a.display_order - b.display_order);

  // DOC-09 §23.4 Partial Data / Single-Version Consistency Safeguard
  const returnedPlanCodes = new Set(pricingPlans.map((p) => p.plan_code));
  const missingPlanCodes = REQUIRED_PUBLIC_PLAN_CODES.filter((code) => !returnedPlanCodes.has(code));
  const returnedOfferCodes = new Set(commercialOffers.map((o) => o.offer_code));
  const missingOfferCodes = REQUIRED_ONLINE_OFFER_CODES.filter((code) => !returnedOfferCodes.has(code));
  const leakedInternalFeature = featureComparisonCategories.some((c) =>
    c.features.some((f: any) => INTERNAL_ADMIN_FEATURE_IDS.has(String(f.feature_id)))
  );

  if (
    missingPlanCodes.length > 0 ||
    missingOfferCodes.length > 0 ||
    featureComparisonCategories.length === 0 ||
    usageEntitlements.length === 0 ||
    leakedInternalFeature
  ) {
    return {
      ok: false,
      status: 500,
      code: "PMS_PUBLIC_DATA_INCOMPLETE",
      message: "Pricing information is temporarily unavailable while configuration consistency is verified."
    };
  }

  // Verified Enterprise Organizational Capabilities (strictly VERIFIED & source_verified & visible)
  const enterpriseCapabilities = (bundle.enterprise_capabilities || [])
    .filter(
      (c: any) =>
        c.is_visible === true &&
        c.implementation_status === "VERIFIED" &&
        c.source_verified === true
    )
    .sort((a: any, b: any) => Number(a.display_order) - Number(b.display_order))
    .map((c: any) => ({
      capability_code: c.capability_code,
      capability_name: c.capability_name,
      capability_description: c.capability_description,
      source_system: "UOAMS" as const,
      verification_status: "VERIFIED" as const,
      display_order: Number(c.display_order)
    }));

  // Public Page Contents (grouped cleanly + ordered list)
  const visibleContents = (bundle.page_contents || [])
    .filter((c: any) => c.is_visible !== false)
    .sort((a: any, b: any) => Number(a.display_order) - Number(b.display_order))
    .map((c: any) => ({
      content_key: c.content_key,
      content_type: c.content_type,
      content_title: c.content_title,
      content_body: c.content_body,
      display_location: c.display_location,
      display_order: Number(c.display_order)
    }));

  const contentByKey: Record<string, any> = {};
  for (const item of visibleContents) {
    contentByKey[item.content_key] = item;
  }

  const freePlanConfig = pricingPlans.find((p) => p.plan_code === "FREE");
  const legalDisclosures = {
    tax_display: "EXCLUSIVE" as const,
    free_validity_days: freePlanConfig?.validity_days ?? 7,
    annual_discount_notice: extractPlainContentText(
      contentByKey.ANNUAL_DISCOUNT_EXPLANATION?.content_body
    ),
    renewal_notice: extractPlainContentText(
      contentByKey.SUBSCRIPTION_RENEWAL_EXPLANATION?.content_body
    ),
    enterprise_disclaimer:
      enterprisePricing.pricing_disclaimer ??
      extractPlainContentText(contentByKey.ENTERPRISE_PRICING_DISCLAIMER?.content_body),
    terms_notice: extractPlainContentText(contentByKey.PRICING_TERMS_NOTICE?.content_body),
    legal_links: {
      terms_of_service: "/terms-of-service",
      privacy_policy: "/privacy-policy",
      refund_policy: "/refund-policy",
      contact_sales: enterprisePricing.cta_route || "/about/contact"
    }
  };

  // Compute deterministic publication + live EFME ETag so If-None-Match detects both new PMS versions & live EFME flips
  const liveSignature = JSON.stringify({
    f: featureComparisonCategories.map((c) =>
      c.features.map((f: any) => [f.feature_id, f.eligibility])
    ),
    u: usageEntitlements.map((u) => [u.entitlement_id, u.values]),
    inc: includeSet ? Array.from(includeSet).sort() : "all",
    cur: publishedCurrency,
    reqCur: rawCurrency ? rawCurrency.toUpperCase() : publishedCurrency,
    loc: locale
  });
  const etag = `W/"${publicationId.slice(0, 8)}-${contentHash.slice(0, 12)}-${fnv1aHex(liveSignature)}"`;

  const responseData: Record<string, unknown> = {
    metadata: {
      pricing_version_id: version.id,
      version_code: version.version_code,
      version_name: version.version_name,
      publication_id: publicationId,
      publication_status: "PUBLISHED",
      published_at: version.published_at,
      effective_from: version.effective_from ?? null,
      effective_until: version.effective_until ?? null,
      currency_code: publishedCurrency,
      requested_currency: rawCurrency ? rawCurrency.toUpperCase() : publishedCurrency,
      currency_fallback_applied: Boolean(
        rawCurrency && rawCurrency.toUpperCase() !== publishedCurrency
      ),
      locale: effectiveLocale,
      requested_locale: locale,
      locale_fallback_applied: locale !== effectiveLocale,
      tax_display: "EXCLUSIVE",
      live_efme_sync_enabled: liveSyncEnabled,
      cache_ttl_seconds: cacheTtlSeconds,
      generated_at: new Date().toISOString()
    }
  };

  const want = (key: string) => !includeSet || includeSet.has(key);
  if (want("plans")) responseData.pricing_plans = pricingPlans;
  if (want("offers")) responseData.commercial_offers = commercialOffers;
  if (want("enterprise")) {
    responseData.enterprise_pricing = enterprisePricing;
    responseData.enterprise_capabilities = { capabilities: enterpriseCapabilities };
  }
  if (want("features")) {
    responseData.feature_comparison = { categories: featureComparisonCategories };
  }
  if (want("usage")) {
    responseData.usage_comparison = { entitlements: usageEntitlements };
  }
  if (want("content")) {
    responseData.page_content = {
      items: visibleContents,
      by_key: contentByKey
    };
  }
  if (want("disclosures")) {
    responseData.legal_disclosures = legalDisclosures;
  }

  return {
    ok: true,
    status: 200,
    message: "Active published pricing configuration retrieved.",
    data: responseData,
    httpMeta: {
      etag,
      cacheTtlSeconds,
      liveSyncEnabled,
      versionCode: String(version.version_code),
      publicationId
    }
  };
};
