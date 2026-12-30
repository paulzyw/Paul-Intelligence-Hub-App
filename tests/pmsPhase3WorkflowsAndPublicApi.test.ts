import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  handlePmsAdminRequest,
  handlePublicPricingRequest,
  invalidatePublicPricingCache,
  SUPER_ADMIN_PMS_PERMISSIONS,
  type SupabaseAdminLike
} from "../supabase/functions/_shared/pms/index.ts";

function createPhase3Supabase(overrides: Record<string, any[]> = {}) {
  const tables: Record<string, any[]> = {
    profiles: [
      { id: "super-1", role: "super_admin" },
      { id: "super-2", role: "super_admin" },
      { id: "paid-1", role: "paid_user" }
    ],
    revos_profiles: [
      { id: "super-1", role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: null },
      { id: "super-2", role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: null },
      { id: "paid-1", role: "paid_user", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: null }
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
      { id: "PA-001", feature_key: "platform.admin_panel", feature_name: "Admin Panel", category: "Platform Admin", description: "Admin", display_order: 30 },
      { id: "PA-002", feature_key: "platform.revos_console", feature_name: "RevOS Console", category: "Platform Admin", description: "Console", display_order: 31 }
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
      { role: "enterprise_user", feature_id: "T-VE-000", is_enabled: true }
    ],
    entitlement_catalog: [
      { id: "ENT-001", entitlement_key: "monthly_ai_credits", entitlement_name: "Monthly AI Credits", category: "AI Quota", unit_label: "credits", value_type: "numeric", seat_scalable: true, display_order: 1 },
      { id: "ENT-007", entitlement_key: "data_retention_days", entitlement_name: "Data Retention After Expiration", category: "Retention", unit_label: "days", value_type: "numeric", seat_scalable: false, display_order: 7 },
      { id: "ENT-008", entitlement_key: "rpm_limit", entitlement_name: "Gemini RPM", category: "Rate Limit", unit_label: "req/min", value_type: "numeric", seat_scalable: false, display_order: 8 },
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
        public_cache_ttl_seconds: 60,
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
        id: "ver-1",
        version_code: "PMS-1.0",
        version_name: "RevOS Launch Baseline v1.0",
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
        created_at: "2026-12-26T00:00:00Z",
        updated_at: "2026-12-26T00:00:00Z"
      }
    ],
    pms_plan_version_configs: [
      { id: "pvc-free", pricing_version_id: "ver-1", plan_id: "plan-free", display_name: "Free", short_description: "7-day trial", display_badge: "7-Day Trial", highlighted: false, display_order: 1, validity_days: 7, cta_label: "Start Free", cta_route: "/auth?mode=signup", is_visible: true },
      { id: "pvc-paid", pricing_version_id: "ver-1", plan_id: "plan-paid", display_name: "Professional", short_description: "AI workflows", display_badge: null, highlighted: false, display_order: 2, validity_days: null, cta_label: "Choose Professional", cta_route: "", is_visible: true },
      { id: "pvc-super", pricing_version_id: "ver-1", plan_id: "plan-super", display_name: "Elite", short_description: "Full Revenue Intelligence", display_badge: "Most Popular", highlighted: true, display_order: 3, validity_days: null, cta_label: "Choose Elite", cta_route: "", is_visible: true },
      { id: "pvc-ent", pricing_version_id: "ver-1", plan_id: "plan-ent", display_name: "Enterprise", short_description: "Org governance", display_badge: "Custom Scale", highlighted: false, display_order: 4, validity_days: null, cta_label: "Contact Sales", cta_route: "/about/contact", is_visible: true }
    ],
    pms_pricing_offers: [
      { id: "off-free", pricing_version_id: "ver-1", plan_id: "plan-free", offer_code: "FREE_ACCESS", offer_name: "Free Access (7 Days)", billing_model: "FREE", billing_interval: "NONE", term_months: null, renewal_mode: "NOT_APPLICABLE", price_amount: 0, currency_code: "USD", price_unit: "NONE", price_reference_period: "NONE", discount_percentage: 0, renewal_price_policy: "NOT_APPLICABLE", is_online_checkout_allowed: false, is_available: true, display_order: 1 },
      { id: "off-paid-mo", pricing_version_id: "ver-1", plan_id: "plan-paid", offer_code: "PAID_MONTHLY", offer_name: "Professional Monthly", billing_model: "SUBSCRIPTION", billing_interval: "MONTHLY", term_months: 1, renewal_mode: "AUTO", price_amount: 49.99, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "MONTH", reference_monthly_price: 49.99, discount_percentage: 0, renewal_price_amount: 49.99, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 2, commercial_notes: "INTERNAL SECRET MARGIN NOTE" },
      { id: "off-paid-aa", pricing_version_id: "ver-1", plan_id: "plan-paid", offer_code: "PAID_ANNUAL_AUTO", offer_name: "Professional 12-Month Auto", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12, renewal_mode: "AUTO", price_amount: 555, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "TERM", reference_monthly_price: 49.99, discount_percentage: 7.5, renewal_price_amount: 555, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 3 },
      { id: "off-paid-am", pricing_version_id: "ver-1", plan_id: "plan-paid", offer_code: "PAID_ANNUAL_MANUAL", offer_name: "Professional 12-Month Manual", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12, renewal_mode: "MANUAL", price_amount: 555, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "TERM", reference_monthly_price: 49.99, discount_percentage: 7.5, renewal_price_policy: "CURRENT_PUBLISHED_PRICE", is_online_checkout_allowed: true, is_available: true, display_order: 4 },
      { id: "off-super-mo", pricing_version_id: "ver-1", plan_id: "plan-super", offer_code: "SUPER_PAID_MONTHLY", offer_name: "Elite Monthly", billing_model: "SUBSCRIPTION", billing_interval: "MONTHLY", term_months: 1, renewal_mode: "AUTO", price_amount: 69.99, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "MONTH", reference_monthly_price: 69.99, discount_percentage: 0, renewal_price_amount: 69.99, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 5 },
      { id: "off-super-aa", pricing_version_id: "ver-1", plan_id: "plan-super", offer_code: "SUPER_PAID_ANNUAL_AUTO", offer_name: "Elite 12-Month Auto", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12, renewal_mode: "AUTO", price_amount: 777, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "TERM", reference_monthly_price: 69.99, discount_percentage: 7.5, renewal_price_amount: 777, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL", is_online_checkout_allowed: true, is_available: true, display_order: 6 },
      { id: "off-super-am", pricing_version_id: "ver-1", plan_id: "plan-super", offer_code: "SUPER_PAID_ANNUAL_MANUAL", offer_name: "Elite 12-Month Manual", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12, renewal_mode: "MANUAL", price_amount: 777, currency_code: "USD", price_unit: "ACCOUNT", price_reference_period: "TERM", reference_monthly_price: 69.99, discount_percentage: 7.5, renewal_price_policy: "CURRENT_PUBLISHED_PRICE", is_online_checkout_allowed: true, is_available: true, display_order: 7 },
      { id: "off-ent", pricing_version_id: "ver-1", plan_id: "plan-ent", offer_code: "ENTERPRISE_PER_SEAT", offer_name: "Enterprise Per-Seat", billing_model: "OFFLINE_CONTRACT", billing_interval: "MONTHLY", term_months: 24, renewal_mode: "NOT_APPLICABLE", price_amount: 399, currency_code: "USD", price_unit: "SEAT", price_reference_period: "MONTH", reference_monthly_price: 399, discount_percentage: 0, renewal_price_policy: "NOT_APPLICABLE", is_online_checkout_allowed: false, is_available: true, display_order: 8 }
    ],
    pms_enterprise_pricing_configs: [
      {
        id: "ent-cfg-1",
        pricing_version_id: "ver-1",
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
        pricing_disclaimer: "Indicative per-seat rate; minimum 24 months prepaid.",
        contact_sales_label: "Contact Sales",
        contact_sales_route: "/about/contact"
      }
    ],
    pms_plan_benefit_profiles: [
      { id: "ben-1", pricing_version_id: "ver-1", plan_id: "plan-free", benefit_code: "FREE_CORE", benefit_title: "Core Engines", benefit_description: "Core access", benefit_category: "CORE_CAPABILITY", display_order: 1, is_visible: true }
    ],
    pms_feature_categories: [
      { id: "cat-core", pricing_version_id: "ver-1", category_code: "CORE_ENGINES", category_name: "Core Revenue Engines", display_order: 1, is_visible: true },
      { id: "cat-ri", pricing_version_id: "ver-1", category_code: "REV_INT", category_name: "Revenue Intelligence", display_order: 5, is_visible: true },
      { id: "cat-ve", pricing_version_id: "ver-1", category_code: "VALUE_ENG", category_name: "Value Engineering", display_order: 6, is_visible: true }
    ],
    pms_plan_feature_presentations: [
      { id: "fp-1", pricing_version_id: "ver-1", feature_id: "GTMOS-000", category_id: "cat-core", display_name: "GTMOS Engine", display_order: 1, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-2", pricing_version_id: "ver-1", feature_id: "LEAD-000", category_id: "cat-core", display_name: "Lead Qualification Engine", display_order: 2, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-3", pricing_version_id: "ver-1", feature_id: "PIPE-000", category_id: "cat-core", display_name: "Pipeline Assessment Engine", display_order: 3, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-4", pricing_version_id: "ver-1", feature_id: "REV-000", category_id: "cat-ri", display_name: "Revenue Intelligence Engine", display_order: 4, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-5", pricing_version_id: "ver-1", feature_id: "T-VE-000", category_id: "cat-ve", display_name: "Value Engineering", display_order: 29, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-pa1", pricing_version_id: "ver-1", feature_id: "PA-001", category_id: "cat-core", display_name: "Admin Panel", display_order: 30, is_customer_facing: false, is_visible: false, source_verified: true },
      { id: "fp-pa2", pricing_version_id: "ver-1", feature_id: "PA-002", category_id: "cat-core", display_name: "RevOS Console", display_order: 31, is_customer_facing: false, is_visible: false, source_verified: true }
    ],
    pms_plan_entitlement_presentations: [
      { id: "ep-1", pricing_version_id: "ver-1", entitlement_id: "ENT-001", display_name: "Monthly AI Credits", unit_display_label: "credits", period_label: "Monthly reset (PT)", enterprise_scaling_note: "Scales linearly per purchased Enterprise seat", display_order: 1, is_internal_only: false, is_visible: true, source_verified: true },
      { id: "ep-7", pricing_version_id: "ver-1", entitlement_id: "ENT-007", display_name: "Data Retention After Expiration", unit_display_label: "days", period_label: "Post-expiration", enterprise_scaling_note: null, display_order: 7, is_internal_only: false, is_visible: true, source_verified: true },
      { id: "ep-8", pricing_version_id: "ver-1", entitlement_id: "ENT-008", display_name: "Gemini RPM", unit_display_label: "req/min", period_label: "Per minute", enterprise_scaling_note: null, display_order: 8, is_internal_only: true, is_visible: false, source_verified: true },
      { id: "ep-10", pricing_version_id: "ver-1", entitlement_id: "ENT-010", display_name: "Account Validity Period", unit_display_label: "days", period_label: "Account validity", enterprise_scaling_note: null, display_order: 10, is_internal_only: false, is_visible: true, source_verified: true }
    ],
    pms_enterprise_capability_presentations: [
      { id: "cap-1", pricing_version_id: "ver-1", plan_id: "plan-ent", capability_code: "UOAMS_ORG_UNITS", capability_name: "Organizational Unit Hierarchy", capability_description: "Hierarchy closures", uoams_reference: "public.organization_units", implementation_status: "VERIFIED", source_verified: true, display_order: 1, is_visible: true }
    ],
    pms_pricing_page_contents: [
      { id: "cnt-1", pricing_version_id: "ver-1", content_key: "PRICING_PAGE_HEADLINE", content_type: "TEXT", content_title: "Headline", content_body: { text: "Transparent Revenue Operating System Pricing" }, display_location: "HERO", display_order: 1, is_visible: true },
      { id: "cnt-faq", pricing_version_id: "ver-1", content_key: "PRICING_FAQ", content_type: "FAQ_LIST", content_title: "FAQ", content_body: [{ question: "Trial?", answer: "7 days." }], display_location: "FAQ_SECTION", display_order: 2, is_visible: true }
    ],
    pms_pricing_publications: [],
    pms_pricing_reconciliation_logs: [],
    pms_audit_events: [],
    revos_auth_audit_logs: []
  };

  for (const [k, v] of Object.entries(overrides)) {
    tables[k] = v.map((r) => ({ ...r }));
  }

  const tokenUsers: Record<string, { id: string; email: string }> = {
    "hdr.super1.sig": { id: "super-1", email: "super1@revos.test" },
    "hdr.super2.sig": { id: "super-2", email: "super2@revos.test" },
    "hdr.paid1.sig": { id: "paid-1", email: "paid@revos.test" }
  };

  const makeQuery = (table: string) => {
    const filters: Array<(r: any) => boolean> = [];
    let orderBy: { col: string; asc: boolean } | null = null;
    let limitN: number | null = null;
    let rangeSlice: [number, number] | null = null;
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: any = null;
    let wantHead = false;
    let wantCount = false;

    const execute = async () => {
      const store = tables[table] || (tables[table] = []);
      const nowIso = new Date().toISOString();

      if (op === "insert") {
        const items = Array.isArray(payload) ? payload : [payload];
        const inserted = items.map((item) => ({
          id: item.id || randomUUID(),
          created_at: item.created_at || nowIso,
          updated_at: item.updated_at || nowIso,
          ...item
        }));
        store.push(...inserted);
        return { data: inserted, error: null, count: inserted.length };
      }

      if (op === "update") {
        const matched: any[] = [];
        for (let i = 0; i < store.length; i++) {
          if (filters.every((fn) => fn(store[i]))) {
            const next = { ...store[i], ...payload, updated_at: nowIso };
            if (
              table === "pms_pricing_versions" &&
              store[i].status === "DRAFT" &&
              ((payload.currency_code && payload.currency_code !== store[i].currency_code) ||
                (payload.effective_from !== undefined && payload.effective_from !== store[i].effective_from) ||
                (payload.effective_until !== undefined && payload.effective_until !== store[i].effective_until))
            ) {
              next.revision_number = Number(store[i].revision_number || 1) + 1;
            }
            store[i] = next;
            matched.push({ ...next });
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
      if (rangeSlice) rows = rows.slice(rangeSlice[0], rangeSlice[1] + 1);
      else if (limitN !== null) rows = rows.slice(0, limitN);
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
      gte(col: string, val: any) { filters.push((r) => String(r[col] ?? "") >= String(val)); return builder; },
      lte(col: string, val: any) { filters.push((r) => String(r[col] ?? "") <= String(val)); return builder; },
      order(col: string, opts?: { ascending?: boolean }) { orderBy = { col, asc: opts?.ascending !== false }; return builder; },
      range(a: number, b: number) { rangeSlice = [a, b]; return builder; },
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
      async getUser(token: string) {
        const u = tokenUsers[token];
        return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: "Invalid" } };
      }
    },
    from: (table: string) => makeQuery(table),
    async rpc(fn: string, args: Record<string, unknown> = {}) {
      if (fn === "verify_revos_authorization") {
        const p = tables.revos_profiles.find((r) => r.id === args.p_user_id);
        return { data: { authorized: p?.role === "super_admin" }, error: null };
      }
      if (fn === "pms_validate_pricing_version_db") {
        return { data: { valid: true, errors: [], warnings: [] }, error: null };
      }
      return { data: null, error: null };
    }
  };

  return { client, tables };
}

const postAdmin = (client: SupabaseAdminLike, action: string, payload: Record<string, any> = {}, token = "hdr.super1.sig") =>
  handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action, payload })
    }),
    client,
    "anon-key"
  );

test("Reconciliation detects EFME/Catalog/UOAMS discrepancies without altering published prices", async () => {
  invalidatePublicPricingCache();
  const { client, tables } = createPhase3Supabase();

  // Baseline reconcile passes
  const resOk = await postAdmin(client, "reconcile-pms-source-data", {
    pricing_version_id: "ver-1",
    source_scope: "ALL"
  });
  assert.equal(resOk.status, 200);
  const okJson: any = await resOk.json();
  assert.equal(okJson.data.reconciliation_status, "RECONCILED");
  assert.equal(okJson.data.discrepancy_count, 0);

  // Add unverified UOAMS capability marked visible + add unmapped feature in catalog
  tables.pms_enterprise_capability_presentations.push({
    id: "cap-bad",
    pricing_version_id: "ver-1",
    plan_id: "plan-ent",
    capability_code: "UNVERIFIED_PROJ_COORD",
    capability_name: "Project Coordination",
    uoams_reference: "planned.table",
    implementation_status: "NOT_VERIFIED",
    source_verified: false,
    is_visible: true,
    display_order: 2
  });
  tables.feature_catalog.push({
    id: "PIPE-006",
    feature_key: "pipe.business_case_intelligence",
    feature_name: "Business Case Intelligence",
    category: "Advanced Feature",
    display_order: 28
  });

  const resBad = await postAdmin(client, "reconcile-pms-source-data", {
    pricing_version_id: "ver-1",
    source_scope: "ALL"
  });
  const badJson: any = await resBad.json();
  assert.equal(badJson.data.reconciliation_status, "DISCREPANCIES");
  assert.ok(badJson.data.findings.some((f: any) => f.code === "PMS-REC-UOAMS-001" && f.severity === "ERROR"));
  assert.ok(badJson.data.findings.some((f: any) => f.code === "PMS-REC-FC-004" && f.severity === "WARNING"));
});

test("End-to-end Validate -> Approve -> Schedule / Publish -> Supersede -> Withdraw -> Restore lifecycle + Public API Hybrid Sync", async () => {
  invalidatePublicPricingCache();
  const { client, tables } = createPhase3Supabase();

  // 0. Public API before any publish -> 404 PMS_NO_ACTIVE_PUBLICATION
  const pubBeforeRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  assert.equal(pubBeforeRes.status, 404);
  const pubBeforeJson: any = await pubBeforeRes.json();
  assert.equal(pubBeforeJson.error.code, "PMS_NO_ACTIVE_PUBLICATION");

  // 1. Validate ver-1 -> PASSED -> status becomes VALIDATED
  const valRes = await postAdmin(client, "validate-pricing-version", { pricing_version_id: "ver-1" });
  assert.equal(valRes.status, 200);
  const valJson: any = await valRes.json();
  assert.equal(valJson.data.validation_status, "PASSED");
  assert.equal(valJson.data.can_publish, true);
  assert.equal(tables.pms_pricing_versions[0].status, "VALIDATED");

  // 2. Single super_admin approves ver-1 cleanly (maker_checker = false in V1)
  const appRes = await postAdmin(client, "approve-pricing-version", {
    pricing_version_id: "ver-1",
    approval_comment: "Approved launch pricing"
  });
  assert.equal(appRes.status, 200);
  const appJson: any = await appRes.json();
  assert.equal(appJson.data.version.status, "APPROVED");
  assert.ok(appJson.data.content_hash);

  // 3. Cannot edit APPROVED version anymore
  const illegalEdit = await postAdmin(client, "update-version-metadata", {
    pricing_version_id: "ver-1",
    version_name: "Tampered"
  });
  assert.equal(illegalEdit.status, 409);

  // 4. Future schedule test does NOT expose version publicly yet, then publish immediately activates it
  const futureIso = new Date(Date.now() + 86_400_000).toISOString();
  const schedRes = await postAdmin(client, "publish-pricing-version", {
    pricing_version_id: "ver-1",
    effective_from: futureIso,
    schedule_only: true
  });
  assert.equal(schedRes.status, 200);
  assert.equal(tables.pms_pricing_versions[0].status, "SCHEDULED");

  const pubDuringSched = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  assert.equal(pubDuringSched.status, 404);

  // Publish immediately
  const pubNowRes = await postAdmin(client, "publish-pricing-version", {
    pricing_version_id: "ver-1",
    effective_from: new Date().toISOString()
  });
  assert.equal(pubNowRes.status, 200);
  const pubNowJson: any = await pubNowRes.json();
  assert.equal(pubNowJson.data.version.status, "PUBLISHED");
  assert.equal(pubNowJson.data.publication.publication_status, "ACTIVE");

  // 5. Public pricing API returns full sanitized payload (Zero Auth header!)
  const publicRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  assert.equal(publicRes.status, 200);
  const publicJson: any = await publicRes.json();
  assert.equal(publicJson.success, true);
  assert.equal(publicJson.data.metadata.version_code, "PMS-1.0");
  assert.equal(publicJson.data.pricing_plans.map((p: any) => p.display_name).join(","), "Free,Professional,Elite,Enterprise");

  const paidAnnual = publicJson.data.commercial_offers.find((o: any) => o.offer_code === "PAID_ANNUAL_AUTO");
  assert.equal(paidAnnual.price_amount, 555);
  assert.equal(paidAnnual.annual_savings, 44.88);
  assert.equal(paidAnnual.effective_monthly_equivalent, 46.25);

  const paidMo = publicJson.data.commercial_offers.find((o: any) => o.offer_code === "PAID_MONTHLY");
  assert.equal("commercial_notes" in paidMo, false);
  assert.equal(publicJson.data.enterprise_pricing.online_checkout, false);
  assert.equal(publicJson.data.enterprise_pricing.indicative_price_per_seat, 399);
  assert.equal(publicJson.data.enterprise_pricing.indicative_total.per_period_total, 3990);

  // Security exclusion checks: PA-001/PA-002 and ENT-008 excluded
  const allPublicFeatureIds = publicJson.data.feature_comparison.categories.flatMap((c: any) =>
    c.features.map((f: any) => f.feature_id)
  );
  assert.equal(allPublicFeatureIds.includes("PA-001"), false);
  assert.equal(allPublicFeatureIds.includes("PA-002"), false);
  assert.equal(
    publicJson.data.usage_comparison.entitlements.some((e: any) => e.entitlement_id === "ENT-008"),
    false
  );

  // 6. HYBRID REAL-TIME EFME SYNC CHECK:
  // Flip REV-000 enabled for paid_user & bump paid_user AI credits to 750 in live EFME tables
  const revPaidCell = tables.role_feature_matrix.find(
    (r) => r.role === "paid_user" && r.feature_id === "REV-000"
  );
  revPaidCell.is_enabled = true;
  const aiPaidCell = tables.role_entitlement_matrix.find(
    (r) => r.role === "paid_user" && r.entitlement_id === "ENT-001"
  );
  aiPaidCell.numeric_value = 750;

  const syncedPublicRes = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  const syncedJson: any = await syncedPublicRes.json();
  const revFeat = syncedJson.data.feature_comparison.categories
    .flatMap((c: any) => c.features)
    .find((f: any) => f.feature_id === "REV-000");
  assert.equal(revFeat.eligibility.PAID, true);
  const aiEnt = syncedJson.data.usage_comparison.entitlements.find((e: any) => e.entitlement_id === "ENT-001");
  assert.equal(aiEnt.values.PAID.value_numeric, 750);

  // 7. Clone PMS-1.0 -> PMS-2.0, test Maker-Checker enforcement, publish PMS-2.0 -> supersedes PMS-1.0
  const cloneRes = await postAdmin(client, "create-pricing-version", {
    version_code: "PMS-2.0",
    version_name: "Holiday Revision",
    clone_from_version_id: "ver-1"
  });
  assert.equal(cloneRes.status, 201);
  const v2Id = (await cloneRes.json()).data.version.id;

  await postAdmin(client, "validate-pricing-version", { pricing_version_id: v2Id });

  // Enable maker-checker -> super-1 blocked from approving own version, super-2 succeeds!
  await postAdmin(client, "update-governance-settings", { require_maker_checker: true });
  const selfApproveBlocked = await postAdmin(client, "approve-pricing-version", { pricing_version_id: v2Id }, "hdr.super1.sig");
  assert.equal(selfApproveBlocked.status, 403);

  const checkerApproved = await postAdmin(client, "approve-pricing-version", { pricing_version_id: v2Id }, "hdr.super2.sig");
  assert.equal(checkerApproved.status, 200);

  const pubV2Res = await postAdmin(client, "publish-pricing-version", { pricing_version_id: v2Id }, "hdr.super2.sig");
  assert.equal(pubV2Res.status, 200);
  const pubV2Json: any = await pubV2Res.json();
  assert.equal(pubV2Json.data.superseded_version_id, "ver-1");
  assert.equal(tables.pms_pricing_versions.find((v) => v.id === "ver-1").status, "SUPERSEDED");

  // 8. Withdraw PMS-2.0 -> public endpoint immediately stops serving pricing & does NOT fall back to PMS-1.0
  const badWithdraw = await postAdmin(client, "withdraw-pricing-publication", {
    withdrawal_reason: "no"
  });
  assert.equal(badWithdraw.status, 400);

  const withdrawRes = await postAdmin(client, "withdraw-pricing-publication", {
    withdrawal_reason: "Critical price correction pending executive review."
  });
  assert.equal(withdrawRes.status, 200);

  const afterWithdrawPub = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing", { method: "GET" }),
    client
  );
  assert.equal(afterWithdrawPub.status, 404);

  // 9. Restore withdrawn PMS-2.0 as a fresh DRAFT & archive PMS-1.0
  const restoreRes = await postAdmin(client, "restore-version-as-draft", {
    pricing_version_id: v2Id,
    new_version_code: "PMS-2.1",
    new_version_name: "Restored Draft v2.1"
  });
  assert.equal(restoreRes.status, 201);
  assert.equal((await restoreRes.json()).data.version.status, "DRAFT");

  const archRes = await postAdmin(client, "archive-pricing-version", { pricing_version_id: "ver-1" });
  assert.equal(archRes.status, 200);
  assert.equal(tables.pms_pricing_versions.find((v) => v.id === "ver-1").status, "ARCHIVED");
});

test("Validation blocks broken commercial invariants and invalid public query inputs", async () => {
  invalidatePublicPricingCache();
  const { client, tables } = createPhase3Supabase();

  // Break Free validity & drop a Paid offer
  tables.pms_plan_version_configs[0].validity_days = 14;
  tables.pms_pricing_offers = tables.pms_pricing_offers.filter((o) => o.offer_code !== "PAID_ANNUAL_MANUAL");

  const valFail = await postAdmin(client, "validate-pricing-version", { pricing_version_id: "ver-1" });
  assert.equal(valFail.status, 200);
  const valFailJson: any = await valFail.json();
  assert.equal(valFailJson.data.validation_status, "FAILED");
  assert.equal(valFailJson.data.can_publish, false);
  assert.ok(valFailJson.data.summary.errors >= 2);
  assert.equal(tables.pms_pricing_versions[0].status, "DRAFT");

  // Public query invalid currency rejected with 400
  const badCur = await handlePublicPricingRequest(
    new Request("https://fn.local/get-public-pricing?currency=123", { method: "GET" }),
    client
  );
  assert.equal(badCur.status, 400);
});

test("Dynamic EFME updates (ENT-010 validity 7->21d, quotas, and feature matrix toggles) reconcile & validate cleanly", async () => {
  invalidatePublicPricingCache();
  const { client, tables } = createPhase3Supabase();

  // 1. Admin updates ENT-010 free_user valid_period from 7 -> 21 days in Entitlement Management
  const ent10Row = tables.role_entitlement_matrix.find(
    (r) => r.role === "free_user" && r.entitlement_id === "ENT-010"
  );
  assert.ok(ent10Row);
  ent10Row.period_mode = "fixed_days";
  ent10Row.period_days = 21;
  ent10Row.period_label = "21 Days";

  // 2. Admin also updates a quantitative entitlement (ENT-001) and toggles a feature in Dynamic Feature Matrix
  const ent01Row = tables.role_entitlement_matrix.find(
    (r) => r.role === "paid_user" && r.entitlement_id === "ENT-001"
  );
  if (ent01Row) ent01Row.numeric_value = 750;
  const featToggleRow = tables.role_feature_matrix.find(
    (r) => r.role === "paid_user" && r.feature_id === "PIPE-001"
  );
  if (featToggleRow) featToggleRow.is_enabled = !featToggleRow.is_enabled;

  // 3. Reconcile All Sources auto-syncs editable draft validity_days to 21 and returns RECONCILED with zero errors
  const recRes = await postAdmin(client, "reconcile-pms-source-data", {
    pricing_version_id: "ver-1",
    source_scope: "ALL"
  });
  assert.equal(recRes.status, 200);
  const recJson: any = await recRes.json();
  assert.equal(recJson.data.reconciliation_status, "RECONCILED");
  assert.equal(recJson.data.error_count, 0);
  assert.equal(recJson.data.findings.some((f: any) => f.code === "PMS-REC-EFME-005"), false);
  const freeCfg = tables.pms_plan_version_configs.find((p) => p.plan_id === "plan-free");
  assert.equal(freeCfg.validity_days, 21);

  // 4. Validate Draft passes with synced 21-day Free validity
  const valRes = await postAdmin(client, "validate-pricing-version", {
    pricing_version_id: "ver-1"
  });
  assert.equal(valRes.status, 200);
  const valJson: any = await valRes.json();
  assert.equal(valJson.data.validation_status, "PASSED");
  assert.equal(valJson.data.summary.errors, 0);

  // 5. Invalid ENT-010 (0 days) still triggers ERROR PMS-REC-EFME-005
  ent10Row.period_days = 0;
  const badRecRes = await postAdmin(client, "reconcile-pms-source-data", {
    pricing_version_id: "ver-1",
    source_scope: "EFME"
  });
  const badRecJson: any = await badRecRes.json();
  assert.equal(badRecJson.data.reconciliation_status, "DISCREPANCIES");
  assert.ok(badRecJson.data.findings.some((f: any) => f.code === "PMS-REC-EFME-005" && f.severity === "ERROR"));

  // 6. Verify dynamic DB migration replaces hardcoded 7-day check
  const migSql = fs.readFileSync(
    path.resolve(process.cwd(), "supabase/migrations/20270110_pms_dynamic_efme_validity_sync.sql"),
    "utf8"
  );
  assert.ok(migSql.includes("role_entitlement_matrix"));
  assert.ok(migSql.includes("ENT-010"));
  assert.ok(migSql.includes("v_efme_free_days"));
});

