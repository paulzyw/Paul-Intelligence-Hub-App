import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  handlePmsAdminRequest,
  handlePublicPricingRequest,
  invalidatePublicPricingCache,
  SUPER_ADMIN_PMS_PERMISSIONS,
  type SupabaseAdminLike
} from "../supabase/functions/_shared/pms/index.ts";

function createPhase4Supabase(overrides: Record<string, any[]> = {}) {
  const tables: Record<string, any[]> = {
    profiles: [{ id: "super-1", role: "super_admin" }],
    revos_profiles: [
      {
        id: "super-1",
        role: "super_admin",
        is_active: true,
        account_status: "active",
        expiration_date: null,
        terminated_at: null,
        org_id: null
      }
    ],
    role_permissions: SUPER_ADMIN_PMS_PERMISSIONS.map((permission_key) => ({
      id: randomUUID(),
      role: "super_admin",
      permission_key
    })),
    user_entitlements: [],
    feature_catalog: [
      { id: "GTMOS-000", feature_key: "gtmos", feature_name: "GTMOS Engine", category: "Functional Engine", description: "GTM OS", display_order: 1 },
      { id: "LEAD-000", feature_key: "lead_qualification", feature_name: "Lead Qualification Engine", category: "Functional Engine", description: "Leads", display_order: 2 },
      { id: "PIPE-000", feature_key: "pipeline_assessment", feature_name: "Pipeline Assessment Engine", category: "Functional Engine", description: "Pipeline", display_order: 3 },
      { id: "REV-000", feature_key: "revenue_intelligence", feature_name: "Revenue Intelligence Engine", category: "Advanced Engine", description: "RI", display_order: 4 },
      { id: "T-VE-000", feature_key: "value_engineering", feature_name: "Value Engineering", category: "Advanced Engine", description: "VE", display_order: 29 },
      { id: "PA-001", feature_key: "platform.admin_panel", feature_name: "Admin Panel", category: "Platform Admin", description: "Internal Admin", display_order: 30 },
      { id: "PA-002", feature_key: "platform.revos_console", feature_name: "RevOS Console", category: "Platform Admin", description: "Internal Console", display_order: 31 }
    ],
    role_feature_matrix: [
      { role: "free_user", feature_id: "GTMOS-000", is_enabled: true },
      { role: "paid_user", feature_id: "GTMOS-000", is_enabled: true },
      { role: "super_paid_user", feature_id: "GTMOS-000", is_enabled: true },
      { role: "enterprise_user", feature_id: "GTMOS-000", is_enabled: true },
      { role: "free_user", feature_id: "LEAD-000", is_enabled: true },
      { role: "paid_user", feature_id: "LEAD-000", is_enabled: true },
      { role: "super_paid_user", feature_id: "LEAD-000", is_enabled: true },
      { role: "enterprise_user", feature_id: "LEAD-000", is_enabled: true },
      { role: "free_user", feature_id: "PIPE-000", is_enabled: true },
      { role: "paid_user", feature_id: "PIPE-000", is_enabled: true },
      { role: "super_paid_user", feature_id: "PIPE-000", is_enabled: true },
      { role: "enterprise_user", feature_id: "PIPE-000", is_enabled: true },
      { role: "free_user", feature_id: "REV-000", is_enabled: false },
      { role: "paid_user", feature_id: "REV-000", is_enabled: false },
      { role: "super_paid_user", feature_id: "REV-000", is_enabled: true },
      { role: "enterprise_user", feature_id: "REV-000", is_enabled: true },
      { role: "free_user", feature_id: "T-VE-000", is_enabled: true },
      { role: "paid_user", feature_id: "T-VE-000", is_enabled: true },
      { role: "super_paid_user", feature_id: "T-VE-000", is_enabled: true },
      { role: "enterprise_user", feature_id: "T-VE-000", is_enabled: true },
      { role: "super_admin", feature_id: "PA-002", is_enabled: true },
      { role: "revos_admin", feature_id: "PA-001", is_enabled: true },
      { role: "strategic_partner", feature_id: "GTMOS-000", is_enabled: true }
    ],
    entitlement_catalog: [
      { id: "ENT-001", entitlement_key: "monthly_ai_credits", entitlement_name: "Monthly AI Credits", category: "AI Quota", unit_label: "credits", value_type: "numeric", seat_scalable: true, display_order: 1 },
      { id: "ENT-007", entitlement_key: "data_retention_days", entitlement_name: "Data Retention After Expiration", category: "Retention", unit_label: "days", value_type: "numeric", seat_scalable: false, display_order: 7 },
      { id: "ENT-008", entitlement_key: "rpm_limit", entitlement_name: "Gemini RPM", category: "Rate Limit", unit_label: "req/min", value_type: "numeric", seat_scalable: false, display_order: 8 },
      { id: "ENT-009", entitlement_key: "rpd_limit", entitlement_name: "Gemini RPD", category: "Rate Limit", unit_label: "req/day", value_type: "numeric", seat_scalable: false, display_order: 9 },
      { id: "ENT-010", entitlement_key: "valid_period", entitlement_name: "Account Validity Period", category: "Validity", unit_label: "days", value_type: "validity_period", seat_scalable: false, display_order: 10 }
    ],
    role_entitlement_matrix: [
      { role: "free_user", entitlement_id: "ENT-001", numeric_value: 100, period_mode: null, period_days: null, period_label: null },
      { role: "paid_user", entitlement_id: "ENT-001", numeric_value: 500, period_mode: null, period_days: null, period_label: null },
      { role: "super_paid_user", entitlement_id: "ENT-001", numeric_value: 1000, period_mode: null, period_days: null, period_label: null },
      { role: "enterprise_user", entitlement_id: "ENT-001", numeric_value: 1500, period_mode: null, period_days: null, period_label: null },
      { role: "free_user", entitlement_id: "ENT-007", numeric_value: 7, period_mode: null, period_days: null, period_label: null },
      { role: "paid_user", entitlement_id: "ENT-007", numeric_value: 7, period_mode: null, period_days: null, period_label: null },
      { role: "super_paid_user", entitlement_id: "ENT-007", numeric_value: 7, period_mode: null, period_days: null, period_label: null },
      { role: "enterprise_user", entitlement_id: "ENT-007", numeric_value: 21, period_mode: null, period_days: null, period_label: null },
      { role: "free_user", entitlement_id: "ENT-008", numeric_value: 1, period_mode: null, period_days: null, period_label: null },
      { role: "free_user", entitlement_id: "ENT-009", numeric_value: 20, period_mode: null, period_days: null, period_label: null },
      { role: "free_user", entitlement_id: "ENT-010", numeric_value: null, period_mode: "fixed_days", period_days: 7, period_label: "One Week" },
      { role: "paid_user", entitlement_id: "ENT-010", numeric_value: null, period_mode: "purchased_period", period_days: null, period_label: "Purchased Period" },
      { role: "super_paid_user", entitlement_id: "ENT-010", numeric_value: null, period_mode: "purchased_period", period_days: null, period_label: "Purchased Period" },
      { role: "enterprise_user", entitlement_id: "ENT-010", numeric_value: null, period_mode: "purchased_period", period_days: null, period_label: "Purchased Period" }
    ],
    organization_units: [{ id: randomUUID() }],
    membership_reporting_relationships: [{ id: randomUUID() }],
    organization_roles: [{ id: randomUUID() }],
    membership_license_allocations: [{ id: randomUUID() }],
    organization_subscriptions: [{ id: randomUUID() }],
    record_access_shares: [{ id: randomUUID() }],
    pms_governance_settings: [
      {
        setting_key: "global_pms_policy",
        require_maker_checker: false,
        default_currency_code: "USD",
        allow_live_efme_matrix_sync: true,
        hide_internal_rate_limits: true,
        public_cache_ttl_seconds: 120,
        updated_at: new Date().toISOString()
      }
    ],
    pms_account_plans: [
      { id: "plan-free", plan_code: "FREE", internal_plan_name: "Free User", efme_role_key: "free_user", account_category: "Free", display_order: 1 },
      { id: "plan-paid", plan_code: "PAID", internal_plan_name: "Paid User", efme_role_key: "paid_user", account_category: "Paid", display_order: 2 },
      { id: "plan-super", plan_code: "SUPER_PAID", internal_plan_name: "Super Paid User", efme_role_key: "super_paid_user", account_category: "Super Paid", display_order: 3 },
      { id: "plan-ent", plan_code: "ENTERPRISE", internal_plan_name: "Enterprise User", efme_role_key: "enterprise_user", account_category: "Enterprise", display_order: 4 }
    ],
    pms_pricing_versions: [
      {
        id: "ver-pub-1",
        version_code: "PMS-1.0",
        version_name: "Launch Commercial Baseline",
        status: "PUBLISHED",
        validation_status: "PASSED",
        validation_error_count: 0,
        validation_warning_count: 0,
        validation_summary: {},
        reconciliation_status: "RECONCILED",
        currency_code: "USD",
        effective_from: "2026-01-01T00:00:00Z",
        effective_until: null,
        published_at: "2026-01-01T00:00:00Z",
        published_by: "super-1",
        approved_by: "super-1",
        created_by: "super-1",
        updated_by: "super-1",
        revision_number: 1,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z"
      },
      {
        id: "ver-draft-2",
        version_code: "PMS-2.0-DRAFT",
        version_name: "Unpublished Draft Revision",
        status: "DRAFT",
        validation_status: "NOT_RUN",
        validation_error_count: 0,
        validation_warning_count: 0,
        validation_summary: {},
        reconciliation_status: "PENDING",
        currency_code: "USD",
        created_by: "super-1",
        updated_by: "super-1",
        revision_number: 1,
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z"
      }
    ],
    pms_plan_version_configs: [
      { id: "pvc-free", pricing_version_id: "ver-pub-1", plan_id: "plan-free", display_name: "Free", short_description: "7-day trial", display_badge: "7-Day Trial", highlighted: false, display_order: 1, validity_days: 7, cta_label: "Start Free", cta_route: "/auth?mode=signup", is_visible: true },
      { id: "pvc-paid", pricing_version_id: "ver-pub-1", plan_id: "plan-paid", display_name: "Professional", short_description: "AI workflows", display_badge: null, highlighted: false, display_order: 2, validity_days: null, cta_label: "Choose Professional", cta_route: "", is_visible: true },
      { id: "pvc-super", pricing_version_id: "ver-pub-1", plan_id: "plan-super", display_name: "Elite", short_description: "Full Revenue Intelligence", display_badge: "Most Popular", highlighted: true, display_order: 3, validity_days: null, cta_label: "Choose Elite", cta_route: "", is_visible: true },
      { id: "pvc-ent", pricing_version_id: "ver-pub-1", plan_id: "plan-ent", display_name: "Enterprise", short_description: "Org governance", display_badge: "Custom Scale", highlighted: false, display_order: 4, validity_days: null, cta_label: "Contact Sales", cta_route: "/about/contact", is_visible: true },
      // Draft override that must NEVER leak into public response
      { id: "pvc-draft-paid", pricing_version_id: "ver-draft-2", plan_id: "plan-paid", display_name: "Draft Secret Name", short_description: "Do not leak", display_badge: null, highlighted: false, display_order: 2, validity_days: null, cta_label: "Draft CTA", cta_route: "", is_visible: true }
    ],
    pms_pricing_offers: [
      { id: "off-free", pricing_version_id: "ver-pub-1", plan_id: "plan-free", offer_code: "FREE_ACCESS", offer_name: "Free Access (7 Days)", billing_model: "FREE", billing_interval: "NONE", term_months: null, renewal_mode: "NOT_APPLICABLE", price_amount: 0, currency_code: "USD", price_unit: "NONE", price_reference_period: "NONE", discount_percentage: 0, renewal_price_policy: "NOT_APPLICABLE", is_online_checkout_allowed: false, is_available: true, display_order: 1 },
      { id: "off-paid-mo", pricing_version_id: "ver-pub-1", plan_id: "plan-paid", offer_code: "PAID_MONTHLY", offer_name: "Professional Monthly", billing_model: "SUBSCRIPTION", billing_interval: "MONTHLY", term_months: 1, renewal_mode: "AUTO", price_amount: 49.99, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "MONTH", reference_monthly_price: 49.99, discount_percentage: 0, renewal_price_amount: 49.99, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 2, commercial_notes: "INTERNAL_MARGIN_SENSITIVE" },
      { id: "off-paid-aa", pricing_version_id: "ver-pub-1", plan_id: "plan-paid", offer_code: "PAID_ANNUAL_AUTO", offer_name: "Professional 12-Month Auto", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12, renewal_mode: "AUTO", price_amount: 555, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "TERM", reference_monthly_price: 49.99, discount_percentage: 7.5, renewal_price_amount: 555, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 3 },
      { id: "off-paid-am", pricing_version_id: "ver-pub-1", plan_id: "plan-paid", offer_code: "PAID_ANNUAL_MANUAL", offer_name: "Professional 12-Month Manual", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12, renewal_mode: "MANUAL", price_amount: 555, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "TERM", reference_monthly_price: 49.99, discount_percentage: 7.5, renewal_price_policy: "CURRENT_PUBLISHED_PRICE", is_online_checkout_allowed: true, is_available: true, display_order: 4 },
      { id: "off-super-mo", pricing_version_id: "ver-pub-1", plan_id: "plan-super", offer_code: "SUPER_PAID_MONTHLY", offer_name: "Elite Monthly", billing_model: "SUBSCRIPTION", billing_interval: "MONTHLY", term_months: 1, renewal_mode: "AUTO", price_amount: 69.99, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "MONTH", reference_monthly_price: 69.99, discount_percentage: 0, renewal_price_amount: 69.99, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 5 },
      { id: "off-super-aa", pricing_version_id: "ver-pub-1", plan_id: "plan-super", offer_code: "SUPER_PAID_ANNUAL_AUTO", offer_name: "Elite 12-Month Auto", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12, renewal_mode: "AUTO", price_amount: 777, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "TERM", reference_monthly_price: 69.99, discount_percentage: 7.5, renewal_price_amount: 777, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 6 },
      { id: "off-super-am", pricing_version_id: "ver-pub-1", plan_id: "plan-super", offer_code: "SUPER_PAID_ANNUAL_MANUAL", offer_name: "Elite 12-Month Manual", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12, renewal_mode: "MANUAL", price_amount: 777, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "TERM", reference_monthly_price: 69.99, discount_percentage: 7.5, renewal_price_policy: "CURRENT_PUBLISHED_PRICE", is_online_checkout_allowed: true, is_available: true, display_order: 7 },
      { id: "off-ent", pricing_version_id: "ver-pub-1", plan_id: "plan-ent", offer_code: "ENTERPRISE_PER_SEAT", offer_name: "Enterprise Per-Seat", billing_model: "OFFLINE_CONTRACT", billing_interval: "MONTHLY", term_months: 24, renewal_mode: "NOT_APPLICABLE", price_amount: 399, currency_code: "USD", price_unit: "SEAT", price_reference_period: "MONTH", reference_monthly_price: 399, discount_percentage: 0, renewal_price_policy: "NOT_APPLICABLE", is_online_checkout_allowed: false, is_available: true, display_order: 8 },
      { id: "off-draft-mo", pricing_version_id: "ver-draft-2", plan_id: "plan-paid", offer_code: "PAID_MONTHLY", offer_name: "Draft $999 Offer", billing_model: "SUBSCRIPTION", billing_interval: "MONTHLY", term_months: 1, renewal_mode: "AUTO", price_amount: 999, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "MONTH", discount_percentage: 0, renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 2 }
    ],
    pms_enterprise_pricing_configs: [
      {
        id: "ent-cfg-1",
        pricing_version_id: "ver-pub-1",
        price_offer_id: "off-ent",
        indicative_price_per_seat: 399,
        currency_code: "USD",
        reference_period: "MONTH",
        minimum_term_months: 24,
        prepaid_required: true,
        minimum_seats: 5,
        default_seats: 10,
        maximum_display_seats: 250,
        show_calculator: true,
        pricing_disclaimer: "Indicative pricing; minimum 24 months prepaid.",
        contact_sales_label: "Contact Sales",
        contact_sales_route: "/about/contact"
      }
    ],
    pms_plan_benefit_profiles: [
      { id: "ben-1", pricing_version_id: "ver-pub-1", plan_id: "plan-free", benefit_code: "FREE_CORE", benefit_title: "Core Engines", benefit_description: "Core access", benefit_category: "CORE_CAPABILITY", display_order: 1, is_visible: true }
    ],
    pms_feature_categories: [
      { id: "cat-core", pricing_version_id: "ver-pub-1", category_code: "CORE_ENGINES", category_name: "Core Revenue Engines", display_order: 1, is_visible: true },
      { id: "cat-ri", pricing_version_id: "ver-pub-1", category_code: "REV_INT", category_name: "Revenue Intelligence", display_order: 5, is_visible: true },
      { id: "cat-ve", pricing_version_id: "ver-pub-1", category_code: "VALUE_ENG", category_name: "Value Engineering", display_order: 6, is_visible: true }
    ],
    pms_plan_feature_presentations: [
      { id: "fp-1", pricing_version_id: "ver-pub-1", feature_id: "GTMOS-000", category_id: "cat-core", display_name: "GTMOS Engine", display_order: 1, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-2", pricing_version_id: "ver-pub-1", feature_id: "LEAD-000", category_id: "cat-core", display_name: "Lead Qualification Engine", display_order: 2, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-3", pricing_version_id: "ver-pub-1", feature_id: "PIPE-000", category_id: "cat-core", display_name: "Pipeline Assessment Engine", display_order: 3, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-4", pricing_version_id: "ver-pub-1", feature_id: "REV-000", category_id: "cat-ri", display_name: "Revenue Intelligence Engine", display_order: 4, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-5", pricing_version_id: "ver-pub-1", feature_id: "T-VE-000", category_id: "cat-ve", display_name: "Value Engineering", display_order: 29, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-pa1", pricing_version_id: "ver-pub-1", feature_id: "PA-001", category_id: "cat-core", display_name: "Admin Panel", display_order: 30, is_customer_facing: false, is_visible: false, source_verified: true },
      { id: "fp-pa2", pricing_version_id: "ver-pub-1", feature_id: "PA-002", category_id: "cat-core", display_name: "RevOS Console", display_order: 31, is_customer_facing: false, is_visible: false, source_verified: true }
    ],
    pms_plan_entitlement_presentations: [
      { id: "ep-1", pricing_version_id: "ver-pub-1", entitlement_id: "ENT-001", display_name: "Monthly AI Credits", unit_display_label: "credits", period_label: "Monthly reset (PT)", enterprise_scaling_note: "Scales linearly per purchased Enterprise seat", display_order: 1, is_internal_only: false, is_visible: true, source_verified: true },
      { id: "ep-7", pricing_version_id: "ver-pub-1", entitlement_id: "ENT-007", display_name: "Data Retention After Expiration", unit_display_label: "days", period_label: "Post-expiration", enterprise_scaling_note: null, display_order: 7, is_internal_only: false, is_visible: true, source_verified: true },
      { id: "ep-8", pricing_version_id: "ver-pub-1", entitlement_id: "ENT-008", display_name: "Gemini RPM", unit_display_label: "req/min", period_label: "Per minute", enterprise_scaling_note: null, display_order: 8, is_internal_only: true, is_visible: false, source_verified: true },
      { id: "ep-9", pricing_version_id: "ver-pub-1", entitlement_id: "ENT-009", display_name: "Gemini RPD", unit_display_label: "req/day", period_label: "Per day", enterprise_scaling_note: null, display_order: 9, is_internal_only: true, is_visible: false, source_verified: true },
      { id: "ep-10", pricing_version_id: "ver-pub-1", entitlement_id: "ENT-010", display_name: "Account Validity Period", unit_display_label: "days", period_label: "Account validity", enterprise_scaling_note: null, display_order: 10, is_internal_only: false, is_visible: true, source_verified: true }
    ],
    pms_enterprise_capability_presentations: [
      { id: "cap-verified", pricing_version_id: "ver-pub-1", plan_id: "plan-ent", capability_code: "UOAMS_ORG_UNITS", capability_name: "Organizational Unit Hierarchy", capability_description: "Verified org hierarchy", uoams_reference: "public.organization_units", implementation_status: "VERIFIED", source_verified: true, display_order: 1, is_visible: true },
      { id: "cap-unverified", pricing_version_id: "ver-pub-1", plan_id: "plan-ent", capability_code: "UNVERIFIED_PROJ_COORD", capability_name: "Project Coordination", capability_description: "Must never leak publicly", uoams_reference: "planned", implementation_status: "NOT_VERIFIED", source_verified: false, display_order: 2, is_visible: true }
    ],
    pms_pricing_page_contents: [
      { id: "cnt-1", pricing_version_id: "ver-pub-1", content_key: "PRICING_PAGE_HEADLINE", content_type: "TEXT", content_title: "Headline", content_body: { text: "Transparent Revenue Operating System Pricing" }, display_location: "HERO", display_order: 1, is_visible: true },
      { id: "cnt-ann", pricing_version_id: "ver-pub-1", content_key: "ANNUAL_DISCOUNT_EXPLANATION", content_type: "TEXT", content_title: "Annual Savings", content_body: { text: "Save 7.5% compared to 12 monthly payments." }, display_location: "BILLING_SELECTOR", display_order: 2, is_visible: true },
      { id: "cnt-ren", pricing_version_id: "ver-pub-1", content_key: "SUBSCRIPTION_RENEWAL_EXPLANATION", content_type: "TEXT", content_title: "Renewal", content_body: { text: "Auto and manual annual renewal options supported." }, display_location: "BILLING_SELECTOR", display_order: 3, is_visible: true },
      { id: "cnt-terms", pricing_version_id: "ver-pub-1", content_key: "PRICING_TERMS_NOTICE", content_type: "TEXT", content_title: "Terms", content_body: { text: "Governed by RevOS Terms and Paddle Merchant of Record billing." }, display_location: "LEGAL_NOTICE", display_order: 4, is_visible: true },
      { id: "cnt-hidden", pricing_version_id: "ver-pub-1", content_key: "INTERNAL_UNPUBLISHED_NOTE", content_type: "TEXT", content_title: "Internal", content_body: { text: "Hidden unpublished item" }, display_location: "LEGAL_NOTICE", display_order: 5, is_visible: false }
    ],
    pms_pricing_publications: [
      {
        id: "pub-1",
        pricing_version_id: "ver-pub-1",
        publication_status: "ACTIVE",
        published_at: "2026-01-01T00:00:00Z",
        published_by: "super-1",
        content_hash: "abcdef1234567890abcdef1234567890"
      }
    ],
    pms_pricing_reconciliation_logs: [],
    pms_audit_events: [],
    revos_auth_audit_logs: []
  };

  for (const [k, v] of Object.entries(overrides)) {
    tables[k] = v.map((r) => ({ ...r }));
  }

  const makeQuery = (table: string) => {
    const filters: Array<(r: any) => boolean> = [];
    let orderBy: { col: string; asc: boolean } | null = null;
    let limitN: number | null = null;
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: any = null;
    let wantHead = false;
    let wantCount = false;

    const execute = async () => {
      const store = tables[table] || (tables[table] = []);
      if (op === "insert") {
        const items = (Array.isArray(payload) ? payload : [payload]).map((item) => ({
          id: item.id || randomUUID(),
          ...item
        }));
        store.push(...items);
        return { data: items, error: null, count: items.length };
      }
      if (op === "update") {
        const matched: any[] = [];
        for (let i = 0; i < store.length; i++) {
          if (filters.every((fn) => fn(store[i]))) {
            store[i] = { ...store[i], ...payload };
            matched.push({ ...store[i] });
          }
        }
        return { data: matched, error: null, count: matched.length };
      }
      if (op === "delete") {
        const remaining: any[] = [];
        const deleted: any[] = [];
        for (const r of store) {
          if (filters.every((fn) => fn(r))) deleted.push(r);
          else remaining.push(r);
        }
        tables[table] = remaining;
        return { data: deleted, error: null, count: deleted.length };
      }
      let rows = store.filter((r) => filters.every((fn) => fn(r))).map((r) => ({ ...r }));
      const total = rows.length;
      if (orderBy) {
        const { col, asc } = orderBy;
        rows.sort((a, b) => (a[col] === b[col] ? 0 : a[col] < b[col] ? (asc ? -1 : 1) : asc ? 1 : -1));
      }
      if (limitN !== null) rows = rows.slice(0, limitN);
      return { data: wantHead ? null : rows, error: null, count: wantCount ? total : rows.length };
    };

    const builder: any = {
      select(_c?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.count) wantCount = true;
        if (opts?.head) wantHead = true;
        return builder;
      },
      insert(rows: any) { op = "insert"; payload = rows; return builder; },
      update(patch: any) { op = "update"; payload = patch; return builder; },
      delete() { op = "delete"; return builder; },
      eq(col: string, val: any) { filters.push((r) => r[col] === val); return builder; },
      neq(col: string, val: any) { filters.push((r) => r[col] !== val); return builder; },
      in(col: string, vals: any[]) { const s = new Set(vals); filters.push((r) => s.has(r[col])); return builder; },
      order(col: string, opts?: { ascending?: boolean }) { orderBy = { col, asc: opts?.ascending !== false }; return builder; },
      limit(n: number) { limitN = n; return builder; },
      async maybeSingle() {
        const res = await execute();
        return { data: Array.isArray(res.data) ? res.data[0] ?? null : res.data, error: res.error, count: res.count };
      },
      then(resolve: any, reject: any) { return execute().then(resolve, reject); }
    };
    return builder;
  };

  const client: SupabaseAdminLike = {
    auth: {
      async getUser() {
        return { data: { user: null }, error: { message: "Anonymous public endpoint" } };
      }
    },
    from: (table: string) => makeQuery(table),
    async rpc() {
      return { data: null, error: null };
    }
  };

  return { client, tables };
}

test("DOC-09 API-001..014: Public read-only access, complete commercial offers, strict filtering & ETag/Cache-Control headers", async () => {
  invalidatePublicPricingCache();
  const { client } = createPhase4Supabase();

  // API-001: Public GET without auth succeeds + emits ETag & safe Cache-Control
  const res = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("X-PMS-Version"), "PMS-1.0");
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=0, s-maxage=30, must-revalidate");
  const etag = res.headers.get("ETag");
  assert.ok(etag && etag.startsWith('W/"'));

  const payload: any = await res.json();
  assert.equal(payload.success, true);
  assert.equal(payload.data.metadata.currency_code, "USD");
  assert.equal(payload.data.metadata.tax_display, "EXCLUSIVE");

  // If-None-Match returns 304 Not Modified cleanly
  const notModRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", {
      method: "GET",
      headers: { "If-None-Match": etag! }
    }),
    client
  );
  assert.equal(notModRes.status, 304);

  // POST invocation (used by supabase.functions.invoke) with empty body succeeds too
  const postRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "POST" }),
    client
  );
  assert.equal(postRes.status, 200);

  // Draft values must NEVER leak (API-007)
  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes("Draft Secret Name"), false);
  assert.equal(serialized.includes("INTERNAL_MARGIN_SENSITIVE"), false);
  assert.equal(serialized.includes("Hidden unpublished item"), false);
  assert.equal(serialized.includes("super-1"), false);
  assert.equal(serialized.includes("strategic_partner"), false);
  assert.equal(serialized.includes("revos_admin"), false);
  assert.equal(serialized.includes("super_admin"), false);

  // Commercial offers check (Free + 3 Paid + 3 Super Paid + Enterprise offer)
  const offers = payload.data.commercial_offers;
  const paidAuto = offers.find((o: any) => o.offer_code === "PAID_ANNUAL_AUTO");
  const paidManual = offers.find((o: any) => o.offer_code === "PAID_ANNUAL_MANUAL");
  assert.equal(paidAuto.tax_display, "EXCLUSIVE");
  assert.equal(paidAuto.renewal_period_months, 12);
  assert.equal(paidAuto.entitlement_profile, "paid_user");
  assert.match(paidAuto.renewal_disclosure, /Automatically renews/i);
  assert.equal(paidManual.renewal_period_months, null);
  assert.match(paidManual.renewal_disclosure, /Manual renewal/i);

  // Unverified Enterprise capabilities excluded (API-011), verified UOAMS retained
  assert.deepEqual(
    payload.data.enterprise_capabilities.capabilities.map((c: any) => c.capability_code),
    ["UOAMS_ORG_UNITS"]
  );

  // Legal disclosures & non-linear Enterprise retention entitlement check
  assert.equal(payload.data.legal_disclosures.free_validity_days, 7);
  assert.equal(payload.data.legal_disclosures.legal_links.terms_of_service, "/terms-of-service");
  assert.equal(payload.data.legal_disclosures.legal_links.privacy_policy, "/privacy-policy");
  assert.equal(payload.data.legal_disclosures.legal_links.refund_policy, "/refund-policy");

  const entRetention = payload.data.usage_comparison.entitlements.find(
    (e: any) => e.entitlement_id === "ENT-007"
  );
  assert.equal(entRetention.seat_scalable, false);
  assert.equal(entRetention.enterprise_scaling_note, null);
  assert.equal(entRetention.values.ENTERPRISE.value_numeric, 21);
});

test("DOC-09 API-002..005 & include/method validation + Contact Sales-only Enterprise fallback + Incomplete Publication block", async () => {
  invalidatePublicPricingCache();
  const { client, tables } = createPhase4Supabase();

  // API-003: Unsupported currency rejected 400
  const badCur = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing?currency=XYZ", { method: "GET" }),
    client
  );
  assert.equal(badCur.status, 400);
  assert.equal(badCur.headers.get("Cache-Control"), "no-store");

  // API-002: Supported currency param not matching publication currency signals fallback cleanly without browser FX math
  const eurRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing?currency=EUR&locale=en-GB", { method: "GET" }),
    client
  );
  assert.equal(eurRes.status, 200);
  const eurJson: any = await eurRes.json();
  assert.equal(eurJson.data.metadata.currency_code, "USD");
  assert.equal(eurJson.data.metadata.currency_fallback_applied, true);
  assert.equal(eurJson.data.metadata.requested_locale, "en-GB");
  assert.equal(eurJson.data.metadata.locale_fallback_applied, true);

  // API-005: Invalid locale rejected 400
  const badLoc = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing?locale=bad!!locale", { method: "GET" }),
    client
  );
  assert.equal(badLoc.status, 400);

  // Optional include filter works & rejects invalid section tokens
  const incOk = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing?include=plans,offers", { method: "GET" }),
    client
  );
  assert.equal(incOk.status, 200);
  const incJson: any = await incOk.json();
  assert.ok(incJson.data.pricing_plans);
  assert.ok(incJson.data.commercial_offers);
  assert.equal(incJson.data.feature_comparison, undefined);

  const incBad = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing?include=plans,internal_admin", { method: "GET" }),
    client
  );
  assert.equal(incBad.status, 400);

  // Disallowed HTTP method -> 405
  const delRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "DELETE" }),
    client
  );
  assert.equal(delRes.status, 405);

  // Contact Sales-Only Enterprise mode when indicative price = 0
  tables.pms_enterprise_pricing_configs[0].indicative_price_per_seat = 0;
  invalidatePublicPricingCache();
  const csRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  assert.equal(csRes.status, 200);
  const csJson: any = await csRes.json();
  assert.equal(csJson.data.enterprise_pricing.pricing_model, "CONTACT_SALES_ONLY");
  assert.equal(csJson.data.enterprise_pricing.indicative_pricing_available, false);
  assert.equal(csJson.data.enterprise_pricing.online_checkout, false);

  // API-012: Incomplete published version (drop PAID_MONTHLY) blocks partial payload with 500 PMS_PUBLIC_DATA_INCOMPLETE
  tables.pms_pricing_offers = tables.pms_pricing_offers.filter((o) => o.offer_code !== "PAID_MONTHLY");
  invalidatePublicPricingCache();
  const incompleteRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  assert.equal(incompleteRes.status, 500);
  assert.equal(incompleteRes.headers.get("Cache-Control"), "no-store");
  const incompleteJson: any = await incompleteRes.json();
  assert.equal(incompleteJson.error.code, "PMS_PUBLIC_DATA_INCOMPLETE");
});

test("Public pricing API exposes original_price_amount on monthly promo without altering annual baseline savings", async () => {
  invalidatePublicPricingCache();
  const { client, tables } = createPhase4Supabase();

  const paidMo = tables.pms_pricing_offers.find((o) => o.offer_code === "PAID_MONTHLY");
  assert.ok(paidMo);
  paidMo.price_amount = 39.99;
  paidMo.reference_monthly_price = 49.99;
  paidMo.discount_percentage = 20;

  const res = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  assert.equal(res.status, 200);
  const json: any = await res.json();
  const offers = json.data.commercial_offers;

  const pubPaidMo = offers.find((o: any) => o.offer_code === "PAID_MONTHLY");
  assert.equal(pubPaidMo.price_amount, 39.99);
  assert.equal(pubPaidMo.discount_percentage, 20);
  assert.equal(pubPaidMo.original_price_amount, 49.99);

  // Non-discounted monthly & annual offers return null original_price_amount
  const pubSuperMo = offers.find((o: any) => o.offer_code === "SUPER_PAID_MONTHLY");
  assert.equal(pubSuperMo.original_price_amount, null);

  const pubPaidAnnual = offers.find((o: any) => o.offer_code === "PAID_ANNUAL_AUTO");
  assert.equal(pubPaidAnnual.original_price_amount, null);
  // Annual reference total MUST remain 12 * 49.99 = 599.88 (NOT 12 * 39.99 = 479.88)
  assert.equal(pubPaidAnnual.annual_reference_total, 599.88);
  assert.equal(pubPaidAnnual.annual_savings, 44.88);
  assert.equal(pubPaidAnnual.effective_monthly_equivalent, 46.25);
});

