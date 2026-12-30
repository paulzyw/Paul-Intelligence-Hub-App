// Self-contained Supabase Edge Function bundle (generated from supabase/functions/_shared/pms/).
// Zero relative imports so it deploys cleanly via Supabase Dashboard, Management API, or CLI.

// pms-public-entry.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// supabase/functions/_shared/pms/types.ts
var PMS_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, if-none-match",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "ETag, X-PMS-Version"
};
var jsonOk = (data, message = "Operation completed successfully", status = 200, extraHeaders = {}) => new Response(
  JSON.stringify({
    success: true,
    data,
    message
  }),
  {
    status,
    headers: { ...PMS_CORS_HEADERS, "Content-Type": "application/json", ...extraHeaders }
  }
);
var jsonErr = (code, message, status = 400, details = [], extraHeaders = {}) => new Response(
  JSON.stringify({
    success: false,
    error: {
      code,
      message,
      details
    }
  }),
  {
    status,
    headers: { ...PMS_CORS_HEADERS, "Content-Type": "application/json", ...extraHeaders }
  }
);

// supabase/functions/_shared/pms/auth.ts
var DEFAULT_GOVERNANCE_SETTINGS = {
  setting_key: "global_pms_policy",
  require_maker_checker: false,
  default_currency_code: "USD",
  allow_live_efme_matrix_sync: true,
  hide_internal_rate_limits: true,
  public_cache_ttl_seconds: 60
};
var loadGovernanceSettings = async (adminSupabase) => {
  try {
    const { data, error } = await adminSupabase.from("pms_governance_settings").select("*").eq("setting_key", "global_pms_policy").maybeSingle();
    if (error || !data) {
      return { ...DEFAULT_GOVERNANCE_SETTINGS };
    }
    return {
      setting_key: String(data.setting_key || "global_pms_policy"),
      require_maker_checker: Boolean(data.require_maker_checker),
      default_currency_code: String(data.default_currency_code || "USD").toUpperCase(),
      allow_live_efme_matrix_sync: data.allow_live_efme_matrix_sync !== false,
      hide_internal_rate_limits: data.hide_internal_rate_limits !== false,
      public_cache_ttl_seconds: Number(data.public_cache_ttl_seconds ?? 60),
      updated_by: data.updated_by ?? null,
      updated_at: data.updated_at ?? void 0
    };
  } catch {
    return { ...DEFAULT_GOVERNANCE_SETTINGS };
  }
};

// supabase/functions/_shared/pms/efmeUoamsReader.ts
var CUSTOMER_EFME_ROLES = [
  "free_user",
  "paid_user",
  "super_paid_user",
  "enterprise_user"
];
var INTERNAL_ADMIN_FEATURE_IDS = /* @__PURE__ */ new Set(["PA-001", "PA-002"]);
var INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS = /* @__PURE__ */ new Set(["ENT-008", "ENT-009"]);
var formatEntitlementCellDisplay = (valueNumeric, valueText, isUnlimited, seatScalable, role, entitlementId) => {
  if (isUnlimited) return "Unlimited";
  const text = valueText ? String(valueText).trim() : "";
  if (text && (valueNumeric === null || valueNumeric === void 0)) {
    return text;
  }
  if (valueNumeric !== null && valueNumeric !== void 0) {
    const formatted = Number(valueNumeric).toLocaleString("en-US");
    if (role === "enterprise_user" && seatScalable) {
      return `${formatted} / seat`;
    }
    if (entitlementId === "ENT-007") {
      return `${formatted} days`;
    }
    if (entitlementId === "ENT-010" && role === "free_user") {
      return `${formatted} days`;
    }
    return text ? `${formatted} (${text})` : formatted;
  }
  if (entitlementId === "ENT-010") {
    return role === "free_user" ? "7 days" : "Purchased Period";
  }
  return text || "Configured";
};
var readLiveEfmeAndCatalog = async (adminSupabase, options = {}) => {
  const hideInternalRateLimits = options.hideInternalRateLimits !== false;
  const [
    { data: featureCatalog, error: fcErr },
    { data: roleFeatureMatrix, error: rfmErr },
    { data: entitlementCatalog, error: ecErr },
    { data: roleEntitlementMatrix, error: remErr }
  ] = await Promise.all([
    adminSupabase.from("feature_catalog").select("id, feature_key, feature_name, category, description, display_order").order("display_order", { ascending: true }),
    adminSupabase.from("role_feature_matrix").select("role, feature_id, is_enabled").in("role", [...CUSTOMER_EFME_ROLES]),
    adminSupabase.from("entitlement_catalog").select("id, entitlement_key, entitlement_name, category, value_type, seat_scalable, unit_label, display_order, description").order("display_order", { ascending: true }),
    adminSupabase.from("role_entitlement_matrix").select("role, entitlement_id, numeric_value, period_mode, period_days, period_label").in("role", [...CUSTOMER_EFME_ROLES])
  ]);
  if (fcErr) {
    throw new Error(`Failed reading live feature_catalog: ${fcErr.message}`);
  }
  if (rfmErr) {
    throw new Error(`Failed reading live role_feature_matrix: ${rfmErr.message}`);
  }
  if (ecErr) {
    throw new Error(`Failed reading live entitlement_catalog: ${ecErr.message}`);
  }
  if (remErr) {
    throw new Error(`Failed reading live role_entitlement_matrix: ${remErr.message}`);
  }
  const featureMatrixIndex = /* @__PURE__ */ new Map();
  for (const cell of roleFeatureMatrix || []) {
    const role = String(cell.role || "");
    const featId = String(cell.feature_id || "");
    if (featId && role) {
      featureMatrixIndex.set(`${role}::${featId}`, Boolean(cell.is_enabled));
    }
  }
  const entMatrixIndex = /* @__PURE__ */ new Map();
  for (const cell of roleEntitlementMatrix || []) {
    const role = String(cell.role || "");
    const entId = String(cell.entitlement_id || "");
    if (entId && role) {
      entMatrixIndex.set(`${role}::${entId}`, cell);
    }
  }
  const features = (featureCatalog || []).map((row) => {
    const id = String(row.id);
    const isInternal = INTERNAL_ADMIN_FEATURE_IDS.has(id);
    const eligibility = {
      free_user: isInternal ? false : Boolean(featureMatrixIndex.get(`free_user::${id}`)),
      paid_user: isInternal ? false : Boolean(featureMatrixIndex.get(`paid_user::${id}`)),
      super_paid_user: isInternal ? false : Boolean(featureMatrixIndex.get(`super_paid_user::${id}`)),
      enterprise_user: isInternal ? false : Boolean(featureMatrixIndex.get(`enterprise_user::${id}`))
    };
    return {
      id,
      feature_key: String(row.feature_key || ""),
      feature_name: String(row.feature_name || id),
      category: String(row.category || "Functional Engine"),
      description: row.description ?? null,
      display_order: Number(row.display_order ?? 999),
      is_internal_admin_only: isInternal,
      role_eligibility: eligibility
    };
  });
  const entitlements = (entitlementCatalog || []).map((row) => {
    const id = String(row.id);
    const seatScalable = Boolean(row.seat_scalable);
    const isInternal = INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS.has(id);
    const roleValues = {};
    for (const role of CUSTOMER_EFME_ROLES) {
      const cell = entMatrixIndex.get(`${role}::${id}`);
      const valueNumeric = cell?.numeric_value !== null && cell?.numeric_value !== void 0 ? Number(cell.numeric_value) : cell?.period_days !== null && cell?.period_days !== void 0 ? Number(cell.period_days) : null;
      const valueText = cell?.period_label ? String(cell.period_label) : cell?.period_mode === "purchased_period" ? "Purchased Period" : cell?.period_mode === "configurable" ? "Configurable" : cell?.period_mode === "fixed_days" && cell?.period_days !== null && cell?.period_days !== void 0 ? `${Number(cell.period_days)} days` : null;
      const isUnlimited = false;
      roleValues[role] = {
        value_numeric: valueNumeric,
        value_text: valueText,
        is_unlimited: isUnlimited,
        display_value: formatEntitlementCellDisplay(
          valueNumeric,
          valueText,
          isUnlimited,
          seatScalable,
          role,
          id
        )
      };
    }
    const derivedResetCadence = id === "ENT-001" ? "Monthly reset (PT)" : id === "ENT-008" ? "Per minute" : id === "ENT-009" ? "Per day (PT)" : row.category ? String(row.category) : null;
    return {
      id,
      entitlement_key: String(row.entitlement_key || ""),
      entitlement_name: String(row.entitlement_name || id),
      description: row.description ?? null,
      unit_label: row.unit_label ?? null,
      value_type: String(row.value_type || "numeric"),
      reset_cadence: derivedResetCadence,
      seat_scalable: seatScalable,
      display_order: Number(row.display_order ?? 999),
      is_internal_rate_limit: isInternal,
      role_values: roleValues
    };
  });
  const customerFeatures = features.filter((f) => !f.is_internal_admin_only);
  const customerEntitlements = entitlements.filter(
    (e) => !(hideInternalRateLimits && e.is_internal_rate_limit)
  );
  return {
    fetched_at: (/* @__PURE__ */ new Date()).toISOString(),
    roles: CUSTOMER_EFME_ROLES,
    features,
    customer_features: customerFeatures,
    entitlements,
    customer_entitlements: customerEntitlements,
    excluded_internal_feature_ids: Array.from(INTERNAL_ADMIN_FEATURE_IDS),
    hidden_internal_entitlement_ids: hideInternalRateLimits ? Array.from(INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS) : []
  };
};

// supabase/functions/_shared/pms/monetary.ts
var SUPPORTED_CURRENCIES = /* @__PURE__ */ new Set([
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "SGD",
  "JPY",
  "CNY"
]);
var ZERO_DECIMAL_CURRENCIES = /* @__PURE__ */ new Set(["JPY"]);
var getCurrencyExponent = (currencyCode) => {
  const norm = String(currencyCode || "USD").trim().toUpperCase();
  return ZERO_DECIMAL_CURRENCIES.has(norm) ? 0 : 2;
};
var normalizeCurrencyCode = (raw, fallback = "USD") => {
  const code = String(raw ?? fallback).trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || !SUPPORTED_CURRENCIES.has(code)) {
    return null;
  }
  return code;
};
var toMinorUnits = (amount, currencyCode = "USD") => {
  if (amount === null || amount === void 0 || amount === "") return null;
  const parsed = typeof amount === "number" ? amount : Number(String(amount).trim());
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const factor = Math.pow(10, getCurrencyExponent(currencyCode));
  return Math.round((parsed + Number.EPSILON) * factor);
};
var calculateAnnualPricingBreakdown = (params) => {
  const currency = normalizeCurrencyCode(params.currencyCode || "USD") || "USD";
  const exp = getCurrencyExponent(currency);
  const factor = Math.pow(10, exp);
  const monthlyMinor = toMinorUnits(params.monthlyPrice, currency) ?? 0;
  const annualMinor = toMinorUnits(params.annualPrice, currency) ?? 0;
  const annualRefMinor = monthlyMinor * 12;
  const savingsMinor = Math.max(0, annualRefMinor - annualMinor);
  const monthlyEqMinor = Math.round(annualMinor / 12);
  const actualDiscountPct = annualRefMinor > 0 ? Number(((annualRefMinor - annualMinor) / annualRefMinor * 100).toFixed(2)) : 0;
  const targetDiscountPct = params.configuredDiscountPercentage !== void 0 && params.configuredDiscountPercentage !== null ? Number(Number(params.configuredDiscountPercentage).toFixed(2)) : actualDiscountPct;
  const expectedDiscountedMinor = annualRefMinor > 0 ? Math.round(annualRefMinor * (1 - targetDiscountPct / 100)) : 0;
  const roundingDeltaMinor = Math.abs(annualMinor - expectedDiscountedMinor);
  return {
    currency_code: currency,
    monthly_reference_price: Number((monthlyMinor / factor).toFixed(exp)),
    annual_reference_total: Number((annualRefMinor / factor).toFixed(exp)),
    annual_prepaid_price: Number((annualMinor / factor).toFixed(exp)),
    annual_savings: Number((savingsMinor / factor).toFixed(exp)),
    effective_monthly_equivalent: Number((monthlyEqMinor / factor).toFixed(exp)),
    actual_discount_percentage: actualDiscountPct,
    configured_discount_percentage: targetDiscountPct,
    expected_discounted_price: Number((expectedDiscountedMinor / factor).toFixed(exp)),
    rounding_delta: Number((roundingDeltaMinor / factor).toFixed(exp))
  };
};
var calculateEnterpriseIndicativeTotal = (params) => {
  const currency = normalizeCurrencyCode(params.currencyCode || "USD") || "USD";
  const exp = getCurrencyExponent(currency);
  const factor = Math.pow(10, exp);
  const seatPriceMinor = toMinorUnits(params.pricePerSeat, currency) ?? 0;
  const seats = Math.max(1, Math.round(params.seats));
  const minMonths = Math.max(1, Math.round(params.minimumTermMonths ?? 24));
  const perPeriodMinor = seatPriceMinor * seats;
  const termMultiplier = params.referencePeriod === "YEAR" ? Math.max(1, Math.ceil(minMonths / 12)) : minMonths;
  const minCommitmentMinor = perPeriodMinor * termMultiplier;
  return {
    currency_code: currency,
    indicative_price_per_seat: Number((seatPriceMinor / factor).toFixed(exp)),
    seats,
    reference_period: params.referencePeriod,
    minimum_term_months: minMonths,
    per_period_total: Number((perPeriodMinor / factor).toFixed(exp)),
    minimum_commitment_total: Number((minCommitmentMinor / factor).toFixed(exp))
  };
};

// supabase/functions/_shared/pms/versionService.ts
var loadFullVersionBundle = async (adminSupabase, pricingVersionId) => {
  const { data: version, error: versionErr } = await adminSupabase.from("pms_pricing_versions").select("*").eq("id", pricingVersionId).maybeSingle();
  if (versionErr) {
    throw new Error(`Failed loading pricing version: ${versionErr.message}`);
  }
  if (!version) {
    return null;
  }
  const [
    { data: planConfigs },
    { data: offers },
    { data: enterpriseConfigs },
    { data: benefitProfiles },
    { data: featureCategories },
    { data: featurePresentations },
    { data: entitlementPresentations },
    { data: orgCapabilities },
    { data: pageContents },
    { data: reconciliationLogs },
    { data: publications }
  ] = await Promise.all([
    adminSupabase.from("pms_plan_version_configs").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_pricing_offers").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_enterprise_pricing_configs").select("*").eq("pricing_version_id", pricingVersionId),
    adminSupabase.from("pms_plan_benefit_profiles").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_feature_categories").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_plan_feature_presentations").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_plan_entitlement_presentations").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_enterprise_capability_presentations").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_pricing_page_contents").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_pricing_reconciliation_logs").select("*").eq("pricing_version_id", pricingVersionId).order("created_at", { ascending: false }).limit(10),
    adminSupabase.from("pms_pricing_publications").select("*").eq("pricing_version_id", pricingVersionId).order("published_at", { ascending: false })
  ]);
  return {
    version,
    plan_configs: planConfigs || [],
    offers: offers || [],
    enterprise_config: Array.isArray(enterpriseConfigs) ? enterpriseConfigs[0] || null : null,
    benefit_profiles: benefitProfiles || [],
    feature_categories: featureCategories || [],
    feature_presentations: featurePresentations || [],
    entitlement_presentations: entitlementPresentations || [],
    enterprise_capabilities: orgCapabilities || [],
    page_contents: pageContents || [],
    reconciliation_logs: reconciliationLogs || [],
    publications: publications || []
  };
};

// supabase/functions/_shared/pms/publicPricingService.ts
var VALID_PUBLIC_INCLUDES = /* @__PURE__ */ new Set([
  "plans",
  "offers",
  "features",
  "usage",
  "enterprise",
  "content",
  "disclosures"
]);
var REQUIRED_PUBLIC_PLAN_CODES = [
  "FREE",
  "PAID",
  "SUPER_PAID",
  "ENTERPRISE"
];
var REQUIRED_ONLINE_OFFER_CODES = [
  "FREE_ACCESS",
  "PAID_MONTHLY",
  "PAID_ANNUAL_AUTO",
  "PAID_ANNUAL_MANUAL",
  "SUPER_PAID_MONTHLY",
  "SUPER_PAID_ANNUAL_AUTO",
  "SUPER_PAID_ANNUAL_MANUAL"
];
var cachedPublicationSnapshot = null;
var fnv1aHex = (input) => {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};
var buildRenewalDisclosure = (offer, freeValidityDays = 7) => {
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
    return "12-month prepaid term. Manual renewal \u2014 does not auto-renew or charge automatically at term end.";
  }
  return "";
};
var mapFeatureToCategoryCode = (featureId, presentationsByFeatId, categoriesById) => {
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
var resolveCellPresentationType = (cell) => {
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
var extractPlainContentText = (body) => {
  if (!body) return null;
  if (typeof body === "string") return body;
  if (typeof body === "object" && !Array.isArray(body)) {
    const text = body.text;
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  return null;
};
var getPublicPricingPayload = async (adminSupabase, params = {}) => {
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
  let includeSet = null;
  if (params.include !== void 0 && params.include !== null && String(params.include).trim() !== "") {
    const requestedTokens = String(params.include).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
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
  let entry = !params.bypass_cache && cachedPublicationSnapshot && cachedPublicationSnapshot.expiresAtMs > nowMs ? cachedPublicationSnapshot : null;
  if (!entry) {
    const governance2 = await loadGovernanceSettings(adminSupabase);
    const { data: activePub, error: pubErr } = await adminSupabase.from("pms_pricing_publications").select("id, pricing_version_id, publication_status, published_at, content_hash").eq("publication_status", "ACTIVE").maybeSingle();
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
    const bundle2 = await loadFullVersionBundle(adminSupabase, String(activePub.pricing_version_id));
    if (!bundle2 || bundle2.version.status !== "PUBLISHED" || bundle2.version.withdrawn_at) {
      return {
        ok: false,
        status: 404,
        code: "PMS_NO_ACTIVE_PUBLICATION",
        message: "No active published pricing configuration is currently effective.",
        details: [{ contact_sales_route: "/about/contact" }]
      };
    }
    const effFrom = bundle2.version.effective_from ? new Date(bundle2.version.effective_from).getTime() : null;
    const effUntil = bundle2.version.effective_until ? new Date(bundle2.version.effective_until).getTime() : null;
    if (effFrom && nowMs < effFrom || effUntil && nowMs >= effUntil) {
      return {
        ok: false,
        status: 404,
        code: "PMS_NO_ACTIVE_PUBLICATION",
        message: "Current pricing publication is outside its active effective schedule.",
        details: [{ contact_sales_route: "/about/contact" }]
      };
    }
    const { data: plans, error: plansErr } = await adminSupabase.from("pms_account_plans").select("id, plan_code, efme_role_key, account_category, display_order").order("display_order", { ascending: true });
    if (plansErr) {
      return {
        ok: false,
        status: 500,
        code: "PMS_DATA_RETRIEVAL_FAILED",
        message: "Unable to retrieve plan catalog for active publication."
      };
    }
    const plansById2 = new Map((plans || []).map((p) => [String(p.id), p]));
    const ttlSeconds = Math.max(0, Number(governance2.public_cache_ttl_seconds ?? 60));
    const ttlMs = ttlSeconds * 1e3;
    entry = {
      cacheKey: `${activePub.id}:${activePub.content_hash}`,
      publicationId: String(activePub.id),
      contentHash: String(activePub.content_hash || bundle2.version.id),
      versionId: String(bundle2.version.id),
      expiresAtMs: nowMs + ttlMs,
      governance: governance2,
      bundle: bundle2,
      plansById: plansById2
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
  const liveEfme = await readLiveEfmeAndCatalog(adminSupabase, {
    hideInternalRateLimits: governance.hide_internal_rate_limits
  });
  const visiblePlanConfigs = (bundle.plan_configs || []).filter((pc) => pc.is_visible !== false && String(pc.pricing_version_id || version.id) === String(version.id)).sort((a, b) => Number(a.display_order) - Number(b.display_order));
  const benefitByPlanId = /* @__PURE__ */ new Map();
  for (const b of bundle.benefit_profiles || []) {
    if (b.is_visible === false) continue;
    const pid = String(b.plan_id);
    if (!benefitByPlanId.has(pid)) benefitByPlanId.set(pid, []);
    benefitByPlanId.get(pid).push({
      benefit_code: b.benefit_code,
      benefit_title: b.benefit_title,
      benefit_description: b.benefit_description,
      benefit_category: b.benefit_category,
      display_order: Number(b.display_order)
    });
  }
  const liveEnt10 = liveEfme.entitlements.find((e) => e.id === "ENT-010");
  const rawLiveFreeDays = liveEnt10?.role_values?.free_user?.value_numeric;
  const liveFreeValidityDays = liveSyncEnabled && rawLiveFreeDays !== null && rawLiveFreeDays !== void 0 && Number.isFinite(Number(rawLiveFreeDays)) && Number(rawLiveFreeDays) >= 1 ? Math.round(Number(rawLiveFreeDays)) : null;
  const pricingPlans = visiblePlanConfigs.map((pc) => {
    const planMeta = plansById.get(String(pc.plan_id)) || {};
    const planCode = String(planMeta.plan_code || "");
    const resolvedValidityDays = planCode === "FREE" && liveFreeValidityDays !== null ? liveFreeValidityDays : pc.validity_days !== null && pc.validity_days !== void 0 ? Number(pc.validity_days) : null;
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
  const availableOffers = (bundle.offers || []).filter(
    (o) => o.is_available !== false && String(o.pricing_version_id || version.id) === String(version.id)
  ).sort((a, b) => Number(a.display_order) - Number(b.display_order));
  const monthlyByPlanCode = /* @__PURE__ */ new Map();
  for (const o of availableOffers) {
    const baseline = o.reference_monthly_price !== null && o.reference_monthly_price !== void 0 && Number(o.reference_monthly_price) > 0 ? Number(o.reference_monthly_price) : Number(o.price_amount);
    if (o.offer_code === "PAID_MONTHLY") monthlyByPlanCode.set("PAID", baseline);
    if (o.offer_code === "SUPER_PAID_MONTHLY") monthlyByPlanCode.set("SUPER_PAID", baseline);
  }
  const commercialOffers = availableOffers.map((o) => {
    const planMeta = plansById.get(String(o.plan_id)) || {};
    const planCode = String(planMeta.plan_code || "");
    const priceAmount = Number(o.price_amount);
    const discountPct = Number(o.discount_percentage ?? 0);
    const rawRefMonthly = o.reference_monthly_price !== null && o.reference_monthly_price !== void 0 ? Number(o.reference_monthly_price) : null;
    const refMonthly = rawRefMonthly ?? monthlyByPlanCode.get(planCode) ?? null;
    const originalPriceAmount = o.billing_model === "SUBSCRIPTION" && discountPct > 0 && rawRefMonthly !== null && rawRefMonthly > priceAmount ? rawRefMonthly : null;
    const annualBreakdown = o.billing_model === "PREPAID_TERM" && refMonthly !== null ? calculateAnnualPricingBreakdown({
      monthlyPrice: refMonthly,
      annualPrice: priceAmount,
      configuredDiscountPercentage: discountPct,
      currencyCode: String(o.currency_code || publishedCurrency)
    }) : null;
    const renewalPeriodMonths = o.renewal_mode === "AUTO" ? o.billing_interval === "ANNUAL" ? 12 : 1 : null;
    return {
      offer_code: o.offer_code,
      plan_code: planCode,
      entitlement_profile: planMeta.efme_role_key || null,
      offer_name: o.offer_name,
      billing_model: o.billing_model,
      billing_interval: o.billing_interval,
      term_months: o.term_months !== null && o.term_months !== void 0 ? Number(o.term_months) : null,
      renewal_mode: o.renewal_mode,
      renewal_period_months: renewalPeriodMonths,
      price_amount: priceAmount,
      original_price_amount: originalPriceAmount,
      currency_code: o.currency_code,
      tax_display: "EXCLUSIVE",
      price_unit: o.price_unit,
      price_reference_period: o.price_reference_period,
      discount_percentage: discountPct,
      effective_monthly_equivalent: annualBreakdown?.effective_monthly_equivalent ?? null,
      annual_reference_total: annualBreakdown?.annual_reference_total ?? null,
      annual_savings: annualBreakdown?.annual_savings ?? null,
      renewal_price_policy: o.renewal_price_policy,
      renewal_disclosure: buildRenewalDisclosure(
        o,
        liveFreeValidityDays ?? pricingPlans.find((p) => p.plan_code === "FREE")?.validity_days ?? 7
      ),
      online_checkout_allowed: Boolean(o.is_online_checkout_allowed) && planCode !== "ENTERPRISE" && planCode !== "FREE",
      display_order: Number(o.display_order)
    };
  });
  const enterpriseOffer = availableOffers.find((o) => o.offer_code === "ENTERPRISE_PER_SEAT");
  const entCfg = bundle.enterprise_config;
  const indicativePricingApproved = Boolean(
    entCfg && Number(entCfg.indicative_price_per_seat) > 0 && (enterpriseOffer ? enterpriseOffer.is_available !== false : true)
  );
  const enterprisePricing = indicativePricingApproved ? {
    pricing_model: "PER_SEAT",
    commercial_model: "OFFLINE_CONTRACT",
    indicative_pricing_available: true,
    online_checkout: false,
    indicative_price_per_seat: Number(entCfg.indicative_price_per_seat),
    currency_code: entCfg.currency_code,
    tax_display: "EXCLUSIVE",
    reference_period: entCfg.reference_period,
    minimum_term_months: Number(entCfg.minimum_term_months),
    prepaid_required: Boolean(entCfg.prepaid_required),
    minimum_seats: Number(entCfg.minimum_seats),
    default_seats: Number(entCfg.default_seats),
    maximum_display_seats: entCfg.maximum_display_seats !== null && entCfg.maximum_display_seats !== void 0 ? Number(entCfg.maximum_display_seats) : null,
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
  } : {
    pricing_model: "CONTACT_SALES_ONLY",
    commercial_model: "OFFLINE_CONTRACT",
    indicative_pricing_available: false,
    online_checkout: false,
    pricing_disclaimer: entCfg?.pricing_disclaimer || null,
    cta_label: entCfg?.contact_sales_label || "Contact Sales",
    cta_route: entCfg?.contact_sales_route || "/about/contact"
  };
  const visibleCategories = (bundle.feature_categories || []).filter((c) => c.is_visible !== false).sort((a, b) => Number(a.display_order) - Number(b.display_order));
  const categoriesById = new Map(visibleCategories.map((c) => [String(c.id), c]));
  const featurePresById = new Map(
    (bundle.feature_presentations || []).map((fp) => [String(fp.feature_id), fp])
  );
  const groupedFeatures = /* @__PURE__ */ new Map();
  for (const cat of visibleCategories) {
    groupedFeatures.set(String(cat.category_code), []);
  }
  for (const liveFeat of liveEfme.customer_features) {
    const fid = String(liveFeat.id);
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
    groupedFeatures.get(catCode).push({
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
  const knownCatCodes = new Set(visibleCategories.map((c) => String(c.category_code)));
  const featureComparisonCategories = [
    ...visibleCategories.map((cat) => ({
      category_code: cat.category_code,
      category_name: cat.category_name,
      category_description: cat.category_description,
      display_order: Number(cat.display_order),
      features: (groupedFeatures.get(String(cat.category_code)) || []).sort(
        (a, b) => a.display_order - b.display_order
      )
    })),
    ...Array.from(groupedFeatures.entries()).filter(([code, feats]) => !knownCatCodes.has(code) && feats.length > 0).map(([code, feats], idx) => ({
      category_code: code,
      category_name: code.replace(/_/g, " "),
      category_description: null,
      display_order: visibleCategories.length + idx + 1,
      features: feats.sort((a, b) => a.display_order - b.display_order)
    }))
  ].filter((cat) => cat.features.length > 0);
  const entPresById = new Map(
    (bundle.entitlement_presentations || []).map((ep) => [String(ep.entitlement_id), ep])
  );
  const usageEntitlements = liveEfme.customer_entitlements.filter((liveEnt) => {
    if (governance.hide_internal_rate_limits && INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS.has(liveEnt.id)) {
      return false;
    }
    const pres = entPresById.get(liveEnt.id);
    if (!liveSyncEnabled && !pres) return false;
    if (pres && (pres.is_internal_only === true || pres.is_visible === false)) {
      return false;
    }
    return true;
  }).map((liveEnt) => {
    const pres = entPresById.get(liveEnt.id);
    const valuesByPlan = {};
    const roleToPlan = {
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
    const entPresentationType = Object.values(valuesByPlan).some((v) => v.presentation_type === "UNLIMITED") ? "UNLIMITED" : Object.values(valuesByPlan).some((v) => v.presentation_type === "CONTRACT_BASED") ? "CONTRACT_BASED" : Object.values(valuesByPlan).some((v) => v.presentation_type === "CONFIGURED_QUANTITY") ? "CONFIGURED_QUANTITY" : "FIXED_QUANTITY";
    return {
      entitlement_id: liveEnt.id,
      entitlement_key: liveEnt.entitlement_key,
      display_name: pres?.display_name || liveEnt.entitlement_name,
      short_description: pres?.short_description ?? liveEnt.description ?? null,
      unit_display_label: pres?.unit_display_label ?? liveEnt.unit_label ?? null,
      period_label: pres?.period_label ?? null,
      presentation_type: entPresentationType,
      seat_scalable: liveEnt.seat_scalable,
      enterprise_scaling_note: liveEnt.seat_scalable ? pres?.enterprise_scaling_note || "Scales linearly per purchased Enterprise seat" : null,
      display_order: Number(pres?.display_order ?? liveEnt.display_order ?? 999),
      values: valuesByPlan
    };
  }).sort((a, b) => a.display_order - b.display_order);
  const returnedPlanCodes = new Set(pricingPlans.map((p) => p.plan_code));
  const missingPlanCodes = REQUIRED_PUBLIC_PLAN_CODES.filter((code) => !returnedPlanCodes.has(code));
  const returnedOfferCodes = new Set(commercialOffers.map((o) => o.offer_code));
  const missingOfferCodes = REQUIRED_ONLINE_OFFER_CODES.filter((code) => !returnedOfferCodes.has(code));
  const leakedInternalFeature = featureComparisonCategories.some(
    (c) => c.features.some((f) => INTERNAL_ADMIN_FEATURE_IDS.has(String(f.feature_id)))
  );
  if (missingPlanCodes.length > 0 || missingOfferCodes.length > 0 || featureComparisonCategories.length === 0 || usageEntitlements.length === 0 || leakedInternalFeature) {
    return {
      ok: false,
      status: 500,
      code: "PMS_PUBLIC_DATA_INCOMPLETE",
      message: "Pricing information is temporarily unavailable while configuration consistency is verified."
    };
  }
  const enterpriseCapabilities = (bundle.enterprise_capabilities || []).filter(
    (c) => c.is_visible === true && c.implementation_status === "VERIFIED" && c.source_verified === true
  ).sort((a, b) => Number(a.display_order) - Number(b.display_order)).map((c) => ({
    capability_code: c.capability_code,
    capability_name: c.capability_name,
    capability_description: c.capability_description,
    source_system: "UOAMS",
    verification_status: "VERIFIED",
    display_order: Number(c.display_order)
  }));
  const visibleContents = (bundle.page_contents || []).filter((c) => c.is_visible !== false).sort((a, b) => Number(a.display_order) - Number(b.display_order)).map((c) => ({
    content_key: c.content_key,
    content_type: c.content_type,
    content_title: c.content_title,
    content_body: c.content_body,
    display_location: c.display_location,
    display_order: Number(c.display_order)
  }));
  const contentByKey = {};
  for (const item of visibleContents) {
    contentByKey[item.content_key] = item;
  }
  const freePlanConfig = pricingPlans.find((p) => p.plan_code === "FREE");
  const legalDisclosures = {
    tax_display: "EXCLUSIVE",
    free_validity_days: freePlanConfig?.validity_days ?? 7,
    annual_discount_notice: extractPlainContentText(
      contentByKey.ANNUAL_DISCOUNT_EXPLANATION?.content_body
    ),
    renewal_notice: extractPlainContentText(
      contentByKey.SUBSCRIPTION_RENEWAL_EXPLANATION?.content_body
    ),
    enterprise_disclaimer: enterprisePricing.pricing_disclaimer ?? extractPlainContentText(contentByKey.ENTERPRISE_PRICING_DISCLAIMER?.content_body),
    terms_notice: extractPlainContentText(contentByKey.PRICING_TERMS_NOTICE?.content_body),
    legal_links: {
      terms_of_service: "/terms-of-service",
      privacy_policy: "/privacy-policy",
      refund_policy: "/refund-policy",
      contact_sales: enterprisePricing.cta_route || "/about/contact"
    }
  };
  const liveSignature = JSON.stringify({
    f: featureComparisonCategories.map(
      (c) => c.features.map((f) => [f.feature_id, f.eligibility])
    ),
    u: usageEntitlements.map((u) => [u.entitlement_id, u.values]),
    inc: includeSet ? Array.from(includeSet).sort() : "all",
    cur: publishedCurrency,
    reqCur: rawCurrency ? rawCurrency.toUpperCase() : publishedCurrency,
    loc: locale
  });
  const etag = `W/"${publicationId.slice(0, 8)}-${contentHash.slice(0, 12)}-${fnv1aHex(liveSignature)}"`;
  const responseData = {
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
      generated_at: (/* @__PURE__ */ new Date()).toISOString()
    }
  };
  const want = (key) => !includeSet || includeSet.has(key);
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

// supabase/functions/_shared/pms/publicRouter.ts
var buildPublicCacheControl = (params) => {
  if (params.bypassCache || params.cacheTtlSeconds <= 0) {
    return "no-store";
  }
  if (params.liveSyncEnabled) {
    const sMaxAge = Math.min(params.cacheTtlSeconds, 30);
    return `public, max-age=0, s-maxage=${sMaxAge}, must-revalidate`;
  }
  const swr = Math.min(params.cacheTtlSeconds * 2, 300);
  return `public, max-age=${params.cacheTtlSeconds}, stale-while-revalidate=${swr}`;
};
var handlePublicPricingRequest = async (req, adminSupabase) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      status: 200,
      headers: {
        ...PMS_CORS_HEADERS,
        "X-Content-Type-Options": "nosniff"
      }
    });
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return jsonErr("PMS_INVALID_INPUT", "Only GET and POST requests are supported.", 405, [], {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
  }
  try {
    let currency = null;
    let locale = null;
    let include = null;
    let bypassCache = false;
    if (req.method === "GET") {
      const url = new URL(req.url);
      currency = url.searchParams.get("currency");
      locale = url.searchParams.get("locale");
      include = url.searchParams.get("include");
      bypassCache = url.searchParams.get("refresh") === "true";
    } else {
      const rawBody = await req.text();
      if (rawBody.trim()) {
        let body;
        try {
          body = JSON.parse(rawBody);
        } catch {
          return jsonErr("PMS_INVALID_INPUT", "Malformed JSON request body.", 400, [], {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff"
          });
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return jsonErr("PMS_INVALID_INPUT", "Request body must be a JSON object.", 400, [], {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff"
          });
        }
        currency = body.currency ?? null;
        locale = body.locale ?? null;
        include = body.include ?? null;
        bypassCache = Boolean(body.refresh);
      }
    }
    const result = await getPublicPricingPayload(adminSupabase, {
      currency,
      locale,
      include,
      bypass_cache: bypassCache
    });
    if (!result.ok) {
      return jsonErr(
        result.code || "PMS_INTERNAL_ERROR",
        result.message,
        result.status,
        result.details || [],
        {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      );
    }
    const meta = result.httpMeta;
    const cacheControl = buildPublicCacheControl({
      bypassCache,
      cacheTtlSeconds: meta?.cacheTtlSeconds ?? 60,
      liveSyncEnabled: meta?.liveSyncEnabled ?? true
    });
    const responseHeaders = {
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
      Vary: "Accept-Encoding, Origin"
    };
    if (meta?.etag) {
      responseHeaders.ETag = meta.etag;
    }
    if (meta?.versionCode) {
      responseHeaders["X-PMS-Version"] = meta.versionCode;
    }
    const ifNoneMatch = req.headers.get("if-none-match");
    if (!bypassCache && meta?.etag && ifNoneMatch && ifNoneMatch.trim() === meta.etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ...PMS_CORS_HEADERS,
          ...responseHeaders
        }
      });
    }
    return jsonOk(result.data, result.message, 200, responseHeaders);
  } catch (err) {
    return jsonErr(
      "PMS_INTERNAL_ERROR",
      err?.message ? "Unable to process public pricing request." : "Unexpected error loading public pricing.",
      500,
      [],
      {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    );
  }
};

// pms-public-entry.ts
var getEnv = (key) => {
  try {
    return Deno.env.get(key) || "";
  } catch {
    return "";
  }
};
serve(async (req) => {
  const supabaseUrl = getEnv("SUPABASE_URL").trim();
  const anonKey = getEnv("SUPABASE_ANON_KEY").trim();
  const serviceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY").trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonErr("PMS_INTERNAL_ERROR", "Server configuration incomplete for Pricing Management service.", 500, [], {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
  }
  const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return await handlePublicPricingRequest(req, adminSupabase);
});
