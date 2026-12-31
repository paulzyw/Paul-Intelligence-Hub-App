import { recordPmsAuditEvent } from "./audit.ts";
import { inspectUoamsCapabilities, readLiveEfmeAndCatalog } from "./efmeUoamsReader.ts";
import { normalizeCurrencyCode, validateOfferCommercialRules } from "./monetary.ts";
import type { PmsAuthContext, PmsGovernanceSettings, SupabaseAdminLike } from "./types.ts";
import {
  checkOptimisticConcurrency,
  isSafeCtaRoute,
  isValidVersionCode,
  sanitizeContentBody,
  sanitizeOptionalText,
  sanitizePlainText
} from "./validators.ts";

const LOCKED_VERSION_STATUSES = new Set([
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
  "SUPERSEDED",
  "WITHDRAWN",
  "ARCHIVED"
]);

const EDITABLE_VERSION_STATUSES = new Set(["DRAFT", "VALIDATED"]);

export interface ServiceResult<T = unknown> {
  ok: boolean;
  status: number;
  code?: string;
  message: string;
  data?: T;
  details?: unknown[];
}

const okResult = <T>(data: T, message = "Success", status = 200): ServiceResult<T> => ({
  ok: true,
  status,
  message,
  data
});

const errResult = (
  code: string,
  message: string,
  status = 400,
  details: unknown[] = []
): ServiceResult<any> => ({
  ok: false,
  status,
  code,
  message,
  details
});

const stripTimestampColumnsForClone = <T extends Record<string, any>>(row: T): Omit<T, "id" | "created_at" | "updated_at"> => {
  const { id: _id, created_at: _c, updated_at: _u, ...rest } = row;
  return rest;
};

const DEFAULT_PMS_FEATURE_CATEGORIES = [
  {
    category_code: "CORE_ENGINES",
    category_name: "Core Revenue Engines",
    category_description: "Foundational structured engines powering GTM, qualification, pipeline assessment, and value engineering.",
    display_order: 1
  },
  {
    category_code: "GTMOS_ADV",
    category_name: "GTMOS Advanced Capabilities",
    category_description: "AI synthesis, ICP/persona regeneration, GTM simulation, advisor, and executive reporting.",
    display_order: 2
  },
  {
    category_code: "LEAD_INT",
    category_name: "Lead Qualification Intelligence",
    category_description: "Question-level AI signal audits across MQL, SQL, and OQ stages plus executive insights.",
    display_order: 3
  },
  {
    category_code: "PIPE_INT",
    category_name: "Pipeline Assessment Intelligence",
    category_description: "SWOT/TOWS strategic diagnostics, winning strategy playbooks, signal audits, and business case integration.",
    display_order: 4
  },
  {
    category_code: "REV_INT",
    category_name: "Revenue Intelligence",
    category_description: "Multi-pipeline executive trajectory modeling and cross-portfolio intelligence.",
    display_order: 5
  },
  {
    category_code: "VALUE_ENG",
    category_name: "Value Engineering",
    category_description: "Commercial business-case modeling and ROI realization.",
    display_order: 6
  },
  {
    category_code: "USAGE_ALLOWANCES",
    category_name: "Usage & Account Allowances",
    category_description: "EFME-governed AI credit allowances, entity quotas, seat licensing, and validity rules.",
    display_order: 7
  },
  {
    category_code: "ENTERPRISE_ORG",
    category_name: "Enterprise Organizational Capabilities",
    category_description: "Verified UOAMS multi-user organization, hierarchy, and governance capabilities.",
    display_order: 8
  }
] as const;

const resolveCategoryCodeForFeature = (featureId: string): string => {
  if (featureId === "GTMOS-000" || featureId === "LEAD-000" || featureId === "PIPE-000") {
    return "CORE_ENGINES";
  }
  if (featureId === "REV-000") return "REV_INT";
  if (featureId === "T-VE-000") return "VALUE_ENG";
  if (featureId.startsWith("GTMOS-")) return "GTMOS_ADV";
  if (featureId.startsWith("LEAD-")) return "LEAD_INT";
  if (featureId.startsWith("PIPE-")) return "PIPE_INT";
  return "CORE_ENGINES";
};

const syncMissingCatalogPresentationsForVersion = async (
  adminSupabase: SupabaseAdminLike,
  pricingVersionId: string,
  options: { ensureDefaultCategories?: boolean } = {}
): Promise<{ added_feature_ids: string[]; added_entitlement_ids: string[] }> => {
  const { data: existingCatsRaw } = await adminSupabase
    .from("pms_feature_categories")
    .select("*")
    .eq("pricing_version_id", pricingVersionId)
    .order("display_order", { ascending: true });

  let categories: any[] = Array.isArray(existingCatsRaw) ? [...existingCatsRaw] : [];
  const existingCatCodes = new Set(categories.map((c: any) => String(c.category_code)));

  if (options.ensureDefaultCategories) {
    const missingCats = DEFAULT_PMS_FEATURE_CATEGORIES.filter(
      (c) => !existingCatCodes.has(c.category_code)
    ).map((c) => ({
      pricing_version_id: pricingVersionId,
      category_code: c.category_code,
      category_name: c.category_name,
      category_description: c.category_description,
      display_order: c.display_order,
      is_visible: true
    }));

    if (missingCats.length > 0) {
      const { error: catErr } = await adminSupabase
        .from("pms_feature_categories")
        .insert(missingCats);
      if (catErr) {
        throw new Error(`Initializing default feature categories failed: ${catErr.message}`);
      }
      const { data: reloadedCats } = await adminSupabase
        .from("pms_feature_categories")
        .select("*")
        .eq("pricing_version_id", pricingVersionId)
        .order("display_order", { ascending: true });
      categories = Array.isArray(reloadedCats) ? reloadedCats : categories;
    }
  }

  const categoryByCode = new Map<string, string>(
    categories.map((c: any) => [String(c.category_code), String(c.id)])
  );
  const fallbackCategoryId = categories[0]?.id ? String(categories[0].id) : null;

  const [
    { data: liveFeatures },
    { data: existingFeatureRows },
    { data: liveEntitlements },
    { data: existingEntitlementRows }
  ] = await Promise.all([
    adminSupabase.from("feature_catalog").select("*").order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_plan_feature_presentations")
      .select("id, feature_id, display_order")
      .eq("pricing_version_id", pricingVersionId),
    adminSupabase.from("entitlement_catalog").select("*").order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_plan_entitlement_presentations")
      .select("id, entitlement_id")
      .eq("pricing_version_id", pricingVersionId)
  ]);

  const nowIso = new Date().toISOString();
  const existingFeatIds = new Set(
    (existingFeatureRows || []).map((r: any) => String(r.feature_id))
  );
  const addedFeatureIds: string[] = [];

  if (Array.isArray(liveFeatures) && liveFeatures.length > 0 && fallbackCategoryId) {
    const missingFeatRows = liveFeatures
      .filter((fc: any) => fc?.id && !existingFeatIds.has(String(fc.id)))
      .map((fc: any, idx: number) => {
        const featId = String(fc.id);
        const isInternalAdmin = featId === "PA-001" || featId === "PA-002";
        const catId = categoryByCode.get(resolveCategoryCodeForFeature(featId)) || fallbackCategoryId;
        addedFeatureIds.push(featId);
        return {
          pricing_version_id: pricingVersionId,
          feature_id: featId,
          category_id: catId,
          display_name: String(fc.feature_name || featId),
          short_description: fc.description ?? null,
          detailed_description: fc.description ?? null,
          display_order: Number(fc.display_order ?? idx + 1),
          is_customer_facing: !isInternalAdmin,
          is_visible: !isInternalAdmin,
          source_verified: true,
          last_verified_at: nowIso
        };
      });

    if (addedFeatureIds.includes("PIPE-007")) {
      const tveRow = (existingFeatureRows || []).find(
        (r: any) => String(r.feature_id) === "T-VE-000" && Number(r.display_order) === 29
      );
      if (tveRow?.id) {
        await adminSupabase
          .from("pms_plan_feature_presentations")
          .update({ display_order: 30 })
          .eq("id", tveRow.id)
          .eq("pricing_version_id", pricingVersionId);
      }
    }

    if (missingFeatRows.length > 0) {
      const { error: fpErr } = await adminSupabase
        .from("pms_plan_feature_presentations")
        .insert(missingFeatRows);
      if (fpErr) {
        throw new Error(`Syncing missing feature presentations failed: ${fpErr.message}`);
      }
    }
  }

  const existingEntIds = new Set(
    (existingEntitlementRows || []).map((r: any) => String(r.entitlement_id))
  );
  const addedEntitlementIds: string[] = [];

  if (Array.isArray(liveEntitlements) && liveEntitlements.length > 0) {
    const usageCatId = categoryByCode.get("USAGE_ALLOWANCES") || fallbackCategoryId || null;
    const missingEntRows = liveEntitlements
      .filter((ec: any) => ec?.id && !existingEntIds.has(String(ec.id)))
      .map((ec: any, idx: number) => {
        const entId = String(ec.id);
        const isRateLimit = entId === "ENT-008" || entId === "ENT-009";
        addedEntitlementIds.push(entId);
        return {
          pricing_version_id: pricingVersionId,
          entitlement_id: entId,
          category_id: usageCatId,
          display_name: String(ec.entitlement_name || entId),
          short_description: ec.description ?? null,
          unit_display_label: ec.unit_label ?? null,
          period_label:
            entId === "ENT-001"
              ? "Monthly reset (PT)"
              : entId === "ENT-007"
                ? "Post-expiration retention"
                : entId === "ENT-010"
                  ? "Account validity period"
                  : "Plan allowance",
          enterprise_scaling_note: ec.seat_scalable
            ? "Scales linearly per purchased Enterprise seat"
            : null,
          display_order: Number(ec.display_order ?? idx + 1),
          is_internal_only: isRateLimit,
          is_visible: !isRateLimit,
          source_verified: true,
          last_verified_at: nowIso
        };
      });

    if (missingEntRows.length > 0) {
      const { error: epErr } = await adminSupabase
        .from("pms_plan_entitlement_presentations")
        .insert(missingEntRows);
      if (epErr) {
        throw new Error(`Syncing missing entitlement presentations failed: ${epErr.message}`);
      }
    }
  }

  return {
    added_feature_ids: addedFeatureIds,
    added_entitlement_ids: addedEntitlementIds
  };
};

const initializeDraftScaffoldRows = async (
  adminSupabase: SupabaseAdminLike,
  pricingVersionId: string,
  currencyCode: string
): Promise<{
  added_plan_configs: number;
  added_offers: number;
  added_enterprise_config: boolean;
  added_feature_ids: string[];
  added_entitlement_ids: string[];
}> => {
  const { data: accountPlansRaw } = await adminSupabase
    .from("pms_account_plans")
    .select("id, plan_code")
    .order("display_order", { ascending: true });

  const planIdByCode = new Map<string, string>();
  for (const p of accountPlansRaw || []) {
    if (p?.plan_code && p?.id) {
      planIdByCode.set(String(p.plan_code), String(p.id));
    }
  }

  const [
    { data: existingPlanConfigs },
    { data: existingOffers },
    { data: existingEntConfigs }
  ] = await Promise.all([
    adminSupabase
      .from("pms_plan_version_configs")
      .select("plan_id")
      .eq("pricing_version_id", pricingVersionId),
    adminSupabase
      .from("pms_pricing_offers")
      .select("id, offer_code")
      .eq("pricing_version_id", pricingVersionId),
    adminSupabase
      .from("pms_enterprise_pricing_configs")
      .select("id")
      .eq("pricing_version_id", pricingVersionId)
  ]);

  const existingPlanIds = new Set((existingPlanConfigs || []).map((r: any) => String(r.plan_id)));
  const freePlanId = planIdByCode.get("FREE");
  const paidPlanId = planIdByCode.get("PAID");
  const superPlanId = planIdByCode.get("SUPER_PAID");
  const entPlanId = planIdByCode.get("ENTERPRISE");

  const defaultPlanConfigs = [
    freePlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: freePlanId,
          display_name: "Free",
          short_description: "Explore RevOS core engines with a 7-day introductory workspace.",
          long_description:
            "Experience structured Go-To-Market planning, lead qualification, pipeline assessment, and value engineering workflows with no payment required.",
          target_customer_description: "Individual evaluators exploring RevOS structured revenue methodologies.",
          value_proposition: "Validate RevOS structured workflows across core engines risk-free for 7 days.",
          display_badge: "7-Day Trial",
          highlighted: false,
          display_order: 1,
          validity_days: 7,
          cta_label: "Start Free",
          cta_route: "/auth?mode=signup",
          is_visible: true
        }
      : null,
    paidPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: paidPlanId,
          display_name: "Professional",
          short_description: "Expanded AI workflows and commercial execution capacity for individual revenue professionals.",
          long_description:
            "Unlock operational GTMOS AI synthesis, SWOT & TOWS pipeline intelligence, Business Case Intelligence, and increased campaign, lead, and pipeline quotas.",
          target_customer_description:
            "Account executives, founders, and sales professionals managing active commercial pipelines.",
          value_proposition: "Accelerate daily GTM execution and opportunity winability with AI-assisted playbooks.",
          display_badge: null,
          highlighted: false,
          display_order: 2,
          validity_days: null,
          cta_label: "Choose Professional",
          cta_route: "",
          is_visible: true
        }
      : null,
    superPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: superPlanId,
          display_name: "Elite",
          short_description: "Full Revenue Intelligence, Monte Carlo simulation, and strategic AI diagnostics.",
          long_description:
            "Built for senior commercial leaders requiring Revenue Intelligence, GTM Simulation, AI Market Penetration Advisor, Executive Dashboards, and question-level AI signal audits.",
          target_customer_description: "Revenue leaders, strategic sellers, and high-velocity GTM operators.",
          value_proposition:
            "Maximize forecast confidence and win probability with executive intelligence and full AI signal audits.",
          display_badge: "Most Popular",
          highlighted: true,
          display_order: 3,
          validity_days: null,
          cta_label: "Choose Elite",
          cta_route: "",
          is_visible: true
        }
      : null,
    entPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: entPlanId,
          display_name: "Enterprise",
          short_description:
            "Organization-wide deployment with centralized governance, hierarchy visibility, and seat-scaled pools.",
          long_description:
            "Deploy RevOS across multi-team commercial organizations with UOAMS hierarchy, organizational roles, pooled AI credits, seat-scaled allowances, and dedicated sales agreements.",
          target_customer_description:
            "Multi-team B2B revenue organizations requiring centralized governance and hierarchical visibility.",
          value_proposition:
            "Unify commercial teams on one governed operating system with 21-day post-expiration retention and enterprise controls.",
          display_badge: "Custom Scale",
          highlighted: false,
          display_order: 4,
          validity_days: null,
          cta_label: "Contact Sales",
          cta_route: "/about/contact",
          is_visible: true
        }
      : null
  ].filter((row): row is NonNullable<typeof row> => Boolean(row && !existingPlanIds.has(row.plan_id)));

  if (defaultPlanConfigs.length > 0) {
    const { error: pcErr } = await adminSupabase
      .from("pms_plan_version_configs")
      .insert(defaultPlanConfigs);
    if (pcErr) {
      throw new Error(`Initializing default plan configs failed: ${pcErr.message}`);
    }
  }

  const existingOfferCodes = new Set(
    (existingOffers || []).map((r: any) => String(r.offer_code))
  );

  const defaultOffers = [
    freePlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: freePlanId,
          offer_code: "FREE_ACCESS",
          offer_name: "Free Access (7 Days)",
          billing_model: "FREE",
          billing_interval: "NONE",
          term_months: null,
          renewal_mode: "NOT_APPLICABLE",
          price_amount: 0.0,
          currency_code: currencyCode,
          price_unit: "NONE",
          price_reference_period: "NONE",
          reference_monthly_price: null,
          discount_percentage: 0.0,
          renewal_price_amount: null,
          renewal_currency_code: null,
          renewal_price_policy: "NOT_APPLICABLE",
          is_online_checkout_allowed: false,
          is_available: true,
          display_order: 1
        }
      : null,
    paidPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: paidPlanId,
          offer_code: "PAID_MONTHLY",
          offer_name: "Professional Monthly Subscription",
          billing_model: "SUBSCRIPTION",
          billing_interval: "MONTHLY",
          term_months: 1,
          renewal_mode: "AUTO",
          price_amount: 49.99,
          currency_code: currencyCode,
          price_unit: "ACCOUNT",
          price_reference_period: "MONTH",
          reference_monthly_price: 49.99,
          discount_percentage: 0.0,
          renewal_price_amount: 49.99,
          renewal_currency_code: currencyCode,
          renewal_price_policy: "SAME_AS_INITIAL",
          is_online_checkout_allowed: true,
          is_available: true,
          display_order: 2
        }
      : null,
    paidPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: paidPlanId,
          offer_code: "PAID_ANNUAL_AUTO",
          offer_name: "Professional 12-Month Prepaid (Auto-Renew)",
          billing_model: "PREPAID_TERM",
          billing_interval: "ANNUAL",
          term_months: 12,
          renewal_mode: "AUTO",
          price_amount: 555.0,
          currency_code: currencyCode,
          price_unit: "ACCOUNT",
          price_reference_period: "TERM",
          reference_monthly_price: 49.99,
          discount_percentage: 7.5,
          renewal_price_amount: 555.0,
          renewal_currency_code: currencyCode,
          renewal_price_policy: "SAME_AS_INITIAL",
          is_online_checkout_allowed: true,
          is_available: true,
          display_order: 3
        }
      : null,
    paidPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: paidPlanId,
          offer_code: "PAID_ANNUAL_MANUAL",
          offer_name: "Professional 12-Month Prepaid (Manual Renewal)",
          billing_model: "PREPAID_TERM",
          billing_interval: "ANNUAL",
          term_months: 12,
          renewal_mode: "MANUAL",
          price_amount: 555.0,
          currency_code: currencyCode,
          price_unit: "ACCOUNT",
          price_reference_period: "TERM",
          reference_monthly_price: 49.99,
          discount_percentage: 7.5,
          renewal_price_amount: null,
          renewal_currency_code: null,
          renewal_price_policy: "CURRENT_PUBLISHED_PRICE",
          is_online_checkout_allowed: true,
          is_available: true,
          display_order: 4
        }
      : null,
    superPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: superPlanId,
          offer_code: "SUPER_PAID_MONTHLY",
          offer_name: "Elite Monthly Subscription",
          billing_model: "SUBSCRIPTION",
          billing_interval: "MONTHLY",
          term_months: 1,
          renewal_mode: "AUTO",
          price_amount: 69.99,
          currency_code: currencyCode,
          price_unit: "ACCOUNT",
          price_reference_period: "MONTH",
          reference_monthly_price: 69.99,
          discount_percentage: 0.0,
          renewal_price_amount: 69.99,
          renewal_currency_code: currencyCode,
          renewal_price_policy: "SAME_AS_INITIAL",
          is_online_checkout_allowed: true,
          is_available: true,
          display_order: 5
        }
      : null,
    superPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: superPlanId,
          offer_code: "SUPER_PAID_ANNUAL_AUTO",
          offer_name: "Elite 12-Month Prepaid (Auto-Renew)",
          billing_model: "PREPAID_TERM",
          billing_interval: "ANNUAL",
          term_months: 12,
          renewal_mode: "AUTO",
          price_amount: 777.0,
          currency_code: currencyCode,
          price_unit: "ACCOUNT",
          price_reference_period: "TERM",
          reference_monthly_price: 69.99,
          discount_percentage: 7.5,
          renewal_price_amount: 777.0,
          renewal_currency_code: currencyCode,
          renewal_price_policy: "SAME_AS_INITIAL",
          is_online_checkout_allowed: true,
          is_available: true,
          display_order: 6
        }
      : null,
    superPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: superPlanId,
          offer_code: "SUPER_PAID_ANNUAL_MANUAL",
          offer_name: "Elite 12-Month Prepaid (Manual Renewal)",
          billing_model: "PREPAID_TERM",
          billing_interval: "ANNUAL",
          term_months: 12,
          renewal_mode: "MANUAL",
          price_amount: 777.0,
          currency_code: currencyCode,
          price_unit: "ACCOUNT",
          price_reference_period: "TERM",
          reference_monthly_price: 69.99,
          discount_percentage: 7.5,
          renewal_price_amount: null,
          renewal_currency_code: null,
          renewal_price_policy: "CURRENT_PUBLISHED_PRICE",
          is_online_checkout_allowed: true,
          is_available: true,
          display_order: 7
        }
      : null,
    entPlanId
      ? {
          pricing_version_id: pricingVersionId,
          plan_id: entPlanId,
          offer_code: "ENTERPRISE_PER_SEAT",
          offer_name: "Enterprise Per-Seat Indicative Pricing",
          billing_model: "OFFLINE_CONTRACT",
          billing_interval: "MONTHLY",
          term_months: 24,
          renewal_mode: "NOT_APPLICABLE",
          price_amount: 399.0,
          currency_code: currencyCode,
          price_unit: "SEAT",
          price_reference_period: "MONTH",
          reference_monthly_price: 399.0,
          discount_percentage: 0.0,
          renewal_price_amount: null,
          renewal_currency_code: null,
          renewal_price_policy: "NOT_APPLICABLE",
          is_online_checkout_allowed: false,
          is_available: true,
          display_order: 8
        }
      : null
  ].filter((row): row is NonNullable<typeof row> => Boolean(row && !existingOfferCodes.has(row.offer_code)));

  if (defaultOffers.length > 0) {
    const { error: offErr } = await adminSupabase
      .from("pms_pricing_offers")
      .insert(defaultOffers);
    if (offErr) {
      throw new Error(`Initializing default pricing offers failed: ${offErr.message}`);
    }
  }

  let addedEnterpriseConfig = false;
  if (!Array.isArray(existingEntConfigs) || existingEntConfigs.length === 0) {
    const { data: entOfferRow } = await adminSupabase
      .from("pms_pricing_offers")
      .select("id")
      .eq("pricing_version_id", pricingVersionId)
      .eq("offer_code", "ENTERPRISE_PER_SEAT")
      .maybeSingle();

    if (entOfferRow?.id) {
      const { error: entErr } = await adminSupabase
        .from("pms_enterprise_pricing_configs")
        .insert({
          pricing_version_id: pricingVersionId,
          price_offer_id: String(entOfferRow.id),
          indicative_price_per_seat: 399.0,
          currency_code: currencyCode,
          reference_period: "MONTH",
          minimum_term_months: 24,
          prepaid_required: true,
          minimum_seats: 5,
          default_seats: 10,
          maximum_display_seats: 250,
          show_calculator: true,
          pricing_disclaimer:
            `Indicative per-seat rate of 399 ${currencyCode}/seat/month with a minimum 24-month prepaid agreement. Final Enterprise contract pricing and volume terms are agreed offline with RevOS Sales.`,
          contact_sales_label: "Contact Sales",
          contact_sales_route: "/about/contact"
        });
      if (entErr) {
        throw new Error(`Initializing default enterprise config failed: ${entErr.message}`);
      }
      addedEnterpriseConfig = true;
    }
  }

  const catalogSync = await syncMissingCatalogPresentationsForVersion(
    adminSupabase,
    pricingVersionId,
    { ensureDefaultCategories: true }
  );

  return {
    added_plan_configs: defaultPlanConfigs.length,
    added_offers: defaultOffers.length,
    added_enterprise_config: addedEnterpriseConfig,
    added_feature_ids: catalogSync.added_feature_ids,
    added_entitlement_ids: catalogSync.added_entitlement_ids
  };
};

export const loadFullVersionBundle = async (
  adminSupabase: SupabaseAdminLike,
  pricingVersionId: string
) => {
  const { data: version, error: versionErr } = await adminSupabase
    .from("pms_pricing_versions")
    .select("*")
    .eq("id", pricingVersionId)
    .maybeSingle();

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
    adminSupabase
      .from("pms_plan_version_configs")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_pricing_offers")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_enterprise_pricing_configs")
      .select("*")
      .eq("pricing_version_id", pricingVersionId),
    adminSupabase
      .from("pms_plan_benefit_profiles")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_feature_categories")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_plan_feature_presentations")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_plan_entitlement_presentations")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_enterprise_capability_presentations")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_pricing_page_contents")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("pms_pricing_reconciliation_logs")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("created_at", { ascending: false })
      .limit(10),
    adminSupabase
      .from("pms_pricing_publications")
      .select("*")
      .eq("pricing_version_id", pricingVersionId)
      .order("published_at", { ascending: false })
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

export const getPmsAdminOverview = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { pricing_version_id?: string | null; auto_seed?: boolean } = {}
): Promise<ServiceResult> => {
  try {
    const [{ data: plans, error: plansErr }, { data: initialVersions, error: verErr }, { data: activePub }] =
      await Promise.all([
        adminSupabase.from("pms_account_plans").select("*").order("display_order", { ascending: true }),
        adminSupabase
          .from("pms_pricing_versions")
          .select("*")
          .order("created_at", { ascending: false }),
        adminSupabase
          .from("pms_pricing_publications")
          .select("*")
          .eq("publication_status", "ACTIVE")
          .maybeSingle()
      ]);

    if (plansErr || verErr) {
      return errResult(
        "PMS_DATA_RETRIEVAL_FAILED",
        plansErr?.message || verErr?.message || "Failed loading PMS workspace.",
        500
      );
    }

    let versions = initialVersions || [];
    if (versions.length === 0 && payload.auto_seed === true && typeof adminSupabase.rpc === "function") {
      await adminSupabase.rpc("seed_pms_initial_draft", {
        p_actor_user_id: auth.userId,
        p_version_code: "PMS-1.0"
      });
      const { data: seededVersions } = await adminSupabase
        .from("pms_pricing_versions")
        .select("*")
        .order("created_at", { ascending: false });
      versions = seededVersions || [];
    }

    let selectedVersionId = payload.pricing_version_id ? String(payload.pricing_version_id).trim() : "";
    if (selectedVersionId && !versions.some((v: any) => v.id === selectedVersionId)) {
      return errResult("PMS_VERSION_NOT_FOUND", "Requested pricing version does not exist.", 404);
    }

    if (!selectedVersionId && versions.length > 0) {
      const preferred =
        versions.find((v: any) => v.status === "DRAFT") ||
        versions.find((v: any) => v.status === "VALIDATED") ||
        versions.find((v: any) => v.status === "APPROVED") ||
        versions.find((v: any) => v.status === "PUBLISHED") ||
        versions[0];
      selectedVersionId = String(preferred.id);
    }

    const [selectedBundle, liveEfme, liveUoams] = await Promise.all([
      selectedVersionId ? loadFullVersionBundle(adminSupabase, selectedVersionId) : Promise.resolve(null),
      readLiveEfmeAndCatalog(adminSupabase, {
        hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
      }),
      inspectUoamsCapabilities(adminSupabase, selectedVersionId || null)
    ]);

    return okResult(
      {
        governance_settings: auth.governanceSettings,
        granted_permissions: auth.grantedPermissions,
        account_plans: plans || [],
        versions,
        active_publication: activePub || null,
        selected_version_id: selectedVersionId || null,
        selected_bundle: selectedBundle,
        live_efme: liveEfme,
        live_uoams: liveUoams
      },
      "PMS admin workspace data retrieved."
    );
  } catch (err: any) {
    return errResult(
      "PMS_DATA_RETRIEVAL_FAILED",
      err?.message || "Failed loading PMS admin workspace.",
      500
    );
  }
};

export const seedInitialDraftVersion = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { version_code?: string } = {}
): Promise<ServiceResult> => {
  const versionCode = sanitizePlainText(payload.version_code || "PMS-1.0", 64) || "PMS-1.0";
  if (!isValidVersionCode(versionCode)) {
    return errResult("PMS_INVALID_INPUT", "Invalid version_code format.", 400);
  }

  try {
    const { data: seededId, error: rpcErr } = await adminSupabase.rpc("seed_pms_initial_draft", {
      p_actor_user_id: auth.userId,
      p_version_code: versionCode
    });
    if (rpcErr || !seededId) {
      return errResult(
        "PMS_VERSION_CREATION_FAILED",
        rpcErr?.message || "Failed to seed initial PMS draft.",
        500
      );
    }

    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: String(seededId),
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "SEED_INITIAL_DRAFT_RPC",
      entityType: "pms_pricing_versions",
      entityId: String(seededId),
      newValues: { version_code: versionCode },
      strict: true
    });
    if (!audit.ok) {
      return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit logging failed.", 500);
    }

    const bundle = await loadFullVersionBundle(adminSupabase, String(seededId));
    return okResult(bundle, "Initial PMS draft version resolved.", 200);
  } catch (err: any) {
    return errResult("PMS_VERSION_CREATION_FAILED", err?.message || "Seed operation failed.", 500);
  }
};

export const createOrClonePricingVersion = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: {
    version_code?: string;
    version_name?: string;
    currency_code?: string;
    effective_from?: string | null;
    effective_until?: string | null;
    change_summary?: string | null;
    clone_from_version_id?: string | null;
  }
): Promise<ServiceResult> => {
  const versionCode = sanitizePlainText(payload.version_code, 64);
  const versionName = sanitizePlainText(payload.version_name, 160);
  const currencyCode = normalizeCurrencyCode(
    payload.currency_code || auth.governanceSettings.default_currency_code || "USD"
  );

  if (!isValidVersionCode(versionCode)) {
    return errResult(
      "PMS_INVALID_INPUT",
      "version_code must be 2–64 characters containing letters, numbers, dots, underscores, or hyphens.",
      400
    );
  }
  if (!versionName) {
    return errResult("PMS_INVALID_INPUT", "version_name is required.", 400);
  }
  if (!currencyCode) {
    return errResult("PMS_INVALID_INPUT", "Unsupported or invalid ISO currency_code.", 400);
  }

  if (payload.effective_from && payload.effective_until) {
    if (new Date(payload.effective_until).getTime() <= new Date(payload.effective_from).getTime()) {
      return errResult(
        "PMS_INVALID_INPUT",
        "effective_until must be later than effective_from.",
        400
      );
    }
  }

  // Check duplicate version_code
  const { data: existingCode } = await adminSupabase
    .from("pms_pricing_versions")
    .select("id")
    .eq("version_code", versionCode)
    .maybeSingle();

  if (existingCode) {
    return errResult(
      "PMS_VERSION_CODE_CONFLICT",
      `Pricing version code "${versionCode}" already exists.`,
      409
    );
  }

  const cloneSourceId = payload.clone_from_version_id
    ? String(payload.clone_from_version_id).trim()
    : null;

  let sourceBundle: Awaited<ReturnType<typeof loadFullVersionBundle>> = null;
  if (cloneSourceId) {
    sourceBundle = await loadFullVersionBundle(adminSupabase, cloneSourceId);
    if (!sourceBundle) {
      return errResult(
        "PMS_INVALID_CLONE_SOURCE",
        "Clone source pricing version could not be found.",
        404
      );
    }
  }

  const { data: insertedVersion, error: createErr } = await adminSupabase
    .from("pms_pricing_versions")
    .insert({
      version_code: versionCode,
      version_name: versionName,
      status: "DRAFT",
      validation_status: "NOT_RUN",
      reconciliation_status: "PENDING",
      currency_code: currencyCode,
      effective_from: payload.effective_from || null,
      effective_until: payload.effective_until || null,
      change_summary: sanitizeOptionalText(payload.change_summary, 1000),
      source_version_id: cloneSourceId,
      created_by: auth.userId,
      updated_by: auth.userId,
      revision_number: 1
    })
    .select("*")
    .maybeSingle();

  if (createErr || !insertedVersion?.id) {
    return errResult(
      "PMS_VERSION_CREATION_FAILED",
      createErr?.message || "Unable to create pricing version.",
      500
    );
  }

  const newVersionId = String(insertedVersion.id);

  try {
    if (sourceBundle) {
      // 1. Plan configs
      if (sourceBundle.plan_configs.length > 0) {
        const { error } = await adminSupabase.from("pms_plan_version_configs").insert(
          sourceBundle.plan_configs.map((row: any) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        );
        if (error) throw new Error(`Cloning plan configs failed: ${error.message}`);
      }

      // 2. Pricing offers & track oldOfferId -> newOfferId for Enterprise FK remapping
      const offerIdMap = new Map<string, string>();
      if (sourceBundle.offers.length > 0) {
        const { data: clonedOffers, error } = await adminSupabase
          .from("pms_pricing_offers")
          .insert(
            sourceBundle.offers.map((row: any) => ({
              ...stripTimestampColumnsForClone(row),
              pricing_version_id: newVersionId,
              currency_code: currencyCode,
              renewal_currency_code: row.renewal_currency_code ? currencyCode : null
            }))
          )
          .select("id, offer_code");
        if (error) throw new Error(`Cloning pricing offers failed: ${error.message}`);

        const byCode = new Map<string, string>();
        for (const co of clonedOffers || []) {
          byCode.set(String(co.offer_code), String(co.id));
        }
        for (const srcOffer of sourceBundle.offers) {
          const mapped = byCode.get(String(srcOffer.offer_code));
          if (mapped) {
            offerIdMap.set(String(srcOffer.id), mapped);
          }
        }
      }

      // 3. Enterprise pricing config (remap price_offer_id!)
      if (sourceBundle.enterprise_config) {
        const srcEnt = sourceBundle.enterprise_config;
        const mappedOfferId = offerIdMap.get(String(srcEnt.price_offer_id));
        if (!mappedOfferId) {
          throw new Error("Cloning failed: missing cloned ENTERPRISE_PER_SEAT offer FK.");
        }
        const { error } = await adminSupabase.from("pms_enterprise_pricing_configs").insert({
          ...stripTimestampColumnsForClone(srcEnt),
          pricing_version_id: newVersionId,
          price_offer_id: mappedOfferId,
          currency_code: currencyCode
        });
        if (error) throw new Error(`Cloning enterprise config failed: ${error.message}`);
      }

      // 4. Plan benefit profiles
      if (sourceBundle.benefit_profiles.length > 0) {
        const { error } = await adminSupabase.from("pms_plan_benefit_profiles").insert(
          sourceBundle.benefit_profiles.map((row: any) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        );
        if (error) throw new Error(`Cloning benefit profiles failed: ${error.message}`);
      }

      // 5. Feature categories & track oldCategoryId -> newCategoryId
      const categoryIdMap = new Map<string, string>();
      if (sourceBundle.feature_categories.length > 0) {
        const { data: clonedCats, error } = await adminSupabase
          .from("pms_feature_categories")
          .insert(
            sourceBundle.feature_categories.map((row: any) => ({
              ...stripTimestampColumnsForClone(row),
              pricing_version_id: newVersionId
            }))
          )
          .select("id, category_code");
        if (error) throw new Error(`Cloning feature categories failed: ${error.message}`);

        const byCode = new Map<string, string>();
        for (const cat of clonedCats || []) {
          byCode.set(String(cat.category_code), String(cat.id));
        }
        for (const srcCat of sourceBundle.feature_categories) {
          const mapped = byCode.get(String(srcCat.category_code));
          if (mapped) categoryIdMap.set(String(srcCat.id), mapped);
        }
      }

      // 6. Feature presentations (remap category_id + guard PA-001/PA-002)
      if (sourceBundle.feature_presentations.length > 0) {
        const { error } = await adminSupabase.from("pms_plan_feature_presentations").insert(
          sourceBundle.feature_presentations.map((row: any) => {
            const mappedCat = categoryIdMap.get(String(row.category_id));
            if (!mappedCat) {
              throw new Error(`Cloning failed: missing category mapping for feature ${row.feature_id}.`);
            }
            const isInternalAdmin = row.feature_id === "PA-001" || row.feature_id === "PA-002";
            return {
              ...stripTimestampColumnsForClone(row),
              pricing_version_id: newVersionId,
              category_id: mappedCat,
              is_customer_facing: isInternalAdmin ? false : row.is_customer_facing,
              is_visible: isInternalAdmin ? false : row.is_visible
            };
          })
        );
        if (error) throw new Error(`Cloning feature presentations failed: ${error.message}`);
      }

      // 7. Entitlement presentations (remap nullable category_id)
      if (sourceBundle.entitlement_presentations.length > 0) {
        const { error } = await adminSupabase.from("pms_plan_entitlement_presentations").insert(
          sourceBundle.entitlement_presentations.map((row: any) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId,
            category_id: row.category_id ? categoryIdMap.get(String(row.category_id)) ?? null : null
          }))
        );
        if (error) throw new Error(`Cloning entitlement presentations failed: ${error.message}`);
      }

      // 8. Enterprise organizational capabilities
      if (sourceBundle.enterprise_capabilities.length > 0) {
        const { error } = await adminSupabase.from("pms_enterprise_capability_presentations").insert(
          sourceBundle.enterprise_capabilities.map((row: any) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        );
        if (error) throw new Error(`Cloning enterprise capabilities failed: ${error.message}`);
      }

      // 9. Public page contents
      if (sourceBundle.page_contents.length > 0) {
        const { error } = await adminSupabase.from("pms_pricing_page_contents").insert(
          sourceBundle.page_contents.map((row: any) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        );
        if (error) throw new Error(`Cloning page contents failed: ${error.message}`);
      }
    } else {
      await initializeDraftScaffoldRows(adminSupabase, newVersionId, currencyCode);
    }

    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: newVersionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: cloneSourceId ? "CLONE_VERSION" : "CREATE_VERSION",
      entityType: "pms_pricing_versions",
      entityId: newVersionId,
      newValues: {
        version_code: versionCode,
        version_name: versionName,
        currency_code: currencyCode,
        source_version_id: cloneSourceId
      },
      strict: true
    });

    if (!audit.ok) {
      throw new Error(`Mandatory audit persistence failed: ${audit.error}`);
    }

    const fullBundle = await loadFullVersionBundle(adminSupabase, newVersionId);
    return okResult(
      fullBundle,
      cloneSourceId
        ? `Draft pricing version "${versionCode}" cloned successfully.`
        : `Draft pricing version "${versionCode}" created successfully.`,
      201
    );
  } catch (err: any) {
    // Compensating rollback of partial draft so no half-cloned version lingers
    try {
      await adminSupabase.from("pms_pricing_versions").delete().eq("id", newVersionId);
    } catch {
      // ignore cleanup error
    }
    await recordPmsAuditEvent(adminSupabase, {
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: cloneSourceId ? "CLONE_VERSION" : "CREATE_VERSION",
      entityType: "pms_pricing_versions",
      entityId: newVersionId,
      result: "FAILED",
      reason: err?.message || "Version creation/cloning failed."
    });
    return errResult(
      "PMS_VERSION_CREATION_FAILED",
      err?.message || "Failed creating or cloning pricing version.",
      500
    );
  }
};

export const deleteDraftPricingVersion = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { pricing_version_id?: string }
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  }

  const { data: version, error: fetchErr } = await adminSupabase
    .from("pms_pricing_versions")
    .select("id, version_code, version_name, status")
    .eq("id", versionId)
    .maybeSingle();

  if (fetchErr) {
    return errResult("PMS_DATA_RETRIEVAL_FAILED", fetchErr.message, 500);
  }
  if (!version) {
    return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  }
  if (!["DRAFT", "SUPERSEDED"].includes(String(version.status))) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Only DRAFT or SUPERSEDED versions can be deleted (current status: ${version.status}).`,
      409
    );
  }

  const isSuperseded = version.status === "SUPERSEDED";

  if (isSuperseded) {
    // Safety guard: never delete a version referenced by an ACTIVE publication
    const { data: activePubs, error: pubCheckErr } = await adminSupabase
      .from("pms_pricing_publications")
      .select("id, publication_status")
      .eq("pricing_version_id", versionId);

    if (pubCheckErr) {
      return errResult("PMS_DATA_RETRIEVAL_FAILED", pubCheckErr.message, 500);
    }

    const pubs = Array.isArray(activePubs) ? activePubs : [];
    if (pubs.some((p: any) => p.publication_status === "ACTIVE")) {
      return errResult(
        "PMS_VERSION_IMMUTABLE",
        `Pricing version "${version.version_code}" is still referenced by an ACTIVE publication and cannot be deleted.`,
        409
      );
    }

    // Remove non-active historical publication records first so deletion works safely
    if (pubs.length > 0) {
      const { error: pubDelErr } = await adminSupabase
        .from("pms_pricing_publications")
        .delete()
        .eq("pricing_version_id", versionId)
        .neq("publication_status", "ACTIVE");

      if (pubDelErr) {
        return errResult("PMS_VERSION_IMMUTABLE", pubDelErr.message, 409);
      }
    }
  }

  const { error: delErr } = await adminSupabase
    .from("pms_pricing_versions")
    .delete()
    .eq("id", versionId)
    .in("status", ["DRAFT", "SUPERSEDED"]);

  if (delErr) {
    return errResult("PMS_VERSION_IMMUTABLE", delErr.message, 409);
  }

  await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: null,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: isSuperseded ? "DELETE_SUPERSEDED_VERSION" : "DELETE_DRAFT_VERSION",
    entityType: "pms_pricing_versions",
    entityId: versionId,
    oldValues: {
      version_code: version.version_code,
      version_name: version.version_name,
      status: version.status
    },
    reason: isSuperseded
      ? "Hard deleted superseded pricing version via PMS Console."
      : "Deleted draft pricing version via PMS Console."
  });

  return okResult(
    { deleted_version_id: versionId, deleted_status: version.status },
    isSuperseded
      ? `Superseded version "${version.version_code}" permanently deleted.`
      : `Draft version "${version.version_code}" deleted.`
  );
};

export const updateDraftVersionMetadata = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: {
    pricing_version_id?: string;
    version_name?: string;
    currency_code?: string;
    effective_from?: string | null;
    effective_until?: string | null;
    change_summary?: string | null;
    expected_revision_number?: number | null;
    expected_updated_at?: string | null;
  }
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  }

  const { data: version, error: fetchErr } = await adminSupabase
    .from("pms_pricing_versions")
    .select("*")
    .eq("id", versionId)
    .maybeSingle();

  if (fetchErr) return errResult("PMS_DATA_RETRIEVAL_FAILED", fetchErr.message, 500);
  if (!version) return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  if (LOCKED_VERSION_STATUSES.has(String(version.status)) || !EDITABLE_VERSION_STATUSES.has(String(version.status))) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Pricing version "${version.version_code}" in status "${version.status}" is locked and cannot be edited. Clone a new DRAFT version instead.`,
      409
    );
  }

  const ccCheck = checkOptimisticConcurrency({
    expectedRevisionNumber: payload.expected_revision_number,
    expectedUpdatedAt: payload.expected_updated_at,
    actualRevisionNumber: Number(version.revision_number ?? 1),
    actualUpdatedAt: String(version.updated_at || "")
  });
  if (!ccCheck.ok) {
    return errResult("PMS_CONCURRENT_MODIFICATION", ccCheck.error || "Concurrent modification.", 409);
  }

  const updates: Record<string, unknown> = {
    updated_by: auth.userId
  };

  if (payload.version_name !== undefined) {
    const cleanName = sanitizePlainText(payload.version_name, 160);
    if (!cleanName) return errResult("PMS_INVALID_INPUT", "version_name cannot be empty.", 400);
    updates.version_name = cleanName;
  }
  if (payload.currency_code !== undefined) {
    const cur = normalizeCurrencyCode(payload.currency_code);
    if (!cur) return errResult("PMS_INVALID_INPUT", "Invalid currency_code.", 400);
    updates.currency_code = cur;
  }
  if (payload.effective_from !== undefined) updates.effective_from = payload.effective_from;
  if (payload.effective_until !== undefined) updates.effective_until = payload.effective_until;
  if (payload.change_summary !== undefined) {
    updates.change_summary = sanitizeOptionalText(payload.change_summary, 1000);
  }

  const effFrom = updates.effective_from !== undefined ? updates.effective_from : version.effective_from;
  const effUntil = updates.effective_until !== undefined ? updates.effective_until : version.effective_until;
  if (effFrom && effUntil && new Date(String(effUntil)).getTime() <= new Date(String(effFrom)).getTime()) {
    return errResult("PMS_INVALID_INPUT", "effective_until must be later than effective_from.", 400);
  }

  if (version.status === "VALIDATED" || version.validation_status === "PASSED") {
    updates.status = "DRAFT";
    updates.validation_status = "STALE";
  }

  const { data: updated, error: updErr } = await adminSupabase
    .from("pms_pricing_versions")
    .update(updates)
    .eq("id", versionId)
    .select("*")
    .maybeSingle();

  if (updErr || !updated) {
    return errResult("PMS_INTERNAL_ERROR", updErr?.message || "Failed updating version metadata.", 500);
  }

  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "UPDATE_VERSION_METADATA",
    entityType: "pms_pricing_versions",
    entityId: versionId,
    oldValues: {
      version_name: version.version_name,
      currency_code: version.currency_code,
      effective_from: version.effective_from,
      effective_until: version.effective_until,
      change_summary: version.change_summary
    },
    newValues: updates,
    strict: true
  });

  if (!audit.ok) {
    return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit recording failed.", 500);
  }

  return okResult(updated, "Pricing version metadata updated.");
};

export type PmsDraftMutationEntityType =
  | "PLAN_PRESENTATION"
  | "PRICE_OFFER"
  | "ENTERPRISE_PRICING"
  | "BENEFIT_PROFILE"
  | "FEATURE_CATEGORY"
  | "FEATURE_PRESENTATION"
  | "ENTITLEMENT_PRESENTATION"
  | "ORG_CAPABILITY"
  | "PAGE_CONTENT";

export const mutateDraftConfiguration = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: {
    pricing_version_id?: string;
    entity_type?: PmsDraftMutationEntityType | string;
    operation?: "CREATE" | "UPDATE" | "DELETE";
    entity_id?: string;
    data?: Record<string, any>;
    expected_revision_number?: number | null;
  }
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  const entityType = String(payload.entity_type || "").trim().toUpperCase() as PmsDraftMutationEntityType;
  const operation = String(payload.operation || "UPDATE").trim().toUpperCase() as "CREATE" | "UPDATE" | "DELETE";
  const data = payload.data || {};

  if (!versionId) return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  if (!["CREATE", "UPDATE", "DELETE"].includes(operation)) {
    return errResult("PMS_INVALID_INPUT", "operation must be CREATE, UPDATE, or DELETE.", 400);
  }

  const { data: version, error: verErr } = await adminSupabase
    .from("pms_pricing_versions")
    .select("*")
    .eq("id", versionId)
    .maybeSingle();

  if (verErr) return errResult("PMS_DATA_RETRIEVAL_FAILED", verErr.message, 500);
  if (!version) return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  if (LOCKED_VERSION_STATUSES.has(String(version.status)) || !EDITABLE_VERSION_STATUSES.has(String(version.status))) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Pricing version "${version.version_code}" is locked (${version.status}). Clone a new DRAFT version to make changes.`,
      409
    );
  }

  if (
    payload.expected_revision_number !== undefined &&
    payload.expected_revision_number !== null &&
    Number(payload.expected_revision_number) !== Number(version.revision_number)
  ) {
    return errResult(
      "PMS_CONCURRENT_MODIFICATION",
      `Concurrent modification detected (expected rev ${payload.expected_revision_number}, current rev ${version.revision_number}). Please refresh.`,
      409
    );
  }

  const targetId = payload.entity_id ? String(payload.entity_id).trim() : data.id ? String(data.id).trim() : "";

  let oldValues: Record<string, unknown> | null = null;
  let newValues: Record<string, unknown> | null = null;
  let resultRow: any = null;

  switch (entityType) {
    case "PLAN_PRESENTATION": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id is required for PLAN_PRESENTATION.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_plan_version_configs")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Plan configuration record not found in this version.", 404);

      const { data: planRow } = await adminSupabase
        .from("pms_account_plans")
        .select("plan_code")
        .eq("id", existing.plan_id)
        .maybeSingle();

      if (data.cta_route !== undefined && !isSafeCtaRoute(data.cta_route)) {
        return errResult("PMS_INVALID_INPUT", "Unsafe CTA route supplied.", 400);
      }
      if (planRow?.plan_code === "FREE" && data.validity_days !== undefined) {
        const nextDays = Number(data.validity_days);
        if (!Number.isFinite(nextDays) || nextDays < 1) {
          return errResult("PMS_INVALID_INPUT", "Free plan validity_days must be at least 1 day.", 400);
        }
        const { data: liveEntRow } = await adminSupabase
          .from("role_entitlement_matrix")
          .select("period_mode, period_days")
          .eq("role", "free_user")
          .eq("entitlement_id", "ENT-010")
          .maybeSingle();
        if (
          liveEntRow?.period_mode === "fixed_days" &&
          liveEntRow?.period_days !== null &&
          liveEntRow?.period_days !== undefined &&
          Number.isFinite(Number(liveEntRow.period_days)) &&
          Math.round(nextDays) !== Math.round(Number(liveEntRow.period_days))
        ) {
          return errResult(
            "PMS_INVALID_INPUT",
            `Free plan validity_days must match live EFME ENT-010 (${Math.round(Number(liveEntRow.period_days))} days).`,
            400
          );
        }
      }

      const patch: Record<string, unknown> = {};
      if (data.display_name !== undefined) {
        const clean = sanitizePlainText(data.display_name, 120);
        if (!clean) return errResult("PMS_INVALID_INPUT", "display_name cannot be empty.", 400);
        patch.display_name = clean;
      }
      if (data.short_description !== undefined) patch.short_description = sanitizeOptionalText(data.short_description, 500);
      if (data.long_description !== undefined) patch.long_description = sanitizeOptionalText(data.long_description, 2000);
      if (data.target_customer_description !== undefined) {
        patch.target_customer_description = sanitizeOptionalText(data.target_customer_description, 500);
      }
      if (data.value_proposition !== undefined) patch.value_proposition = sanitizeOptionalText(data.value_proposition, 600);
      if (data.display_badge !== undefined) patch.display_badge = sanitizeOptionalText(data.display_badge, 80);
      if (data.highlighted !== undefined) patch.highlighted = Boolean(data.highlighted);
      if (data.display_order !== undefined) patch.display_order = Math.max(1, Number(data.display_order));
      if (data.validity_days !== undefined) {
        patch.validity_days = data.validity_days === null ? null : Math.max(1, Number(data.validity_days));
      }
      if (data.cta_label !== undefined) patch.cta_label = sanitizePlainText(data.cta_label, 80) || "Get Started";
      if (data.cta_route !== undefined) patch.cta_route = String(data.cta_route ?? "").trim();
      if (data.is_visible !== undefined) patch.is_visible = Boolean(data.is_visible);

      const { data: updated, error } = await adminSupabase
        .from("pms_plan_version_configs")
        .update(patch)
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Plan update failed.", 400);

      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    case "PRICE_OFFER": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id is required for PRICE_OFFER.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_pricing_offers")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Pricing offer not found in this version.", 404);

      const merged = {
        ...existing,
        ...data,
        offer_code: existing.offer_code, // Immutable offer key
        billing_model: data.billing_model ?? existing.billing_model,
        billing_interval: data.billing_interval ?? existing.billing_interval,
        term_months: data.term_months !== undefined ? data.term_months : existing.term_months,
        renewal_mode: data.renewal_mode ?? existing.renewal_mode,
        price_amount: data.price_amount !== undefined ? Number(data.price_amount) : Number(existing.price_amount),
        currency_code: data.currency_code ?? existing.currency_code ?? version.currency_code,
        price_unit: data.price_unit ?? existing.price_unit,
        price_reference_period: data.price_reference_period ?? existing.price_reference_period,
        reference_monthly_price:
          data.reference_monthly_price !== undefined
            ? data.reference_monthly_price === null
              ? null
              : Number(data.reference_monthly_price)
            : existing.reference_monthly_price !== null
              ? Number(existing.reference_monthly_price)
              : null,
        discount_percentage:
          data.discount_percentage !== undefined
            ? Number(data.discount_percentage)
            : Number(existing.discount_percentage ?? 0),
        renewal_price_amount:
          data.renewal_price_amount !== undefined
            ? data.renewal_price_amount === null
              ? null
              : Number(data.renewal_price_amount)
            : existing.renewal_price_amount !== null
              ? Number(existing.renewal_price_amount)
              : null,
        renewal_price_policy: data.renewal_price_policy ?? existing.renewal_price_policy,
        is_online_checkout_allowed:
          data.is_online_checkout_allowed !== undefined
            ? Boolean(data.is_online_checkout_allowed)
            : Boolean(existing.is_online_checkout_allowed)
      };

      // Resolve monthly sibling BASELINE list price if PREPAID_TERM and reference_monthly_price wasn't provided
      if (merged.billing_model === "PREPAID_TERM" && (merged.reference_monthly_price === null || merged.reference_monthly_price === undefined)) {
        const monthlyCode =
          existing.offer_code.startsWith("SUPER_PAID_") ? "SUPER_PAID_MONTHLY" : "PAID_MONTHLY";
        const { data: monthlyRow } = await adminSupabase
          .from("pms_pricing_offers")
          .select("price_amount, reference_monthly_price")
          .eq("pricing_version_id", versionId)
          .eq("offer_code", monthlyCode)
          .maybeSingle();
        if (monthlyRow) {
          const baselineList =
            monthlyRow.reference_monthly_price !== null &&
            monthlyRow.reference_monthly_price !== undefined &&
            Number(monthlyRow.reference_monthly_price) > 0
              ? Number(monthlyRow.reference_monthly_price)
              : Number(monthlyRow.price_amount);
          merged.reference_monthly_price = baselineList;
        }
      }

      // On non-discounted monthly offers, keep reference_monthly_price synced with price_amount unless explicitly provided higher
      if (
        merged.billing_model === "SUBSCRIPTION" &&
        Number(merged.discount_percentage ?? 0) === 0 &&
        (data.reference_monthly_price === undefined || data.reference_monthly_price === null)
      ) {
        merged.reference_monthly_price = Number(merged.price_amount);
      }

      const ruleCheck = validateOfferCommercialRules(merged);
      if (!ruleCheck.valid) {
        return errResult("PMS_VALIDATION_FAILED", ruleCheck.error || "Invalid commercial offer rules.", 400);
      }

      const patch: Record<string, unknown> = {
        offer_name: sanitizePlainText(merged.offer_name, 160) || existing.offer_name,
        price_amount: ruleCheck.normalizedPrice,
        currency_code: merged.currency_code,
        price_reference_period: merged.price_reference_period,
        reference_monthly_price: merged.reference_monthly_price,
        discount_percentage: ruleCheck.normalizedDiscount ?? 0,
        renewal_price_amount: ruleCheck.normalizedRenewalPrice ?? null,
        renewal_currency_code:
          ruleCheck.normalizedRenewalPrice !== null && ruleCheck.normalizedRenewalPrice !== undefined
            ? merged.currency_code
            : null,
        renewal_price_policy: merged.renewal_price_policy,
        is_available: data.is_available !== undefined ? Boolean(data.is_available) : existing.is_available,
        commercial_notes:
          data.commercial_notes !== undefined
            ? sanitizeOptionalText(data.commercial_notes, 1000)
            : existing.commercial_notes
      };

      const { data: updated, error } = await adminSupabase
        .from("pms_pricing_offers")
        .update(patch)
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Offer update failed.", 400);

      // Synchronize Enterprise indicative config when editing ENTERPRISE_PER_SEAT offer
      if (existing.offer_code === "ENTERPRISE_PER_SEAT") {
        await adminSupabase
          .from("pms_enterprise_pricing_configs")
          .update({
            indicative_price_per_seat: ruleCheck.normalizedPrice,
            currency_code: merged.currency_code
          })
          .eq("pricing_version_id", versionId)
          .eq("price_offer_id", targetId);
      }

      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    case "ENTERPRISE_PRICING": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id is required for ENTERPRISE_PRICING.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_enterprise_pricing_configs")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Enterprise config not found in this version.", 404);

      if (data.contact_sales_route !== undefined && !isSafeCtaRoute(data.contact_sales_route)) {
        return errResult("PMS_INVALID_INPUT", "Unsafe contact_sales_route URL.", 400);
      }

      const nextCurrency = data.currency_code
        ? normalizeCurrencyCode(data.currency_code)
        : existing.currency_code;
      if (!nextCurrency) return errResult("PMS_INVALID_INPUT", "Invalid currency_code.", 400);

      const nextPrice =
        data.indicative_price_per_seat !== undefined
          ? Number(data.indicative_price_per_seat)
          : Number(existing.indicative_price_per_seat);
      if (!Number.isFinite(nextPrice) || nextPrice < 0) {
        return errResult("PMS_INVALID_INPUT", "indicative_price_per_seat must be non-negative.", 400);
      }

      const nextPeriod = data.reference_period ?? existing.reference_period;
      if (nextPeriod !== "MONTH" && nextPeriod !== "YEAR") {
        return errResult("PMS_INVALID_INPUT", "reference_period must be MONTH or YEAR.", 400);
      }

      const nextMinSeats =
        data.minimum_seats !== undefined ? Math.max(1, Number(data.minimum_seats)) : existing.minimum_seats;
      const nextDefaultSeats =
        data.default_seats !== undefined ? Math.max(1, Number(data.default_seats)) : existing.default_seats;
      const nextMaxSeats =
        data.maximum_display_seats !== undefined
          ? data.maximum_display_seats === null
            ? null
            : Math.max(1, Number(data.maximum_display_seats))
          : existing.maximum_display_seats;

      if (nextDefaultSeats < nextMinSeats || (nextMaxSeats !== null && nextDefaultSeats > nextMaxSeats)) {
        return errResult(
          "PMS_VALIDATION_FAILED",
          "Seat calculator bounds must satisfy minimum_seats <= default_seats <= maximum_display_seats.",
          400
        );
      }

      const nextMinMonths =
        data.minimum_term_months !== undefined
          ? Math.max(1, Number(data.minimum_term_months))
          : existing.minimum_term_months;

      const patch: Record<string, unknown> = {
        indicative_price_per_seat: Number(nextPrice.toFixed(2)),
        currency_code: nextCurrency,
        reference_period: nextPeriod,
        minimum_term_months: nextMinMonths,
        prepaid_required:
          data.prepaid_required !== undefined ? Boolean(data.prepaid_required) : existing.prepaid_required,
        minimum_seats: nextMinSeats,
        default_seats: nextDefaultSeats,
        maximum_display_seats: nextMaxSeats,
        show_calculator:
          data.show_calculator !== undefined ? Boolean(data.show_calculator) : existing.show_calculator,
        pricing_disclaimer:
          data.pricing_disclaimer !== undefined
            ? sanitizeOptionalText(data.pricing_disclaimer, 1000)
            : existing.pricing_disclaimer,
        contact_sales_label:
          data.contact_sales_label !== undefined
            ? sanitizePlainText(data.contact_sales_label, 120) || "Contact Sales"
            : existing.contact_sales_label,
        contact_sales_route:
          data.contact_sales_route !== undefined
            ? String(data.contact_sales_route || "/about/contact").trim()
            : existing.contact_sales_route
      };

      const { data: updated, error } = await adminSupabase
        .from("pms_enterprise_pricing_configs")
        .update(patch)
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Enterprise config update failed.", 400);

      // Synchronize matching ENTERPRISE_PER_SEAT offer row so both stay aligned
      await adminSupabase
        .from("pms_pricing_offers")
        .update({
          price_amount: Number(nextPrice.toFixed(2)),
          currency_code: nextCurrency,
          price_reference_period: nextPeriod,
          term_months: nextMinMonths
        })
        .eq("id", existing.price_offer_id)
        .eq("pricing_version_id", versionId);

      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    case "BENEFIT_PROFILE": {
      if (operation === "DELETE") {
        if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
        const { data: existing } = await adminSupabase
          .from("pms_plan_benefit_profiles")
          .select("*")
          .eq("id", targetId)
          .eq("pricing_version_id", versionId)
          .maybeSingle();
        if (!existing) return errResult("PMS_INVALID_INPUT", "Benefit record not found.", 404);
        await adminSupabase
          .from("pms_plan_benefit_profiles")
          .delete()
          .eq("id", targetId)
          .eq("pricing_version_id", versionId);
        oldValues = existing;
        resultRow = { deleted_id: targetId };
        break;
      }

      const ALLOWED_BENEFIT_CATEGORIES = new Set([
        "CORE_CAPABILITY",
        "ADVANCED_CAPABILITY",
        "AI_INTELLIGENCE",
        "USAGE_ALLOWANCE",
        "ORGANIZATIONAL_CAPABILITY",
        "SERVICE_AND_SUPPORT",
        "ACCOUNT_VALIDITY"
      ]);
      const ALLOWED_BENEFIT_SOURCES = new Set(["EFME", "UOAMS", "FEATURE_CATALOG", "PMS"]);

      if (operation === "CREATE") {
        const benefitCategory = String(data.benefit_category || "CORE_CAPABILITY").trim();
        if (!ALLOWED_BENEFIT_CATEGORIES.has(benefitCategory)) {
          return errResult(
            "PMS_INVALID_INPUT",
            `Invalid benefit_category "${benefitCategory}". Allowed values: ${Array.from(ALLOWED_BENEFIT_CATEGORIES).join(", ")}.`,
            400
          );
        }
        const sourceSystem = String(data.source_system || "EFME").trim();
        if (!ALLOWED_BENEFIT_SOURCES.has(sourceSystem)) {
          return errResult(
            "PMS_INVALID_INPUT",
            `Invalid source_system "${sourceSystem}". Allowed values: ${Array.from(ALLOWED_BENEFIT_SOURCES).join(", ")}.`,
            400
          );
        }
        const benefitCode = sanitizePlainText(data.benefit_code, 80).toUpperCase();
        const benefitTitle = sanitizePlainText(data.benefit_title, 160);
        const benefitDesc = sanitizePlainText(data.benefit_description, 1000);
        if (!data.plan_id || !benefitCode || !benefitTitle || !benefitDesc) {
          return errResult("PMS_INVALID_INPUT", "plan_id, benefit_code, benefit_title, and benefit_description are required.", 400);
        }

        const { data: inserted, error } = await adminSupabase
          .from("pms_plan_benefit_profiles")
          .insert({
            pricing_version_id: versionId,
            plan_id: data.plan_id,
            benefit_code: benefitCode,
            benefit_title: benefitTitle,
            benefit_description: benefitDesc,
            benefit_category: benefitCategory,
            source_system: sourceSystem,
            source_reference: sanitizeOptionalText(data.source_reference, 240),
            display_order: Math.max(1, Number(data.display_order ?? 1)),
            is_visible: data.is_visible !== false
          })
          .select("*")
          .maybeSingle();
        if (error || !inserted) {
          const isDup = String(error?.message || "").includes("uq_pms_plan_benefit_code") || error?.code === "23505";
          return errResult(
            "PMS_INVALID_INPUT",
            isDup
              ? `A benefit bullet with code "${benefitCode}" already exists for this plan in this version.`
              : error?.message || "Benefit creation failed.",
            isDup ? 409 : 400
          );
        }
        newValues = inserted;
        resultRow = inserted;
        break;
      }

      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_plan_benefit_profiles")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Benefit record not found.", 404);

      if (data.benefit_category !== undefined && !ALLOWED_BENEFIT_CATEGORIES.has(String(data.benefit_category))) {
        return errResult(
          "PMS_INVALID_INPUT",
          `Invalid benefit_category "${data.benefit_category}". Allowed values: ${Array.from(ALLOWED_BENEFIT_CATEGORIES).join(", ")}.`,
          400
        );
      }
      if (data.source_system !== undefined && !ALLOWED_BENEFIT_SOURCES.has(String(data.source_system))) {
        return errResult(
          "PMS_INVALID_INPUT",
          `Invalid source_system "${data.source_system}". Allowed values: ${Array.from(ALLOWED_BENEFIT_SOURCES).join(", ")}.`,
          400
        );
      }

      const { data: updated, error } = await adminSupabase
        .from("pms_plan_benefit_profiles")
        .update({
          ...(data.benefit_title !== undefined ? { benefit_title: sanitizePlainText(data.benefit_title, 160) } : {}),
          ...(data.benefit_description !== undefined
            ? { benefit_description: sanitizePlainText(data.benefit_description, 1000) }
            : {}),
          ...(data.benefit_category !== undefined ? { benefit_category: data.benefit_category } : {}),
          ...(data.source_system !== undefined ? { source_system: data.source_system } : {}),
          ...(data.source_reference !== undefined
            ? { source_reference: sanitizeOptionalText(data.source_reference, 240) }
            : {}),
          ...(data.display_order !== undefined ? { display_order: Math.max(1, Number(data.display_order)) } : {}),
          ...(data.is_visible !== undefined ? { is_visible: Boolean(data.is_visible) } : {})
        })
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Benefit update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    case "FEATURE_CATEGORY": {
      if (operation === "DELETE") {
        if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
        const { data: existing } = await adminSupabase
          .from("pms_feature_categories")
          .select("*")
          .eq("id", targetId)
          .eq("pricing_version_id", versionId)
          .maybeSingle();
        if (!existing) return errResult("PMS_INVALID_INPUT", "Category not found.", 404);
        const { error } = await adminSupabase
          .from("pms_feature_categories")
          .delete()
          .eq("id", targetId)
          .eq("pricing_version_id", versionId);
        if (error) return errResult("PMS_INVALID_INPUT", error.message, 400);
        oldValues = existing;
        resultRow = { deleted_id: targetId };
        break;
      }

      if (operation === "CREATE") {
        const { data: inserted, error } = await adminSupabase
          .from("pms_feature_categories")
          .insert({
            pricing_version_id: versionId,
            category_code: sanitizePlainText(data.category_code, 64),
            category_name: sanitizePlainText(data.category_name, 160),
            category_description: sanitizeOptionalText(data.category_description, 500),
            display_order: Math.max(1, Number(data.display_order ?? 1)),
            is_visible: data.is_visible !== false
          })
          .select("*")
          .maybeSingle();
        if (error || !inserted) return errResult("PMS_INVALID_INPUT", error?.message || "Category creation failed.", 400);
        newValues = inserted;
        resultRow = inserted;
        break;
      }

      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_feature_categories")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Category not found.", 404);

      const { data: updated, error } = await adminSupabase
        .from("pms_feature_categories")
        .update({
          ...(data.category_name !== undefined ? { category_name: sanitizePlainText(data.category_name, 160) } : {}),
          ...(data.category_description !== undefined
            ? { category_description: sanitizeOptionalText(data.category_description, 500) }
            : {}),
          ...(data.display_order !== undefined ? { display_order: Math.max(1, Number(data.display_order)) } : {}),
          ...(data.is_visible !== undefined ? { is_visible: Boolean(data.is_visible) } : {})
        })
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Category update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    case "FEATURE_PRESENTATION": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_plan_feature_presentations")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Feature presentation not found.", 404);

      if (
        (existing.feature_id === "PA-001" || existing.feature_id === "PA-002") &&
        (data.is_customer_facing === true || data.is_visible === true)
      ) {
        return errResult(
          "PMS_VALIDATION_FAILED",
          `Internal administrative feature "${existing.feature_id}" cannot be exposed on public pricing.`,
          400
        );
      }

      const { data: updated, error } = await adminSupabase
        .from("pms_plan_feature_presentations")
        .update({
          ...(data.category_id !== undefined ? { category_id: data.category_id } : {}),
          ...(data.display_name !== undefined ? { display_name: sanitizePlainText(data.display_name, 160) } : {}),
          ...(data.short_description !== undefined
            ? { short_description: sanitizeOptionalText(data.short_description, 500) }
            : {}),
          ...(data.detailed_description !== undefined
            ? { detailed_description: sanitizeOptionalText(data.detailed_description, 2000) }
            : {}),
          ...(data.display_order !== undefined ? { display_order: Math.max(1, Number(data.display_order)) } : {}),
          ...(data.is_customer_facing !== undefined ? { is_customer_facing: Boolean(data.is_customer_facing) } : {}),
          ...(data.is_visible !== undefined ? { is_visible: Boolean(data.is_visible) } : {})
        })
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Feature presentation update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    case "ENTITLEMENT_PRESENTATION": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_plan_entitlement_presentations")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Entitlement presentation not found.", 404);

      const nextInternal =
        data.is_internal_only !== undefined ? Boolean(data.is_internal_only) : Boolean(existing.is_internal_only);
      const nextVisible =
        data.is_visible !== undefined ? Boolean(data.is_visible) : Boolean(existing.is_visible);

      if (nextInternal && nextVisible) {
        return errResult(
          "PMS_VALIDATION_FAILED",
          `Internal rate-limit entitlement "${existing.entitlement_id}" cannot be marked publicly visible while flagged internal-only.`,
          400
        );
      }

      const { data: updated, error } = await adminSupabase
        .from("pms_plan_entitlement_presentations")
        .update({
          ...(data.category_id !== undefined ? { category_id: data.category_id || null } : {}),
          ...(data.display_name !== undefined ? { display_name: sanitizePlainText(data.display_name, 160) } : {}),
          ...(data.short_description !== undefined
            ? { short_description: sanitizeOptionalText(data.short_description, 500) }
            : {}),
          ...(data.unit_display_label !== undefined
            ? { unit_display_label: sanitizeOptionalText(data.unit_display_label, 100) }
            : {}),
          ...(data.period_label !== undefined ? { period_label: sanitizeOptionalText(data.period_label, 100) } : {}),
          ...(data.enterprise_scaling_note !== undefined
            ? { enterprise_scaling_note: sanitizeOptionalText(data.enterprise_scaling_note, 300) }
            : {}),
          ...(data.display_order !== undefined ? { display_order: Math.max(1, Number(data.display_order)) } : {}),
          is_internal_only: nextInternal,
          is_visible: nextVisible
        })
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Entitlement presentation update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    case "ORG_CAPABILITY": {
      if (operation === "DELETE") {
        if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
        const { data: existing } = await adminSupabase
          .from("pms_enterprise_capability_presentations")
          .select("*")
          .eq("id", targetId)
          .eq("pricing_version_id", versionId)
          .maybeSingle();
        if (!existing) return errResult("PMS_INVALID_INPUT", "Organizational capability not found.", 404);
        await adminSupabase
          .from("pms_enterprise_capability_presentations")
          .delete()
          .eq("id", targetId)
          .eq("pricing_version_id", versionId);
        oldValues = existing;
        resultRow = { deleted_id: targetId };
        break;
      }

      const ALLOWED_CAP_STATUSES = new Set([
        "NOT_VERIFIED",
        "IN_DEVELOPMENT",
        "IMPLEMENTED",
        "VERIFIED",
        "DEPRECATED"
      ]);

      if (operation === "CREATE") {
        const implStatus = String(data.implementation_status || "NOT_VERIFIED").trim();
        if (!ALLOWED_CAP_STATUSES.has(implStatus)) {
          return errResult(
            "PMS_INVALID_INPUT",
            `Invalid implementation_status "${implStatus}". Allowed values: ${Array.from(ALLOWED_CAP_STATUSES).join(", ")}.`,
            400
          );
        }
        const srcVerified = Boolean(data.source_verified);
        const visible = Boolean(data.is_visible);
        if (visible && (implStatus !== "VERIFIED" || !srcVerified)) {
          return errResult(
            "PMS_VALIDATION_FAILED",
            "Unverified UOAMS capabilities cannot be marked visible on public pricing.",
            400
          );
        }
        const capCode = sanitizePlainText(data.capability_code, 80).toUpperCase();
        const capName = sanitizePlainText(data.capability_name, 160);
        const uoamsRef = sanitizePlainText(data.uoams_reference || "organizations", 200);
        if (!data.plan_id || !capCode || !capName) {
          return errResult("PMS_INVALID_INPUT", "plan_id, capability_code, and capability_name are required.", 400);
        }
        const { data: inserted, error } = await adminSupabase
          .from("pms_enterprise_capability_presentations")
          .insert({
            pricing_version_id: versionId,
            plan_id: data.plan_id,
            capability_code: capCode,
            capability_name: capName,
            capability_description: sanitizeOptionalText(data.capability_description, 1000),
            uoams_reference: uoamsRef,
            implementation_status: implStatus,
            source_verified: srcVerified,
            verified_by: srcVerified ? auth.userId : null,
            verified_at: srcVerified ? new Date().toISOString() : null,
            display_order: Math.max(1, Number(data.display_order ?? 1)),
            is_visible: visible
          })
          .select("*")
          .maybeSingle();
        if (error || !inserted) {
          const isDup = String(error?.message || "").includes("uq_pms_enterprise_cap_code") || error?.code === "23505";
          return errResult(
            "PMS_INVALID_INPUT",
            isDup
              ? `An organizational capability with code "${capCode}" already exists in this version.`
              : error?.message || "Org capability creation failed.",
            isDup ? 409 : 400
          );
        }
        newValues = inserted;
        resultRow = inserted;
        break;
      }

      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_enterprise_capability_presentations")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Organizational capability not found.", 404);

      const nextStatus = String(data.implementation_status ?? existing.implementation_status).trim();
      if (!ALLOWED_CAP_STATUSES.has(nextStatus)) {
        return errResult(
          "PMS_INVALID_INPUT",
          `Invalid implementation_status "${nextStatus}". Allowed values: ${Array.from(ALLOWED_CAP_STATUSES).join(", ")}.`,
          400
        );
      }
      const nextVerified =
        data.source_verified !== undefined ? Boolean(data.source_verified) : Boolean(existing.source_verified);
      const nextVisible = data.is_visible !== undefined ? Boolean(data.is_visible) : Boolean(existing.is_visible);

      if (nextVisible && (nextStatus !== "VERIFIED" || !nextVerified)) {
        return errResult(
          "PMS_VALIDATION_FAILED",
          "Only VERIFIED and source-confirmed UOAMS capabilities may be marked visible.",
          400
        );
      }

      const { data: updated, error } = await adminSupabase
        .from("pms_enterprise_capability_presentations")
        .update({
          ...(data.capability_name !== undefined ? { capability_name: sanitizePlainText(data.capability_name, 160) } : {}),
          ...(data.capability_description !== undefined
            ? { capability_description: sanitizeOptionalText(data.capability_description, 1000) }
            : {}),
          ...(data.uoams_reference !== undefined ? { uoams_reference: sanitizePlainText(data.uoams_reference, 200) } : {}),
          implementation_status: nextStatus,
          source_verified: nextVerified,
          verified_by: nextVerified ? existing.verified_by || auth.userId : null,
          verified_at: nextVerified ? existing.verified_at || new Date().toISOString() : null,
          ...(data.display_order !== undefined ? { display_order: Math.max(1, Number(data.display_order)) } : {}),
          is_visible: nextVisible
        })
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Org capability update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    case "PAGE_CONTENT": {
      if (operation === "DELETE") {
        if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
        const { data: existing } = await adminSupabase
          .from("pms_pricing_page_contents")
          .select("*")
          .eq("id", targetId)
          .eq("pricing_version_id", versionId)
          .maybeSingle();
        if (!existing) return errResult("PMS_INVALID_INPUT", "Page content block not found.", 404);
        await adminSupabase
          .from("pms_pricing_page_contents")
          .delete()
          .eq("id", targetId)
          .eq("pricing_version_id", versionId);
        oldValues = existing;
        resultRow = { deleted_id: targetId };
        break;
      }

      if (operation === "CREATE") {
        const contentType = String(data.content_type || "TEXT");
        const contentKey = sanitizePlainText(data.content_key, 80).toUpperCase();
        if (!contentKey) return errResult("PMS_INVALID_INPUT", "content_key is required.", 400);
        const bodyRes = sanitizeContentBody(contentType, data.content_body);
        if (!bodyRes.ok) return errResult("PMS_INVALID_INPUT", bodyRes.error, 400);
        const { data: inserted, error } = await adminSupabase
          .from("pms_pricing_page_contents")
          .insert({
            pricing_version_id: versionId,
            content_key: contentKey,
            content_type: contentType,
            content_title: sanitizeOptionalText(data.content_title, 200),
            content_body: bodyRes.value,
            display_location: sanitizePlainText(data.display_location || "GENERAL", 80).toUpperCase(),
            display_order: Math.max(1, Number(data.display_order ?? 1)),
            is_visible: data.is_visible !== false
          })
          .select("*")
          .maybeSingle();
        if (error || !inserted) {
          const isDup = String(error?.message || "").includes("uq_pms_content_version_key") || error?.code === "23505";
          return errResult(
            "PMS_INVALID_INPUT",
            isDup
              ? `A content block with key "${contentKey}" already exists in this version.`
              : error?.message || "Content block creation failed.",
            isDup ? 409 : 400
          );
        }
        newValues = inserted;
        resultRow = inserted;
        break;
      }

      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase
        .from("pms_pricing_page_contents")
        .select("*")
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Page content block not found.", 404);

      const contentType = String(data.content_type ?? existing.content_type);
      const nextBodyInput = data.content_body !== undefined ? data.content_body : existing.content_body;
      const bodyRes = sanitizeContentBody(contentType, nextBodyInput);
      if (!bodyRes.ok) return errResult("PMS_INVALID_INPUT", bodyRes.error, 400);

      const { data: updated, error } = await adminSupabase
        .from("pms_pricing_page_contents")
        .update({
          content_type: contentType,
          ...(data.content_title !== undefined ? { content_title: sanitizeOptionalText(data.content_title, 200) } : {}),
          content_body: bodyRes.value,
          ...(data.display_location !== undefined
            ? { display_location: sanitizePlainText(data.display_location, 80).toUpperCase() }
            : {}),
          ...(data.display_order !== undefined ? { display_order: Math.max(1, Number(data.display_order)) } : {}),
          ...(data.is_visible !== undefined ? { is_visible: Boolean(data.is_visible) } : {})
        })
        .eq("id", targetId)
        .eq("pricing_version_id", versionId)
        .select("*")
        .maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Content update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }

    default:
      return errResult("PMS_INVALID_INPUT", `Unsupported entity_type "${entityType}".`, 400);
  }

  // Mark version updated_by & stale if previously passed validation
  const { data: refreshedVersion } = await adminSupabase
    .from("pms_pricing_versions")
    .update({
      status: "DRAFT",
      ...(version.validation_status === "PASSED" ? { validation_status: "STALE" } : {}),
      updated_by: auth.userId
    })
    .eq("id", versionId)
    .select("*")
    .maybeSingle();

  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: `${operation}_${entityType}`,
    entityType,
    entityId: targetId || (resultRow?.id ? String(resultRow.id) : null),
    oldValues,
    newValues,
    strict: true
  });
  if (!audit.ok) {
    return errResult("PMS_AUDIT_FAILURE", audit.error || "Mandatory audit persistence failed.", 500);
  }

  return okResult(
    {
      entity: resultRow,
      version: refreshedVersion || version
    },
    `${entityType} ${operation.toLowerCase()}d successfully.`
  );
};

export const updateGovernanceSettings = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: Partial<PmsGovernanceSettings>
): Promise<ServiceResult> => {
  const prev = auth.governanceSettings;
  const patch: Record<string, unknown> = { updated_by: auth.userId };

  if (payload.require_maker_checker !== undefined) {
    patch.require_maker_checker = Boolean(payload.require_maker_checker);
  }
  if (payload.default_currency_code !== undefined) {
    const cur = normalizeCurrencyCode(payload.default_currency_code);
    if (!cur) return errResult("PMS_INVALID_INPUT", "Invalid default_currency_code.", 400);
    patch.default_currency_code = cur;
  }
  if (payload.allow_live_efme_matrix_sync !== undefined) {
    patch.allow_live_efme_matrix_sync = Boolean(payload.allow_live_efme_matrix_sync);
  }
  if (payload.hide_internal_rate_limits !== undefined) {
    patch.hide_internal_rate_limits = Boolean(payload.hide_internal_rate_limits);
  }
  if (payload.public_cache_ttl_seconds !== undefined) {
    const ttl = Math.round(Number(payload.public_cache_ttl_seconds));
    if (!Number.isFinite(ttl) || ttl < 0 || ttl > 3600) {
      return errResult("PMS_INVALID_INPUT", "public_cache_ttl_seconds must be between 0 and 3600.", 400);
    }
    patch.public_cache_ttl_seconds = ttl;
  }

  const { data: updated, error } = await adminSupabase
    .from("pms_governance_settings")
    .update(patch)
    .eq("setting_key", "global_pms_policy")
    .select("*")
    .maybeSingle();

  if (error || !updated) {
    return errResult("PMS_INTERNAL_ERROR", error?.message || "Failed updating governance settings.", 500);
  }

  const audit = await recordPmsAuditEvent(adminSupabase, {
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "UPDATE_GOVERNANCE_SETTINGS",
    entityType: "pms_governance_settings",
    entityId: "global_pms_policy",
    oldValues: prev as unknown as Record<string, unknown>,
    newValues: updated,
    strict: true
  });
  if (!audit.ok) {
    return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit recording failed.", 500);
  }

  return okResult(updated, "PMS governance settings updated.");
};

export const getPricingVersionHistory = async (
  adminSupabase: SupabaseAdminLike,
  payload: { include_archived?: boolean; compare_version_id?: string | null; base_version_id?: string | null } = {}
): Promise<ServiceResult> => {
  try {
    let verQuery = adminSupabase
      .from("pms_pricing_versions")
      .select("*")
      .order("created_at", { ascending: false });

    if (payload.include_archived === false) {
      verQuery = verQuery.neq("status", "ARCHIVED");
    }

    const [{ data: versions, error: vErr }, { data: publications, error: pErr }] = await Promise.all([
      verQuery,
      adminSupabase
        .from("pms_pricing_publications")
        .select("*")
        .order("published_at", { ascending: false })
    ]);

    if (vErr || pErr) {
      return errResult(
        "PMS_DATA_RETRIEVAL_FAILED",
        vErr?.message || pErr?.message || "Failed loading pricing version history.",
        500
      );
    }

    let comparison: unknown = null;
    if (payload.base_version_id && payload.compare_version_id) {
      const [{ data: baseOffers }, { data: targetOffers }] = await Promise.all([
        adminSupabase
          .from("pms_pricing_offers")
          .select("offer_code, price_amount, currency_code, discount_percentage, renewal_mode")
          .eq("pricing_version_id", payload.base_version_id),
        adminSupabase
          .from("pms_pricing_offers")
          .select("offer_code, price_amount, currency_code, discount_percentage, renewal_mode")
          .eq("pricing_version_id", payload.compare_version_id)
      ]);

      const baseMap = new Map<string, any>((baseOffers || []).map((o: any) => [o.offer_code, o]));
      const targetMap = new Map<string, any>((targetOffers || []).map((o: any) => [o.offer_code, o]));
      const allCodes = Array.from(new Set([...baseMap.keys(), ...targetMap.keys()]));

      comparison = allCodes.map((code) => ({
        offer_code: code,
        base: baseMap.get(code) || null,
        target: targetMap.get(code) || null
      }));
    }

    return okResult(
      {
        versions: versions || [],
        publications: publications || [],
        comparison
      },
      "Pricing version history retrieved."
    );
  } catch (err: any) {
    return errResult("PMS_DATA_RETRIEVAL_FAILED", err?.message || "Failed retrieving history.", 500);
  }
};

export const getPricingAuditLogs = async (
  adminSupabase: SupabaseAdminLike,
  payload: {
    pricing_version_id?: string | null;
    actor_user_id?: string | null;
    action_type?: string | null;
    date_from?: string | null;
    date_to?: string | null;
    page?: number;
    page_size?: number;
  } = {}
): Promise<ServiceResult> => {
  try {
    const page = Math.max(1, Math.round(Number(payload.page ?? 1)));
    const pageSize = Math.min(200, Math.max(1, Math.round(Number(payload.page_size ?? 50))));
    const fromIdx = (page - 1) * pageSize;
    const toIdx = fromIdx + pageSize - 1;

    let query = adminSupabase
      .from("pms_audit_events")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(fromIdx, toIdx);

    if (payload.pricing_version_id) {
      query = query.eq("pricing_version_id", payload.pricing_version_id);
    }
    if (payload.actor_user_id) {
      query = query.eq("actor_user_id", payload.actor_user_id);
    }
    if (payload.action_type) {
      query = query.eq("action_type", payload.action_type);
    }
    if (payload.date_from) {
      query = query.gte("created_at", payload.date_from);
    }
    if (payload.date_to) {
      query = query.lte("created_at", payload.date_to);
    }

    const { data, count, error } = await query;
    if (error) {
      return errResult("PMS_DATA_RETRIEVAL_FAILED", error.message, 500);
    }

    return okResult(
      {
        events: data || [],
        page,
        page_size: pageSize,
        total_count: count ?? (data ? data.length : 0)
      },
      "PMS audit events retrieved."
    );
  } catch (err: any) {
    return errResult("PMS_DATA_RETRIEVAL_FAILED", err?.message || "Failed querying PMS audit logs.", 500);
  }
};

export const initializeDraftScaffold = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { pricing_version_id?: string } = {}
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  }

  const { data: version, error: verErr } = await adminSupabase
    .from("pms_pricing_versions")
    .select("*")
    .eq("id", versionId)
    .maybeSingle();

  if (verErr) return errResult("PMS_DATA_RETRIEVAL_FAILED", verErr.message, 500);
  if (!version) return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  if (
    LOCKED_VERSION_STATUSES.has(String(version.status)) ||
    !EDITABLE_VERSION_STATUSES.has(String(version.status))
  ) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Pricing version "${version.version_code}" is locked (${version.status}) and cannot be modified.`,
      409
    );
  }

  try {
    const summary = await initializeDraftScaffoldRows(
      adminSupabase,
      versionId,
      String(version.currency_code || "USD")
    );

    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "INITIALIZE_DRAFT_SCAFFOLD",
      entityType: "pms_pricing_versions",
      entityId: versionId,
      newValues: summary,
      strict: true
    });
    if (!audit.ok) {
      return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit recording failed.", 500);
    }

    const bundle = await loadFullVersionBundle(adminSupabase, versionId);
    return okResult(
      { bundle, scaffold_summary: summary },
      summary.added_offers > 0 || summary.added_plan_configs > 0 || summary.added_feature_ids.length > 0
        ? `Initialized ${summary.added_plan_configs} plan(s), ${summary.added_offers} offer(s), and ${summary.added_feature_ids.length} feature row(s).`
        : "Draft already has all default plan configs, offers, and catalog rows."
    );
  } catch (err: any) {
    return errResult(
      "PMS_INTERNAL_ERROR",
      err?.message || "Failed initializing draft scaffold.",
      500
    );
  }
};

export const syncMissingCatalogPresentations = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { pricing_version_id?: string } = {}
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  }

  const { data: version, error: verErr } = await adminSupabase
    .from("pms_pricing_versions")
    .select("*")
    .eq("id", versionId)
    .maybeSingle();

  if (verErr) return errResult("PMS_DATA_RETRIEVAL_FAILED", verErr.message, 500);
  if (!version) return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  if (
    LOCKED_VERSION_STATUSES.has(String(version.status)) ||
    !EDITABLE_VERSION_STATUSES.has(String(version.status))
  ) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Pricing version "${version.version_code}" is locked (${version.status}) and cannot be synced.`,
      409
    );
  }

  try {
    const syncSummary = await syncMissingCatalogPresentationsForVersion(
      adminSupabase,
      versionId,
      { ensureDefaultCategories: true }
    );

    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "SYNC_MISSING_CATALOG_PRESENTATIONS",
      entityType: "pms_plan_feature_presentations",
      entityId: versionId,
      newValues: syncSummary,
      strict: true
    });
    if (!audit.ok) {
      return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit recording failed.", 500);
    }

    const bundle = await loadFullVersionBundle(adminSupabase, versionId);
    const totalAdded =
      syncSummary.added_feature_ids.length + syncSummary.added_entitlement_ids.length;
    return okResult(
      { bundle, sync_summary: syncSummary },
      totalAdded > 0
        ? `Synced ${syncSummary.added_feature_ids.length} missing feature(s) and ${syncSummary.added_entitlement_ids.length} entitlement(s).`
        : "Draft is already synchronized with all live catalog entries."
    );
  } catch (err: any) {
    return errResult(
      "PMS_INTERNAL_ERROR",
      err?.message || "Failed syncing missing catalog presentations.",
      500
    );
  }
};
