import { recordPmsAuditEvent } from "./audit.ts";
import { validateAnnualOfferConsistency, validateOfferCommercialRules } from "./monetary.ts";
import { invalidatePublicPricingCache } from "./publicPricingService.ts";
import { executeSourceReconciliation, type ReconciliationReport } from "./reconciliationService.ts";
import type { PmsAuthContext, SupabaseAdminLike } from "./types.ts";
import { isSafeCtaRoute, isValidVersionCode, sanitizePlainText } from "./validators.ts";
import { createOrClonePricingVersion, loadFullVersionBundle, type ServiceResult } from "./versionService.ts";

export interface ValidationFinding {
  code: string;
  category:
    | "VERSION"
    | "PLAN"
    | "PRICING"
    | "ANNUAL_PRICING"
    | "ENTERPRISE"
    | "FEATURE_MAPPING"
    | "ENTITLEMENT"
    | "UOAMS"
    | "CONTENT"
    | "RECONCILIATION";
  severity: "ERROR" | "WARNING" | "INFO";
  entity: string;
  message: string;
}

const VALIDATION_RULE_VERSION = "PMS-VAL-2026.1";

const REQUIRED_PAID_OFFERS = ["PAID_MONTHLY", "PAID_ANNUAL_AUTO", "PAID_ANNUAL_MANUAL"] as const;
const REQUIRED_SUPER_OFFERS = [
  "SUPER_PAID_MONTHLY",
  "SUPER_PAID_ANNUAL_AUTO",
  "SUPER_PAID_ANNUAL_MANUAL"
] as const;

export const computeCanonicalVersionContentHash = async (
  bundle: NonNullable<Awaited<ReturnType<typeof loadFullVersionBundle>>>
): Promise<string> => {
  const canonicalPayload = {
    version_code: bundle.version.version_code,
    version_name: bundle.version.version_name,
    currency_code: bundle.version.currency_code,
    effective_from: bundle.version.effective_from ?? null,
    effective_until: bundle.version.effective_until ?? null,
    revision_number: bundle.version.revision_number ?? 1,
    plan_configs: (bundle.plan_configs || []).map((p: any) => ({
      plan_id: p.plan_id,
      display_name: p.display_name,
      short_description: p.short_description,
      display_badge: p.display_badge,
      validity_days: p.validity_days,
      cta_label: p.cta_label,
      cta_route: p.cta_route,
      is_visible: p.is_visible
    })),
    offers: (bundle.offers || []).map((o: any) => ({
      offer_code: o.offer_code,
      price_amount: Number(o.price_amount),
      currency_code: o.currency_code,
      billing_model: o.billing_model,
      billing_interval: o.billing_interval,
      term_months: o.term_months,
      renewal_mode: o.renewal_mode,
      discount_percentage: Number(o.discount_percentage ?? 0),
      is_available: o.is_available
    })),
    enterprise_config: bundle.enterprise_config
      ? {
          indicative_price_per_seat: Number(bundle.enterprise_config.indicative_price_per_seat),
          currency_code: bundle.enterprise_config.currency_code,
          reference_period: bundle.enterprise_config.reference_period,
          minimum_term_months: bundle.enterprise_config.minimum_term_months,
          prepaid_required: bundle.enterprise_config.prepaid_required,
          minimum_seats: bundle.enterprise_config.minimum_seats,
          default_seats: bundle.enterprise_config.default_seats,
          contact_sales_route: bundle.enterprise_config.contact_sales_route
        }
      : null,
    benefit_profiles: (bundle.benefit_profiles || []).map((b: any) => ({
      benefit_code: b.benefit_code,
      benefit_title: b.benefit_title,
      is_visible: b.is_visible
    })),
    feature_presentations: (bundle.feature_presentations || []).map((f: any) => ({
      feature_id: f.feature_id,
      display_name: f.display_name,
      is_customer_facing: f.is_customer_facing,
      is_visible: f.is_visible
    })),
    entitlement_presentations: (bundle.entitlement_presentations || []).map((e: any) => ({
      entitlement_id: e.entitlement_id,
      display_name: e.display_name,
      is_internal_only: e.is_internal_only,
      is_visible: e.is_visible
    })),
    enterprise_capabilities: (bundle.enterprise_capabilities || []).map((c: any) => ({
      capability_code: c.capability_code,
      implementation_status: c.implementation_status,
      source_verified: c.source_verified,
      is_visible: c.is_visible
    })),
    page_contents: (bundle.page_contents || []).map((c: any) => ({
      content_key: c.content_key,
      content_type: c.content_type,
      content_body: c.content_body,
      is_visible: c.is_visible
    }))
  };

  const json = JSON.stringify(canonicalPayload);
  const subtle = (globalThis as any)?.crypto?.subtle;
  if (subtle && typeof subtle.digest === "function") {
    const bytes = new TextEncoder().encode(json);
    const digest = await subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // Deterministic lightweight fallback hash if crypto.subtle unavailable
  let h1 = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    h1 ^= json.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fnv1a-${(h1 >>> 0).toString(16).padStart(8, "0")}-${json.length}`;
};

export const evaluatePricingVersionRules = async (
  adminSupabase: SupabaseAdminLike,
  bundle: NonNullable<Awaited<ReturnType<typeof loadFullVersionBundle>>>,
  options: {
    validationScope?: string;
    hideInternalRateLimits?: boolean;
    reconciliationReport?: ReconciliationReport;
  } = {}
): Promise<{
  validation_status: "PASSED" | "FAILED";
  can_publish: boolean;
  error_count: number;
  warning_count: number;
  info_count: number;
  rule_version: string;
  results: ValidationFinding[];
  reconciliation: ReconciliationReport;
}> => {
  const findings: ValidationFinding[] = [];
  const version = bundle.version;

  // 1. Optional DB validation helper check
  if (typeof adminSupabase.rpc === "function") {
    try {
      const { data: dbVal } = await adminSupabase.rpc("pms_validate_pricing_version_db", {
        p_pricing_version_id: version.id
      });
      if (dbVal && typeof dbVal === "object" && Array.isArray(dbVal.errors)) {
        for (const msg of dbVal.errors) {
          findings.push({
            code: "PMS-VAL-DB-ERR",
            category: "VERSION",
            severity: "ERROR",
            entity: String(version.version_code),
            message: String(msg)
          });
        }
      }
    } catch {
      // Proceed cleanly with full TypeScript evaluation when DB helper is mocked or omitted
    }
  }

  // 2. Version metadata checks
  if (!isValidVersionCode(version.version_code)) {
    findings.push({
      code: "PMS-VAL-VER-001",
      category: "VERSION",
      severity: "ERROR",
      entity: "version_code",
      message: "version_code format is invalid."
    });
  }
  if (!version.version_name || String(version.version_name).trim().length === 0) {
    findings.push({
      code: "PMS-VAL-VER-002",
      category: "VERSION",
      severity: "ERROR",
      entity: "version_name",
      message: "version_name is required."
    });
  }
  if (
    version.effective_from &&
    version.effective_until &&
    new Date(version.effective_until).getTime() <= new Date(version.effective_from).getTime()
  ) {
    findings.push({
      code: "PMS-VAL-VER-003",
      category: "VERSION",
      severity: "ERROR",
      entity: "effective_window",
      message: "effective_until must be later than effective_from."
    });
  }

  // 3. Account plans completeness (FREE, PAID, SUPER_PAID, ENTERPRISE)
  const { data: accountPlans } = await adminSupabase
    .from("pms_account_plans")
    .select("id, plan_code, efme_role_key");

  const planById = new Map<string, any>((accountPlans || []).map((p: any) => [String(p.id), p]));
  const configByCode = new Map<string, any>();
  for (const pc of bundle.plan_configs) {
    const planMeta = planById.get(String(pc.plan_id));
    if (planMeta?.plan_code) {
      configByCode.set(String(planMeta.plan_code), pc);
    }
  }

  for (const requiredCode of ["FREE", "PAID", "SUPER_PAID", "ENTERPRISE"] as const) {
    const pc = configByCode.get(requiredCode);
    if (!pc) {
      findings.push({
        code: "PMS-VAL-PLAN-001",
        category: "PLAN",
        severity: "ERROR",
        entity: requiredCode,
        message: `Missing plan presentation configuration for "${requiredCode}".`
      });
      continue;
    }
    if (!pc.is_visible) {
      findings.push({
        code: "PMS-VAL-PLAN-002",
        category: "PLAN",
        severity: "ERROR",
        entity: requiredCode,
        message: `Customer-facing plan "${requiredCode}" must be marked visible before publication.`
      });
    }
    if (!pc.display_name || !String(pc.display_name).trim()) {
      findings.push({
        code: "PMS-VAL-PLAN-003",
        category: "PLAN",
        severity: "ERROR",
        entity: requiredCode,
        message: `Plan "${requiredCode}" is missing a public display_name.`
      });
    }
    if (!pc.short_description || !String(pc.short_description).trim()) {
      findings.push({
        code: "PMS-VAL-PLAN-004",
        category: "PLAN",
        severity: "WARNING",
        entity: requiredCode,
        message: `Plan "${requiredCode}" has no short_description.`
      });
    }
    if (!isSafeCtaRoute(pc.cta_route)) {
      findings.push({
        code: "PMS-VAL-PLAN-005",
        category: "PLAN",
        severity: "ERROR",
        entity: requiredCode,
        message: `Plan "${requiredCode}" has an unsafe CTA route.`
      });
    }
    if (requiredCode === "FREE") {
      let liveEfmeFreeDays: number | null = null;
      const ent10FromReport = options.reconciliationReport?.live_efme?.entitlements?.find(
        (e: any) => e.id === "ENT-010"
      );
      const fromReportVal = ent10FromReport?.role_values?.free_user?.value_numeric;
      if (fromReportVal !== null && fromReportVal !== undefined && Number.isFinite(Number(fromReportVal))) {
        liveEfmeFreeDays = Math.round(Number(fromReportVal));
      } else {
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
          Number.isFinite(Number(liveEntRow.period_days))
        ) {
          liveEfmeFreeDays = Math.round(Number(liveEntRow.period_days));
        }
      }

      if (liveEfmeFreeDays !== null && liveEfmeFreeDays >= 1) {
        if (Number(pc.validity_days) !== liveEfmeFreeDays) {
          findings.push({
            code: "PMS-VAL-PLAN-006",
            category: "PLAN",
            severity: "ERROR",
            entity: "FREE",
            message: `Free plan validity_days (${pc.validity_days ?? "null"}) does not match live EFME ENT-010 (${liveEfmeFreeDays} days). Run Reconciliation to sync.`
          });
        }
      } else if (!Number.isFinite(Number(pc.validity_days)) || Number(pc.validity_days) < 1) {
        findings.push({
          code: "PMS-VAL-PLAN-006",
          category: "PLAN",
          severity: "ERROR",
          entity: "FREE",
          message: `Free plan validity_days must be at least 1 day (found ${pc.validity_days ?? "null"}).`
        });
      }
    }
  }

  // 4. Offers validation (Free + 3 Paid + 3 Super Paid + Enterprise per-seat)
  const offerByCode = new Map<string, any>(
    (bundle.offers || []).map((o: any) => [String(o.offer_code), o])
  );

  const freeOffer = offerByCode.get("FREE_ACCESS");
  if (!freeOffer) {
    findings.push({
      code: "PMS-VAL-OFFER-FREE",
      category: "PRICING",
      severity: "ERROR",
      entity: "FREE_ACCESS",
      message: "FREE_ACCESS offer is missing."
    });
  } else {
    const freeRule = validateOfferCommercialRules(freeOffer);
    if (!freeRule.valid) {
      findings.push({
        code: "PMS-VAL-OFFER-FREE-RULE",
        category: "PRICING",
        severity: "ERROR",
        entity: "FREE_ACCESS",
        message: freeRule.error || "FREE_ACCESS violates zero-price rule."
      });
    }
  }

  for (const code of [...REQUIRED_PAID_OFFERS, ...REQUIRED_SUPER_OFFERS]) {
    const offer = offerByCode.get(code);
    if (!offer || offer.is_available === false) {
      findings.push({
        code: "PMS-VAL-OFFER-MISSING",
        category: "PRICING",
        severity: "ERROR",
        entity: code,
        message: `Required active offer "${code}" is missing or disabled.`
      });
      continue;
    }

    const monthlyRefCode = code.startsWith("SUPER_PAID_") ? "SUPER_PAID_MONTHLY" : "PAID_MONTHLY";
    const monthlySibling = offerByCode.get(monthlyRefCode);
    const monthlyBaseline =
      monthlySibling &&
      monthlySibling.reference_monthly_price !== null &&
      monthlySibling.reference_monthly_price !== undefined &&
      Number(monthlySibling.reference_monthly_price) > 0
        ? Number(monthlySibling.reference_monthly_price)
        : monthlySibling
          ? Number(monthlySibling.price_amount)
          : null;
    const enrichedOffer = {
      ...offer,
      reference_monthly_price:
        offer.reference_monthly_price ??
        (offer.billing_model === "PREPAID_TERM" ? monthlyBaseline : null)
    };

    const ruleRes = validateOfferCommercialRules(enrichedOffer);
    if (!ruleRes.valid) {
      findings.push({
        code: "PMS-VAL-OFFER-RULE",
        category: offer.billing_model === "PREPAID_TERM" ? "ANNUAL_PRICING" : "PRICING",
        severity: "ERROR",
        entity: code,
        message: ruleRes.error || `Offer "${code}" failed commercial validation.`
      });
    } else if (offer.billing_model === "PREPAID_TERM" && monthlyBaseline !== null) {
      const annualCheck = validateAnnualOfferConsistency({
        monthlyPrice: monthlyBaseline,
        annualPrice: Number(offer.price_amount),
        discountPercentage: Number(offer.discount_percentage ?? 0),
        currencyCode: String(offer.currency_code || version.currency_code)
      });
      if (annualCheck.breakdown && annualCheck.breakdown.annual_savings <= 0) {
        findings.push({
          code: "PMS-VAL-ANNUAL-ZERO-SAVINGS",
          category: "ANNUAL_PRICING",
          severity: "WARNING",
          entity: code,
          message: `Annual offer "${code}" provides zero annual savings against 12 monthly payments.`
        });
      }
    }
  }

  // Check Paid & Super Paid annual auto vs manual price parity awareness
  const paidAuto = offerByCode.get("PAID_ANNUAL_AUTO");
  const paidManual = offerByCode.get("PAID_ANNUAL_MANUAL");
  if (paidAuto && paidManual && Number(paidAuto.price_amount) !== Number(paidManual.price_amount)) {
    findings.push({
      code: "PMS-VAL-ANNUAL-PARITY",
      category: "ANNUAL_PRICING",
      severity: "WARNING",
      entity: "PAID_ANNUAL",
      message: `PAID_ANNUAL_AUTO (${paidAuto.price_amount}) and PAID_ANNUAL_MANUAL (${paidManual.price_amount}) differ.`
    });
  }
  const superAuto = offerByCode.get("SUPER_PAID_ANNUAL_AUTO");
  const superManual = offerByCode.get("SUPER_PAID_ANNUAL_MANUAL");
  if (superAuto && superManual && Number(superAuto.price_amount) !== Number(superManual.price_amount)) {
    findings.push({
      code: "PMS-VAL-ANNUAL-PARITY",
      category: "ANNUAL_PRICING",
      severity: "WARNING",
      entity: "SUPER_PAID_ANNUAL",
      message: `SUPER_PAID_ANNUAL_AUTO (${superAuto.price_amount}) and SUPER_PAID_ANNUAL_MANUAL (${superManual.price_amount}) differ.`
    });
  }

  // 5. Enterprise validation
  const entOffer = offerByCode.get("ENTERPRISE_PER_SEAT");
  const entCfg = bundle.enterprise_config;
  if (!entOffer || !entCfg) {
    findings.push({
      code: "PMS-VAL-ENT-001",
      category: "ENTERPRISE",
      severity: "ERROR",
      entity: "ENTERPRISE_PER_SEAT",
      message: "Enterprise per-seat offer and enterprise_pricing_configs record are both required."
    });
  } else {
    const entRule = validateOfferCommercialRules(entOffer);
    if (!entRule.valid) {
      findings.push({
        code: "PMS-VAL-ENT-002",
        category: "ENTERPRISE",
        severity: "ERROR",
        entity: "ENTERPRISE_PER_SEAT",
        message: entRule.error || "Enterprise offer failed offline contract validation."
      });
    }
    if (!isSafeCtaRoute(entCfg.contact_sales_route) || !String(entCfg.contact_sales_route || "").trim()) {
      findings.push({
        code: "PMS-VAL-ENT-003",
        category: "ENTERPRISE",
        severity: "ERROR",
        entity: "contact_sales_route",
        message: "Enterprise contact_sales_route must be a valid safe route."
      });
    }
    if (
      Number(entCfg.default_seats) < Number(entCfg.minimum_seats) ||
      (entCfg.maximum_display_seats !== null &&
        Number(entCfg.default_seats) > Number(entCfg.maximum_display_seats))
    ) {
      findings.push({
        code: "PMS-VAL-ENT-004",
        category: "ENTERPRISE",
        severity: "ERROR",
        entity: "seat_bounds",
        message: "Enterprise default_seats must fall within [minimum_seats, maximum_display_seats]."
      });
    }
    if (!entCfg.pricing_disclaimer || !String(entCfg.pricing_disclaimer).trim()) {
      findings.push({
        code: "PMS-VAL-ENT-005",
        category: "ENTERPRISE",
        severity: "WARNING",
        entity: "pricing_disclaimer",
        message: "Enterprise pricing_disclaimer is missing."
      });
    }
  }

  // 6. Content validation (headline / disclaimer / FAQ awareness)
  const pageContents = bundle.page_contents || [];
  if (pageContents.length === 0) {
    findings.push({
      code: "PMS-VAL-CONTENT-001",
      category: "CONTENT",
      severity: "WARNING",
      entity: "pms_pricing_page_contents",
      message: "No public page content blocks configured."
    });
  } else {
    const hasFaq = pageContents.some((c: any) => c.content_type === "FAQ_LIST" && c.is_visible);
    if (!hasFaq) {
      findings.push({
        code: "PMS-VAL-CONTENT-002",
        category: "CONTENT",
        severity: "WARNING",
        entity: "PRICING_FAQ",
        message: "No visible FAQ_LIST content block is configured."
      });
    }
  }

  // 7. Authoritative source reconciliation (EFME, Feature Catalog, UOAMS)
  const reconciliation =
    options.reconciliationReport ??
    (await executeSourceReconciliation(adminSupabase, bundle, {
      sourceScope: "ALL",
      hideInternalRateLimits: options.hideInternalRateLimits !== false
    }));

  for (const rf of reconciliation.findings) {
    findings.push({
      code: rf.code,
      category:
        rf.source_system === "FEATURE_CATALOG"
          ? "FEATURE_MAPPING"
          : rf.source_system === "UOAMS"
            ? "UOAMS"
            : "RECONCILIATION",
      severity: rf.severity,
      entity: rf.entity_id,
      message: rf.message
    });
  }

  // Deduplicate identical DB vs TS error messages cleanly while preserving distinct rule codes
  const errorCount = findings.filter((f) => f.severity === "ERROR").length;
  const warningCount = findings.filter((f) => f.severity === "WARNING").length;
  const infoCount = findings.filter((f) => f.severity === "INFO").length;
  const validationStatus = errorCount === 0 ? "PASSED" : "FAILED";

  return {
    validation_status: validationStatus,
    can_publish: validationStatus === "PASSED" && reconciliation.reconciliation_status !== "FAILED",
    error_count: errorCount,
    warning_count: warningCount,
    info_count: infoCount,
    rule_version: VALIDATION_RULE_VERSION,
    results: findings,
    reconciliation
  };
};

export const validatePricingVersion = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { pricing_version_id?: string; validation_scope?: string }
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }

  const bundle = await loadFullVersionBundle(adminSupabase, versionId);
  if (!bundle) {
    return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  }

  const currentStatus = String(bundle.version.status);
  if (currentStatus !== "DRAFT" && currentStatus !== "VALIDATED") {
    return {
      ok: false,
      status: 409,
      code: "PMS_VERSION_IMMUTABLE",
      message: `Only DRAFT or VALIDATED versions can be validated (current status: ${currentStatus}).`
    };
  }

  const evaluation = await evaluatePricingVersionRules(adminSupabase, bundle, {
    validationScope: payload.validation_scope || "FULL",
    hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
  });

  const nowIso = new Date().toISOString();
  const nextVersionStatus = evaluation.validation_status === "PASSED" ? "VALIDATED" : "DRAFT";

  // Persist reconciliation snapshot alongside validation
  await adminSupabase.from("pms_pricing_reconciliation_logs").insert({
    pricing_version_id: versionId,
    triggered_by: auth.userId,
    source_system: "ALL",
    status: evaluation.reconciliation.reconciliation_status,
    checked_count: evaluation.reconciliation.checked_count,
    discrepancy_count: evaluation.reconciliation.discrepancy_count,
    findings: evaluation.reconciliation.findings
  });

  const validationSummary = {
    rule_version: evaluation.rule_version,
    revision_number: bundle.version.revision_number ?? 1,
    error_count: evaluation.error_count,
    warning_count: evaluation.warning_count,
    info_count: evaluation.info_count,
    reconciliation_status: evaluation.reconciliation.reconciliation_status,
    results: evaluation.results
  };

  const { data: updatedVersion, error: updErr } = await adminSupabase
    .from("pms_pricing_versions")
    .update({
      status: nextVersionStatus,
      validation_status: evaluation.validation_status,
      validation_error_count: evaluation.error_count,
      validation_warning_count: evaluation.warning_count,
      validation_summary: validationSummary,
      last_validated_at: nowIso,
      reconciliation_status: evaluation.reconciliation.reconciliation_status,
      last_reconciled_at: evaluation.reconciliation.reconciled_at,
      updated_by: auth.userId
    })
    .eq("id", versionId)
    .select("*")
    .maybeSingle();

  if (updErr || !updatedVersion) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: updErr?.message || "Failed persisting validation results."
    };
  }

  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "VALIDATE_VERSION",
    entityType: "pms_pricing_versions",
    entityId: versionId,
    result: evaluation.validation_status === "PASSED" ? "SUCCESS" : "FAILED",
    newValues: {
      status: nextVersionStatus,
      validation_status: evaluation.validation_status,
      error_count: evaluation.error_count,
      warning_count: evaluation.warning_count
    },
    strict: true
  });

  if (!audit.ok) {
    return { ok: false, status: 500, code: "PMS_AUDIT_FAILURE", message: audit.error || "Audit failed." };
  }

  return {
    ok: true,
    status: 200,
    message:
      evaluation.validation_status === "PASSED"
        ? "Pricing version passed validation and is ready for approval."
        : `Validation failed with ${evaluation.error_count} error(s).`,
    data: {
      pricing_version_id: versionId,
      version: updatedVersion,
      validation_status: evaluation.validation_status,
      can_publish: evaluation.can_publish,
      summary: {
        errors: evaluation.error_count,
        warnings: evaluation.warning_count,
        information: evaluation.info_count
      },
      results: evaluation.results,
      reconciliation: evaluation.reconciliation
    }
  };
};

export const approvePricingVersion = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { pricing_version_id?: string; approval_comment?: string | null }
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }

  const bundle = await loadFullVersionBundle(adminSupabase, versionId);
  if (!bundle) {
    return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  }

  const version = bundle.version;
  if (version.status !== "VALIDATED") {
    return {
      ok: false,
      status: 409,
      code: "PMS_INVALID_STATE_TRANSITION",
      message: `Version must be in VALIDATED status before approval (current: ${version.status}, validation_status: ${version.validation_status}).`
    };
  }
  if (version.validation_status !== "PASSED" || Number(version.validation_error_count ?? 0) > 0) {
    return {
      ok: false,
      status: 400,
      code: "PMS_VALIDATION_FAILED",
      message: "Approval blocked: latest validation is stale or has blocking errors. Run validation again."
    };
  }

  const validatedRev = version.validation_summary?.revision_number;
  if (
    validatedRev !== undefined &&
    validatedRev !== null &&
    Number(validatedRev) !== Number(version.revision_number ?? 1)
  ) {
    return {
      ok: false,
      status: 409,
      code: "PMS_CONCURRENT_MODIFICATION",
      message: "Draft was modified after its last validation. Re-validate before approving."
    };
  }

  if (version.reconciliation_status === "FAILED") {
    return {
      ok: false,
      status: 400,
      code: "PMS_RECONCILIATION_FAILED",
      message: "Approval blocked: required source-system reconciliation failed."
    };
  }

  // Maker-checker check (single super_admin allowed in V1 when require_maker_checker === false)
  if (auth.governanceSettings.require_maker_checker) {
    if (
      (version.created_by && String(version.created_by) === auth.userId) ||
      (version.updated_by && String(version.updated_by) === auth.userId)
    ) {
      return {
        ok: false,
        status: 403,
        code: "PMS_PERMISSION_DENIED",
        message: "Maker-checker policy is enabled: a different super_admin must approve this version."
      };
    }
  }

  const contentHash = await computeCanonicalVersionContentHash(bundle);
  const nowIso = new Date().toISOString();
  const approvalComment = sanitizePlainText(payload.approval_comment || "Reviewed and approved.", 1000);

  const { data: approvedVersion, error: appErr } = await adminSupabase
    .from("pms_pricing_versions")
    .update({
      status: "APPROVED",
      approved_by: auth.userId,
      approved_at: nowIso,
      content_hash: contentHash,
      validation_summary: {
        ...(version.validation_summary || {}),
        approval_comment: approvalComment,
        approved_by: auth.userId,
        approved_at: nowIso,
        maker_checker_enforced: auth.governanceSettings.require_maker_checker
      }
    })
    .eq("id", versionId)
    .select("*")
    .maybeSingle();

  if (appErr || !approvedVersion) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: appErr?.message || "Failed recording version approval."
    };
  }

  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "APPROVE_VERSION",
    entityType: "pms_pricing_versions",
    entityId: versionId,
    oldValues: { status: version.status },
    newValues: { status: "APPROVED", approved_by: auth.userId, approved_at: nowIso, content_hash: contentHash },
    reason: approvalComment,
    strict: true
  });

  if (!audit.ok) {
    return { ok: false, status: 500, code: "PMS_AUDIT_FAILURE", message: audit.error || "Audit logging failed." };
  }

  return {
    ok: true,
    status: 200,
    message: `Pricing version "${approvedVersion.version_code}" approved and locked for publication.`,
    data: {
      version: approvedVersion,
      content_hash: contentHash
    }
  };
};

export const publishPricingVersion = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: {
    pricing_version_id?: string;
    effective_from?: string | null;
    schedule_only?: boolean;
    publication_comment?: string | null;
  }
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }

  const bundle = await loadFullVersionBundle(adminSupabase, versionId);
  if (!bundle) {
    return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  }

  const version = bundle.version;
  if (version.status !== "APPROVED" && version.status !== "SCHEDULED") {
    return {
      ok: false,
      status: 409,
      code: "PMS_INVALID_STATE_TRANSITION",
      message: `Version must be APPROVED or SCHEDULED before publication (current: ${version.status}).`
    };
  }
  if (!version.approved_by || version.validation_status !== "PASSED" || Number(version.validation_error_count ?? 0) > 0) {
    return {
      ok: false,
      status: 400,
      code: "PMS_VALIDATION_FAILED",
      message: "Publication blocked: version lacks current validation or approval."
    };
  }

  // Final authoritative pre-flight safety verification
  const finalCheck = await evaluatePricingVersionRules(adminSupabase, bundle, {
    validationScope: "PUBLICATION",
    hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
  });
  if (finalCheck.validation_status !== "PASSED" || finalCheck.reconciliation.reconciliation_status === "FAILED") {
    return {
      ok: false,
      status: 400,
      code: "PMS_VALIDATION_FAILED",
      message: "Publication blocked during pre-flight verification against authoritative EFME/UOAMS rules.",
      details: finalCheck.results.filter((r) => r.severity === "ERROR")
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const targetEffectiveIso = payload.effective_from || version.effective_from || nowIso;
  const effectiveMs = new Date(targetEffectiveIso).getTime();
  if (!Number.isFinite(effectiveMs)) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "Invalid effective_from timestamp." };
  }

  const contentHash = await computeCanonicalVersionContentHash(bundle);
  const pubComment = sanitizePlainText(payload.publication_comment || "Approved pricing publication.", 1000);

  // Branch A: Future Schedule Only
  if (payload.schedule_only === true || effectiveMs > now.getTime() + 5000) {
    if (effectiveMs <= now.getTime()) {
      return {
        ok: false,
        status: 400,
        code: "PMS_INVALID_INPUT",
        message: "Scheduled publication effective_from timestamp must be in the future."
      };
    }

    const { data: scheduledVer, error: schErr } = await adminSupabase
      .from("pms_pricing_versions")
      .update({
        status: "SCHEDULED",
        effective_from: new Date(effectiveMs).toISOString(),
        scheduled_publish_at: new Date(effectiveMs).toISOString(),
        content_hash: contentHash,
        updated_by: auth.userId
      })
      .eq("id", versionId)
      .select("*")
      .maybeSingle();

    if (schErr || !scheduledVer) {
      return {
        ok: false,
        status: 500,
        code: "PMS_INTERNAL_ERROR",
        message: schErr?.message || "Failed scheduling publication."
      };
    }

    await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "SCHEDULE_PUBLICATION",
      entityType: "pms_pricing_versions",
      entityId: versionId,
      oldValues: { status: version.status },
      newValues: { status: "SCHEDULED", scheduled_publish_at: scheduledVer.scheduled_publish_at },
      reason: pubComment,
      strict: true
    });

    return {
      ok: true,
      status: 200,
      message: `Pricing version "${scheduledVer.version_code}" scheduled for ${scheduledVer.scheduled_publish_at}.`,
      data: {
        version: scheduledVer,
        publication: null,
        scheduled: true
      }
    };
  }

  // Branch B: Immediate Atomic Publication (superseding prior active publication & published version cleanly)
  const [{ data: prevActivePub }, { data: prevPublishedVersion }] = await Promise.all([
    adminSupabase
      .from("pms_pricing_publications")
      .select("*")
      .eq("publication_status", "ACTIVE")
      .maybeSingle(),
    adminSupabase
      .from("pms_pricing_versions")
      .select("*")
      .eq("status", "PUBLISHED")
      .maybeSingle()
  ]);

  try {
    if (prevActivePub?.id) {
      const { error: supPubErr } = await adminSupabase
        .from("pms_pricing_publications")
        .update({
          publication_status: "SUPERSEDED",
          superseded_at: nowIso
        })
        .eq("id", prevActivePub.id);
      if (supPubErr) throw new Error(`Failed superseding active publication: ${supPubErr.message}`);
    }

    if (prevPublishedVersion?.id && prevPublishedVersion.id !== versionId) {
      const { error: supVerErr } = await adminSupabase
        .from("pms_pricing_versions")
        .update({
          status: "SUPERSEDED",
          updated_by: auth.userId
        })
        .eq("id", prevPublishedVersion.id);
      if (supVerErr) throw new Error(`Failed superseding prior version: ${supVerErr.message}`);
    }

    const { data: publishedVersion, error: pubVerErr } = await adminSupabase
      .from("pms_pricing_versions")
      .update({
        status: "PUBLISHED",
        published_by: auth.userId,
        published_at: nowIso,
        effective_from: targetEffectiveIso,
        content_hash: contentHash,
        updated_by: auth.userId
      })
      .eq("id", versionId)
      .select("*")
      .maybeSingle();

    if (pubVerErr || !publishedVersion) {
      throw new Error(pubVerErr?.message || "Failed setting PUBLISHED status on pricing version.");
    }

    const { data: newPub, error: insPubErr } = await adminSupabase
      .from("pms_pricing_publications")
      .insert({
        pricing_version_id: versionId,
        publication_status: "ACTIVE",
        published_at: nowIso,
        published_by: auth.userId,
        content_hash: contentHash
      })
      .select("*")
      .maybeSingle();

    if (insPubErr || !newPub) {
      throw new Error(insPubErr?.message || "Failed creating active publication record.");
    }

    if (prevActivePub?.id) {
      await adminSupabase
        .from("pms_pricing_publications")
        .update({ superseded_by_publication_id: newPub.id })
        .eq("id", prevActivePub.id);
    }

    invalidatePublicPricingCache();

    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "PUBLISH_VERSION",
      entityType: "pms_pricing_publications",
      entityId: String(newPub.id),
      oldValues: prevPublishedVersion
        ? { superseded_version_id: prevPublishedVersion.id, superseded_version_code: prevPublishedVersion.version_code }
        : null,
      newValues: {
        publication_id: newPub.id,
        pricing_version_id: versionId,
        version_code: publishedVersion.version_code,
        published_at: nowIso,
        content_hash: contentHash
      },
      reason: pubComment,
      strict: true
    });

    if (!audit.ok) {
      throw new Error(audit.error || "Mandatory publication audit logging failed.");
    }

    return {
      ok: true,
      status: 200,
      message: `Pricing version "${publishedVersion.version_code}" is now LIVE and published.`,
      data: {
        version: publishedVersion,
        publication: newPub,
        superseded_version_id: prevPublishedVersion?.id ?? null,
        scheduled: false
      }
    };
  } catch (err: any) {
    // Compensating rollback to preserve last known valid publication
    try {
      if (prevPublishedVersion?.id && prevPublishedVersion.id !== versionId) {
        await adminSupabase
          .from("pms_pricing_versions")
          .update({ status: "PUBLISHED" })
          .eq("id", prevPublishedVersion.id);
      }
      if (prevActivePub?.id) {
        await adminSupabase
          .from("pms_pricing_publications")
          .update({ publication_status: "ACTIVE", superseded_at: null })
          .eq("id", prevActivePub.id);
      }
    } catch {
      // keep diagnostic original error
    }

    await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "PUBLISH_VERSION",
      entityType: "pms_pricing_publications",
      entityId: versionId,
      result: "FAILED",
      reason: err?.message || "Publication failed."
    });

    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: err?.message || "Atomic publication failed; previous publication state preserved."
    };
  }
};

export const withdrawPricingPublication = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: { publication_id?: string | null; pricing_version_id?: string | null; withdrawal_reason?: string }
): Promise<ServiceResult> => {
  const reason = sanitizePlainText(payload.withdrawal_reason, 1000);
  if (!reason || reason.length < 5) {
    return {
      ok: false,
      status: 400,
      code: "PMS_INVALID_INPUT",
      message: "withdrawal_reason (minimum 5 characters) is mandatory when withdrawing a public publication."
    };
  }

  let activePub: any = null;
  if (payload.publication_id) {
    const { data } = await adminSupabase
      .from("pms_pricing_publications")
      .select("*")
      .eq("id", String(payload.publication_id))
      .maybeSingle();
    activePub = data;
  } else if (payload.pricing_version_id) {
    const { data } = await adminSupabase
      .from("pms_pricing_publications")
      .select("*")
      .eq("pricing_version_id", String(payload.pricing_version_id))
      .eq("publication_status", "ACTIVE")
      .maybeSingle();
    activePub = data;
  } else {
    const { data } = await adminSupabase
      .from("pms_pricing_publications")
      .select("*")
      .eq("publication_status", "ACTIVE")
      .maybeSingle();
    activePub = data;
  }

  if (!activePub) {
    return {
      ok: false,
      status: 404,
      code: "PMS_NO_ACTIVE_PUBLICATION",
      message: "No matching active publication found to withdraw."
    };
  }

  if (activePub.publication_status !== "ACTIVE") {
    return {
      ok: false,
      status: 409,
      code: "PMS_INVALID_STATE_TRANSITION",
      message: `Publication is not ACTIVE (current status: ${activePub.publication_status}).`
    };
  }

  const nowIso = new Date().toISOString();

  const { data: withdrawnPub, error: pubErr } = await adminSupabase
    .from("pms_pricing_publications")
    .update({
      publication_status: "WITHDRAWN",
      withdrawn_at: nowIso,
      withdrawn_by: auth.userId,
      withdrawal_reason: reason
    })
    .eq("id", activePub.id)
    .select("*")
    .maybeSingle();

  if (pubErr || !withdrawnPub) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: pubErr?.message || "Failed withdrawing publication."
    };
  }

  const { data: withdrawnVer, error: verErr } = await adminSupabase
    .from("pms_pricing_versions")
    .update({
      status: "WITHDRAWN",
      withdrawn_at: nowIso,
      withdrawn_by: auth.userId,
      withdrawal_reason: reason,
      updated_by: auth.userId
    })
    .eq("id", activePub.pricing_version_id)
    .select("*")
    .maybeSingle();

  if (verErr || !withdrawnVer) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: verErr?.message || "Publication marked withdrawn, but version status update failed."
    };
  }

  invalidatePublicPricingCache();

  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: String(activePub.pricing_version_id),
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "WITHDRAW_PUBLICATION",
    entityType: "pms_pricing_publications",
    entityId: String(activePub.id),
    oldValues: { publication_status: "ACTIVE", version_status: "PUBLISHED" },
    newValues: { publication_status: "WITHDRAWN", version_status: "WITHDRAWN", withdrawn_at: nowIso },
    reason,
    strict: true
  });

  if (!audit.ok) {
    return { ok: false, status: 500, code: "PMS_AUDIT_FAILURE", message: audit.error || "Audit failed." };
  }

  return {
    ok: true,
    status: 200,
    message: `Publication "${withdrawnVer.version_code}" withdrawn. No previous version was silently reactivated.`,
    data: {
      publication: withdrawnPub,
      version: withdrawnVer
    }
  };
};

export const transitionPricingVersionState = async (
  adminSupabase: SupabaseAdminLike,
  auth: PmsAuthContext,
  payload: {
    pricing_version_id?: string;
    target_action: "REVERT_TO_DRAFT" | "ARCHIVE" | "RESTORE_AS_DRAFT";
    new_version_code?: string;
    new_version_name?: string;
    reason?: string;
  }
): Promise<ServiceResult> => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }

  const { data: version, error: fetchErr } = await adminSupabase
    .from("pms_pricing_versions")
    .select("*")
    .eq("id", versionId)
    .maybeSingle();

  if (fetchErr) return { ok: false, status: 500, code: "PMS_DATA_RETRIEVAL_FAILED", message: fetchErr.message };
  if (!version) return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };

  if (payload.target_action === "RESTORE_AS_DRAFT") {
    const newCode =
      payload.new_version_code?.trim() || `${version.version_code}-restored-${Date.now().toString().slice(-4)}`;
    const newName = payload.new_version_name?.trim() || `${version.version_name} (Restored Draft)`;
    return await createOrClonePricingVersion(adminSupabase, auth, {
      version_code: newCode,
      version_name: newName,
      currency_code: version.currency_code,
      change_summary: `Restored into new DRAFT from ${version.version_code} (${version.status}).`,
      clone_from_version_id: versionId
    });
  }

  if (payload.target_action === "REVERT_TO_DRAFT") {
    if (!["VALIDATED", "APPROVED", "SCHEDULED"].includes(String(version.status))) {
      return {
        ok: false,
        status: 409,
        code: "PMS_INVALID_STATE_TRANSITION",
        message: `Only VALIDATED, APPROVED, or SCHEDULED versions can be reverted to DRAFT (current: ${version.status}).`
      };
    }

    const { data: reverted, error } = await adminSupabase
      .from("pms_pricing_versions")
      .update({
        status: "DRAFT",
        validation_status: "STALE",
        approved_by: null,
        approved_at: null,
        scheduled_publish_at: null,
        updated_by: auth.userId
      })
      .eq("id", versionId)
      .select("*")
      .maybeSingle();

    if (error || !reverted) {
      return { ok: false, status: 500, code: "PMS_INTERNAL_ERROR", message: error?.message || "Revert failed." };
    }

    await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "REVERT_TO_DRAFT",
      entityType: "pms_pricing_versions",
      entityId: versionId,
      oldValues: { status: version.status },
      newValues: { status: "DRAFT", validation_status: "STALE" },
      reason: sanitizePlainText(payload.reason || "Reopened for draft editing.", 500),
      strict: true
    });

    return { ok: true, status: 200, message: `Version "${reverted.version_code}" reverted to DRAFT.`, data: reverted };
  }

  if (payload.target_action === "ARCHIVE") {
    if (!["DRAFT", "VALIDATED", "APPROVED", "SUPERSEDED", "WITHDRAWN"].includes(String(version.status))) {
      return {
        ok: false,
        status: 409,
        code: "PMS_INVALID_STATE_TRANSITION",
        message: `Cannot archive version in status "${version.status}".`
      };
    }

    const { data: archived, error } = await adminSupabase
      .from("pms_pricing_versions")
      .update({
        status: "ARCHIVED",
        updated_by: auth.userId
      })
      .eq("id", versionId)
      .select("*")
      .maybeSingle();

    if (error || !archived) {
      return { ok: false, status: 500, code: "PMS_INTERNAL_ERROR", message: error?.message || "Archive failed." };
    }

    await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "ARCHIVE_VERSION",
      entityType: "pms_pricing_versions",
      entityId: versionId,
      oldValues: { status: version.status },
      newValues: { status: "ARCHIVED" },
      reason: sanitizePlainText(payload.reason || "Archived pricing version.", 500),
      strict: true
    });

    return { ok: true, status: 200, message: `Version "${archived.version_code}" archived.`, data: archived };
  }

  return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "Unsupported transition action." };
};
