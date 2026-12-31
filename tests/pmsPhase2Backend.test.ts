import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  calculateAnnualPricingBreakdown,
  calculateEnterpriseIndicativeTotal,
  validateAnnualOfferConsistency,
  validateMonthlyPromoConsistency,
  validateOfferCommercialRules,
  isSafeCtaRoute,
  sanitizeContentBody,
  sanitizeAuditPayload,
  checkOptimisticConcurrency,
  requireAuthenticatedPmsAdmin,
  readLiveEfmeAndCatalog,
  inspectUoamsCapabilities,
  handlePmsAdminRequest,
  SUPER_ADMIN_PMS_PERMISSIONS,
  type SupabaseAdminLike
} from "../supabase/functions/_shared/pms/index.ts";

// ---------------------------------------------------------------------------
// Minimal faithful in-memory Supabase stub exercising real _shared/pms code
// ---------------------------------------------------------------------------
function createInMemorySupabase(seed: Record<string, any[]> = {}) {
  const tables: Record<string, any[]> = {
    profiles: [],
    revos_profiles: [],
    role_permissions: SUPER_ADMIN_PMS_PERMISSIONS.map((permission_key) => ({
      id: randomUUID(),
      role: "super_admin",
      permission_key
    })),
    user_entitlements: [],
    feature_catalog: [],
    role_feature_matrix: [],
    entitlement_catalog: [],
    role_entitlement_matrix: [],
    organization_units: [{ id: randomUUID() }],
    membership_reporting_relationships: [],
    organization_roles: [{ id: randomUUID() }],
    membership_license_allocations: [],
    organization_subscriptions: [],
    record_access_shares: [],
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
    pms_pricing_versions: [],
    pms_plan_version_configs: [],
    pms_pricing_offers: [],
    pms_enterprise_pricing_configs: [],
    pms_plan_benefit_profiles: [],
    pms_feature_categories: [],
    pms_plan_feature_presentations: [],
    pms_plan_entitlement_presentations: [],
    pms_enterprise_capability_presentations: [],
    pms_pricing_page_contents: [],
    pms_pricing_publications: [],
    pms_pricing_reconciliation_logs: [],
    pms_audit_events: [],
    revos_auth_audit_logs: []
  };

  for (const [k, v] of Object.entries(seed)) {
    tables[k] = v.map((row) => ({ ...row }));
  }

  const tokenUsers: Record<string, { id: string; email: string }> = {
    "header.superadmin.sig": { id: "user-super-1", email: "super@revos.test" },
    "header.revosadmin.sig": { id: "user-admin-1", email: "admin@revos.test" },
    "header.paiduser.sig": { id: "user-paid-1", email: "paid@revos.test" },
    "header.suspended.sig": { id: "user-susp-1", email: "susp@revos.test" }
  };

  const makeQuery = (table: string) => {
    const filters: Array<(row: any) => boolean> = [];
    let orderBy: { col: string; asc: boolean } | null = null;
    let limitN: number | null = null;
    let rangeSlice: [number, number] | null = null;
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: any = null;
    let wantHead = false;
    let wantCount = false;

    const applyFilters = (rows: any[]) =>
      rows.filter((r) => filters.every((fn) => fn(r)));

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
            const next = {
              ...store[i],
              ...payload,
              updated_at: nowIso
            };
            if (table === "pms_pricing_versions") {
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
        for (const row of store) {
          if (filters.every((fn) => fn(row))) {
            deleted.push(row);
          } else {
            remaining.push(row);
          }
        }
        tables[table] = remaining;
        // Simulate ON DELETE CASCADE when deleting pms_pricing_versions
        if (table === "pms_pricing_versions" && deleted.length > 0) {
          const delIds = new Set(deleted.map((d) => d.id));
          for (const childTbl of [
            "pms_plan_version_configs",
            "pms_pricing_offers",
            "pms_enterprise_pricing_configs",
            "pms_plan_benefit_profiles",
            "pms_feature_categories",
            "pms_plan_feature_presentations",
            "pms_plan_entitlement_presentations",
            "pms_enterprise_capability_presentations",
            "pms_pricing_page_contents"
          ]) {
            tables[childTbl] = (tables[childTbl] || []).filter(
              (r) => !delIds.has(r.pricing_version_id)
            );
          }
        }
        return { data: deleted, error: null, count: deleted.length };
      }

      let rows = applyFilters(store).map((r) => ({ ...r }));
      const total = rows.length;
      if (orderBy) {
        const { col, asc } = orderBy;
        rows.sort((a, b) => {
          const av = a[col];
          const bv = b[col];
          if (av === bv) return 0;
          if (av === null || av === undefined) return 1;
          if (bv === null || bv === undefined) return -1;
          return av < bv ? (asc ? -1 : 1) : asc ? 1 : -1;
        });
      }
      if (rangeSlice) {
        rows = rows.slice(rangeSlice[0], rangeSlice[1] + 1);
      } else if (limitN !== null) {
        rows = rows.slice(0, limitN);
      }
      return {
        data: wantHead ? null : rows,
        error: null,
        count: wantCount ? total : rows.length
      };
    };

    const builder: any = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.count) wantCount = true;
        if (opts?.head) wantHead = true;
        return builder;
      },
      insert(rows: any) {
        op = "insert";
        payload = rows;
        return builder;
      },
      update(patch: any) {
        op = "update";
        payload = patch;
        return builder;
      },
      delete() {
        op = "delete";
        return builder;
      },
      eq(col: string, val: any) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: any) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: any[]) {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return builder;
      },
      gte(col: string, val: any) {
        filters.push((r) => String(r[col] ?? "") >= String(val));
        return builder;
      },
      lte(col: string, val: any) {
        filters.push((r) => String(r[col] ?? "") <= String(val));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderBy = { col, asc: opts?.ascending !== false };
        return builder;
      },
      range(from: number, to: number) {
        rangeSlice = [from, to];
        return builder;
      },
      limit(n: number) {
        limitN = n;
        return builder;
      },
      async maybeSingle() {
        const res = await execute();
        const row = Array.isArray(res.data) ? res.data[0] ?? null : res.data;
        return { data: row, error: res.error, count: res.count };
      },
      then(resolve: any, reject: any) {
        return execute().then(resolve, reject);
      }
    };
    return builder;
  };

  const client: SupabaseAdminLike = {
    auth: {
      async getUser(token: string) {
        const user = tokenUsers[token];
        if (!user) return { data: { user: null }, error: { message: "Invalid token" } };
        return { data: { user }, error: null };
      }
    },
    from: (table: string) => makeQuery(table),
    async rpc(fn: string, args: Record<string, unknown> = {}) {
      if (fn === "verify_revos_authorization") {
        const uid = String(args.p_user_id || "");
        const feature = String(args.p_feature_key || "");
        const prof = tables.revos_profiles.find((p) => p.id === uid);
        if (!prof) return { data: { authorized: false }, error: null };
        if (feature === "PA-002") {
          const ok = prof.role === "super_admin" && prof.is_active !== false && prof.account_status === "active";
          return { data: { authorized: ok }, error: null };
        }
        return { data: { authorized: true }, error: null };
      }
      return { data: null, error: { message: `Unknown RPC ${fn}` } };
    }
  };

  return { client, tables };
}

function buildBaselineFixture() {
  const verId = "ver-pms-1";
  const catCoreId = "cat-core-1";
  const catUsageId = "cat-usage-1";
  const entOfferId = "offer-ent-1";

  return {
    profiles: [
      { id: "user-super-1", role: "super_admin" },
      { id: "user-admin-1", role: "revos_admin" },
      { id: "user-paid-1", role: "paid_user" },
      { id: "user-susp-1", role: "super_admin" }
    ],
    revos_profiles: [
      { id: "user-super-1", role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: null },
      { id: "user-admin-1", role: "revos_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: null },
      { id: "user-paid-1", role: "paid_user", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: null },
      { id: "user-susp-1", role: "super_admin", is_active: false, account_status: "suspended", expiration_date: null, terminated_at: null, org_id: null }
    ],
    feature_catalog: [
      { id: "GTMOS-000", feature_key: "gtmos", feature_name: "GTMOS Engine", category: "Functional Engine", description: "GTM OS", display_order: 1 },
      { id: "REV-000", feature_key: "revenue_intelligence", feature_name: "Revenue Intelligence Engine", category: "Advanced Engine", description: "RI", display_order: 4 },
      { id: "PIPE-006", feature_key: "pipe.business_case_intelligence", feature_name: "Business Case Intelligence", category: "Advanced Feature", description: "BCI", display_order: 28 },
      { id: "PA-001", feature_key: "platform.admin_panel", feature_name: "Admin Panel", category: "Platform Admin", description: "Admin", display_order: 30 },
      { id: "PA-002", feature_key: "platform.revos_console", feature_name: "RevOS Console", category: "Platform Admin", description: "Console", display_order: 31 }
    ],
    role_feature_matrix: [
      { role: "free_user", feature_id: "GTMOS-000", is_enabled: true },
      { role: "paid_user", feature_id: "GTMOS-000", is_enabled: true },
      { role: "super_paid_user", feature_id: "GTMOS-000", is_enabled: true },
      { role: "enterprise_user", feature_id: "GTMOS-000", is_enabled: true },
      { role: "free_user", feature_id: "REV-000", is_enabled: false },
      { role: "paid_user", feature_id: "REV-000", is_enabled: false },
      { role: "super_paid_user", feature_id: "REV-000", is_enabled: true },
      { role: "enterprise_user", feature_id: "REV-000", is_enabled: true },
      { role: "paid_user", feature_id: "PIPE-006", is_enabled: true },
      { role: "free_user", feature_id: "PA-002", is_enabled: false }
    ],
    entitlement_catalog: [
      { id: "ENT-001", entitlement_key: "monthly_ai_credits", entitlement_name: "Monthly AI Credits", category: "AI Quota", unit_label: "credits", value_type: "numeric", seat_scalable: true, display_order: 1 },
      { id: "ENT-008", entitlement_key: "rpm_limit", entitlement_name: "Gemini RPM", category: "Rate Limit", unit_label: "req/min", value_type: "numeric", seat_scalable: false, display_order: 8 },
      { id: "ENT-010", entitlement_key: "valid_period", entitlement_name: "Valid Period", category: "Validity", unit_label: "days", value_type: "validity_period", seat_scalable: false, display_order: 10 }
    ],
    role_entitlement_matrix: [
      { role: "free_user", entitlement_id: "ENT-001", numeric_value: 100, period_mode: null, period_days: null, period_label: null },
      { role: "paid_user", entitlement_id: "ENT-001", numeric_value: 500, period_mode: null, period_days: null, period_label: null },
      { role: "super_paid_user", entitlement_id: "ENT-001", numeric_value: 1000, period_mode: null, period_days: null, period_label: null },
      { role: "enterprise_user", entitlement_id: "ENT-001", numeric_value: 1500, period_mode: null, period_days: null, period_label: null },
      { role: "free_user", entitlement_id: "ENT-008", numeric_value: 1, period_mode: null, period_days: null, period_label: null },
      { role: "free_user", entitlement_id: "ENT-010", numeric_value: null, period_mode: "fixed_days", period_days: 7, period_label: "One Week" },
      { role: "enterprise_user", entitlement_id: "ENT-010", numeric_value: null, period_mode: "purchased_period", period_days: null, period_label: "Purchased Period" }
    ],
    pms_pricing_versions: [
      {
        id: verId,
        version_code: "PMS-1.0",
        version_name: "RevOS Commercial Launch Baseline v1.0",
        status: "DRAFT",
        validation_status: "NOT_RUN",
        reconciliation_status: "PENDING",
        currency_code: "USD",
        revision_number: 1,
        created_at: "2026-12-25T10:00:00Z",
        updated_at: "2026-12-25T10:00:00Z"
      }
    ],
    pms_plan_version_configs: [
      { id: "pvc-free", pricing_version_id: verId, plan_id: "plan-free", display_name: "Free", display_order: 1, validity_days: 7, cta_label: "Start Free", cta_route: "/auth?mode=signup", is_visible: true },
      { id: "pvc-paid", pricing_version_id: verId, plan_id: "plan-paid", display_name: "Professional", display_order: 2, validity_days: null, cta_label: "Choose Professional", cta_route: "", is_visible: true },
      { id: "pvc-super", pricing_version_id: verId, plan_id: "plan-super", display_name: "Elite", display_order: 3, validity_days: null, cta_label: "Choose Elite", cta_route: "", is_visible: true },
      { id: "pvc-ent", pricing_version_id: verId, plan_id: "plan-ent", display_name: "Enterprise", display_order: 4, validity_days: null, cta_label: "Contact Sales", cta_route: "/about/contact", is_visible: true }
    ],
    pms_pricing_offers: [
      {
        id: "offer-free", pricing_version_id: verId, plan_id: "plan-free", offer_code: "FREE_ACCESS",
        offer_name: "Free Access (7 Days)", billing_model: "FREE", billing_interval: "NONE", term_months: null,
        renewal_mode: "NOT_APPLICABLE", price_amount: 0, currency_code: "USD", price_unit: "NONE",
        price_reference_period: "NONE", discount_percentage: 0, renewal_price_policy: "NOT_APPLICABLE",
        is_online_checkout_allowed: false, is_available: true, display_order: 1
      },
      {
        id: "offer-paid-mo", pricing_version_id: verId, plan_id: "plan-paid", offer_code: "PAID_MONTHLY",
        offer_name: "Professional Monthly", billing_model: "SUBSCRIPTION", billing_interval: "MONTHLY", term_months: 1,
        renewal_mode: "AUTO", price_amount: 49.99, currency_code: "USD", price_unit: "ACCOUNT",
        price_reference_period: "MONTH", reference_monthly_price: 49.99, discount_percentage: 0,
        renewal_price_amount: 49.99, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL",
        is_online_checkout_allowed: true, is_available: true, display_order: 2
      },
      {
        id: "offer-paid-aa", pricing_version_id: verId, plan_id: "plan-paid", offer_code: "PAID_ANNUAL_AUTO",
        offer_name: "Professional 12-Month Prepaid (Auto-Renew)", billing_model: "PREPAID_TERM", billing_interval: "ANNUAL", term_months: 12,
        renewal_mode: "AUTO", price_amount: 555, currency_code: "USD", price_unit: "ACCOUNT",
        price_reference_period: "TERM", reference_monthly_price: 49.99, discount_percentage: 7.5,
        renewal_price_amount: 555, renewal_currency_code: "USD", renewal_price_policy: "SAME_AS_INITIAL",
        is_online_checkout_allowed: true, is_available: true, display_order: 3
      },
      {
        id: entOfferId, pricing_version_id: verId, plan_id: "plan-ent", offer_code: "ENTERPRISE_PER_SEAT",
        offer_name: "Enterprise Per-Seat Indicative", billing_model: "OFFLINE_CONTRACT", billing_interval: "MONTHLY", term_months: 24,
        renewal_mode: "NOT_APPLICABLE", price_amount: 399, currency_code: "USD", price_unit: "SEAT",
        price_reference_period: "MONTH", reference_monthly_price: 399, discount_percentage: 0,
        renewal_price_policy: "NOT_APPLICABLE", is_online_checkout_allowed: false, is_available: true, display_order: 8
      }
    ],
    pms_enterprise_pricing_configs: [
      {
        id: "ent-cfg-1", pricing_version_id: verId, price_offer_id: entOfferId,
        indicative_price_per_seat: 399, currency_code: "USD", reference_period: "MONTH",
        minimum_term_months: 24, prepaid_required: true, minimum_seats: 5, default_seats: 10,
        maximum_display_seats: 250, show_calculator: true, contact_sales_label: "Contact Sales", contact_sales_route: "/about/contact"
      }
    ],
    pms_feature_categories: [
      { id: catCoreId, pricing_version_id: verId, category_code: "CORE_ENGINES", category_name: "Core Revenue Engines", display_order: 1, is_visible: true },
      { id: catUsageId, pricing_version_id: verId, category_code: "USAGE_ALLOWANCES", category_name: "Usage & Allowances", display_order: 7, is_visible: true }
    ],
    pms_plan_feature_presentations: [
      { id: "fp-gtmos", pricing_version_id: verId, feature_id: "GTMOS-000", category_id: catCoreId, display_name: "GTMOS Engine", display_order: 1, is_customer_facing: true, is_visible: true, source_verified: true },
      { id: "fp-pa2", pricing_version_id: verId, feature_id: "PA-002", category_id: catCoreId, display_name: "RevOS Console", display_order: 31, is_customer_facing: false, is_visible: false, source_verified: true }
    ],
    pms_plan_entitlement_presentations: [
      { id: "ep-1", pricing_version_id: verId, entitlement_id: "ENT-001", category_id: catUsageId, display_name: "Monthly AI Credits", display_order: 1, is_internal_only: false, is_visible: true, source_verified: true },
      { id: "ep-8", pricing_version_id: verId, entitlement_id: "ENT-008", category_id: catUsageId, display_name: "Gemini RPM", display_order: 8, is_internal_only: true, is_visible: false, source_verified: true }
    ],
    pms_enterprise_capability_presentations: [
      { id: "cap-1", pricing_version_id: verId, plan_id: "plan-ent", capability_code: "UOAMS_ORG_UNITS", capability_name: "Organizational Unit Hierarchy", uoams_reference: "public.organization_units", implementation_status: "VERIFIED", source_verified: true, display_order: 1, is_visible: true }
    ],
    pms_pricing_page_contents: [
      { id: "cnt-1", pricing_version_id: verId, content_key: "PRICING_PAGE_HEADLINE", content_type: "TEXT", content_title: "Headline", content_body: { text: "Transparent Pricing" }, display_location: "HERO", display_order: 1, is_visible: true }
    ]
  };
}

test("Monetary engine validates confirmed USD launch prices and blocks invalid commercial pricing", () => {
  const paidBreakdown = calculateAnnualPricingBreakdown({
    monthlyPrice: 49.99,
    annualPrice: 555,
    configuredDiscountPercentage: 7.5,
    currencyCode: "USD"
  });
  assert.equal(paidBreakdown.annual_reference_total, 599.88);
  assert.equal(paidBreakdown.annual_savings, 44.88);
  assert.equal(paidBreakdown.effective_monthly_equivalent, 46.25);
  assert.ok(paidBreakdown.rounding_delta <= 1.5);

  const paidCheck = validateAnnualOfferConsistency({
    monthlyPrice: 49.99,
    annualPrice: 555,
    discountPercentage: 7.5,
    currencyCode: "USD"
  });
  assert.equal(paidCheck.valid, true);

  const eliteCheck = validateAnnualOfferConsistency({
    monthlyPrice: 69.99,
    annualPrice: 777,
    discountPercentage: 7.5,
    currencyCode: "USD"
  });
  assert.equal(eliteCheck.valid, true);
  assert.equal(eliteCheck.breakdown?.annual_savings, 62.88);

  const overMonthlyCheck = validateAnnualOfferConsistency({
    monthlyPrice: 49.99,
    annualPrice: 650,
    discountPercentage: 7.5,
    currencyCode: "USD"
  });
  assert.equal(overMonthlyCheck.valid, false);

  const entCalc = calculateEnterpriseIndicativeTotal({
    pricePerSeat: 399,
    seats: 10,
    referencePeriod: "MONTH",
    minimumTermMonths: 24,
    currencyCode: "USD"
  });
  assert.equal(entCalc.per_period_total, 3990);
  assert.equal(entCalc.minimum_commitment_total, 95760);

  const badFree = validateOfferCommercialRules({
    offer_code: "FREE_ACCESS",
    billing_model: "FREE",
    billing_interval: "NONE",
    term_months: null,
    renewal_mode: "NOT_APPLICABLE",
    price_amount: 10,
    currency_code: "USD",
    price_unit: "NONE",
    price_reference_period: "NONE",
    is_online_checkout_allowed: false
  });
  assert.equal(badFree.valid, false);

  const badEntOnline = validateOfferCommercialRules({
    offer_code: "ENTERPRISE_PER_SEAT",
    billing_model: "OFFLINE_CONTRACT",
    billing_interval: "MONTHLY",
    term_months: 24,
    renewal_mode: "NOT_APPLICABLE",
    price_amount: 399,
    currency_code: "USD",
    price_unit: "SEAT",
    price_reference_period: "MONTH",
    is_online_checkout_allowed: true
  });
  assert.equal(badEntOnline.valid, false);
});

test("Validators and audit sanitizer block XSS/dangerous routes and redact secrets", () => {
  assert.equal(isSafeCtaRoute(""), true);
  assert.equal(isSafeCtaRoute("/auth?mode=signup"), true);
  assert.equal(isSafeCtaRoute("/about/contact"), true);
  assert.equal(isSafeCtaRoute("javascript:alert(1)"), false);
  assert.equal(isSafeCtaRoute("data:text/html,<script>"), false);
  assert.equal(isSafeCtaRoute("//evil.example"), false);

  const sanitizedFaq = sanitizeContentBody("FAQ_LIST", [
    { question: 'Hello <script>alert(1)</script> World', answer: '<div onclick="steal()">Safe text</div>' }
  ]);
  assert.equal(sanitizedFaq.ok, true);
  if (sanitizedFaq.ok) {
    const items = sanitizedFaq.value as Array<{ question: string; answer: string }>;
    assert.ok(!items[0].question.includes("<script>"));
    assert.ok(!items[0].answer.includes("onclick="));
  }

  const scrubbed = sanitizeAuditPayload({
    price: 555,
    authorization: "Bearer secret",
    nested: { service_role_key: "top-secret", ok: true }
  }) as any;
  assert.equal(scrubbed.authorization, "[REDACTED]");
  assert.equal(scrubbed.nested.service_role_key, "[REDACTED]");
  assert.equal(scrubbed.nested.ok, true);

  const stale = checkOptimisticConcurrency({
    expectedRevisionNumber: 1,
    actualRevisionNumber: 2,
    actualUpdatedAt: "2026-12-25T10:00:00Z"
  });
  assert.equal(stale.ok, false);
});

test("PMS auth blocks anonymous, non-PA-002, suspended, and permission-revoked callers with DENIED audit", async () => {
  const { client, tables } = createInMemorySupabase(buildBaselineFixture());

  // 1. Missing bearer -> 401
  const noAuthReq = new Request("https://fn.local/pms-admin", { method: "POST" });
  const r1 = await requireAuthenticatedPmsAdmin(noAuthReq, client, "anon-key", "pms.view");
  assert.equal(r1.ok, false);
  if (!r1.ok) assert.equal(r1.status, 401);

  // 2. Anon key -> 401
  const anonReq = new Request("https://fn.local/pms-admin", {
    method: "POST",
    headers: { Authorization: "Bearer anon-key" }
  });
  const r2 = await requireAuthenticatedPmsAdmin(anonReq, client, "anon-key", "pms.view");
  assert.equal(r2.ok, false);
  if (!r2.ok) assert.equal(r2.status, 401);

  // 3. revos_admin without PA-002 -> 403
  const revosAdminReq = new Request("https://fn.local/pms-admin", {
    method: "POST",
    headers: { Authorization: "Bearer header.revosadmin.sig" }
  });
  const r3 = await requireAuthenticatedPmsAdmin(revosAdminReq, client, "anon-key", "pms.view");
  assert.equal(r3.ok, false);
  if (!r3.ok) assert.equal(r3.status, 403);

  // 4. Suspended super_admin -> 403
  const suspReq = new Request("https://fn.local/pms-admin", {
    method: "POST",
    headers: { Authorization: "Bearer header.suspended.sig" }
  });
  const r4 = await requireAuthenticatedPmsAdmin(suspReq, client, "anon-key", "pms.view");
  assert.equal(r4.ok, false);
  if (!r4.ok) assert.equal(r4.status, 403);

  // 5. Granular override revoking pms.edit_draft still allows pms.view, blocks pms.edit_draft
  tables.user_entitlements.push({
    id: randomUUID(),
    user_id: "user-super-1",
    feature_key: "pms.edit_draft",
    is_enabled: false
  });
  const superReq = new Request("https://fn.local/pms-admin", {
    method: "POST",
    headers: { Authorization: "Bearer header.superadmin.sig" }
  });
  const r5View = await requireAuthenticatedPmsAdmin(superReq, client, "anon-key", "pms.view");
  assert.equal(r5View.ok, true);
  const r5Edit = await requireAuthenticatedPmsAdmin(superReq, client, "anon-key", "pms.edit_draft");
  assert.equal(r5Edit.ok, false);
  if (!r5Edit.ok) assert.equal(r5Edit.status, 403);

  assert.ok(tables.pms_audit_events.some((e) => e.result === "DENIED"));
});

test("EFME/Feature Catalog/UOAMS reader hides internal PA features & rate limits cleanly", async () => {
  const { client } = createInMemorySupabase(buildBaselineFixture());

  const efme = await readLiveEfmeAndCatalog(client, { hideInternalRateLimits: true });
  assert.equal(efme.customer_features.some((f) => f.id === "PA-001" || f.id === "PA-002"), false);
  assert.equal(efme.customer_features.some((f) => f.id === "PIPE-006"), true);
  assert.equal(efme.customer_entitlements.some((e) => e.id === "ENT-008" || e.id === "ENT-009"), false);

  const entCredits = efme.customer_entitlements.find((e) => e.id === "ENT-001");
  assert.equal(entCredits?.role_values.enterprise_user.display_value, "1,500 / seat");
  assert.equal(entCredits?.role_values.paid_user.display_value, "500");

  const uoams = await inspectUoamsCapabilities(client, "ver-pms-1");
  assert.equal(uoams.source_available, true);
  assert.equal(uoams.implemented_by_capability_code.UOAMS_ORG_UNITS, true);
  assert.equal(uoams.presentations.length, 1);
});

test("pms-admin router executes cloning with FK remapping, draft mutations, immutability, concurrency & deletion", async () => {
  const { client, tables } = createInMemorySupabase(buildBaselineFixture());
  const headers = {
    Authorization: "Bearer header.superadmin.sig",
    "Content-Type": "application/json"
  };

  // 1. Overview
  const ovRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "get-pms-admin-data" })
    }),
    client,
    "anon-key"
  );
  assert.equal(ovRes.status, 200);
  const ovJson: any = await ovRes.json();
  assert.equal(ovJson.success, true);
  assert.equal(ovJson.data.versions.length, 1);
  assert.equal(ovJson.data.selected_bundle.offers.length, 4);

  // 2. Clone PMS-1.0 -> PMS-2.0 and check remapped category_id & price_offer_id
  const cloneRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "create-pricing-version",
        payload: {
          version_code: "PMS-2.0",
          version_name: "Q1 Commercial Revision",
          currency_code: "USD",
          clone_from_version_id: "ver-pms-1"
        }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(cloneRes.status, 201);
  const cloneJson: any = await cloneRes.json();
  const v2Id = cloneJson.data.version.id;
  assert.notEqual(v2Id, "ver-pms-1");
  assert.equal(cloneJson.data.feature_presentations.length, 2);
  const v2CatIds = new Set(cloneJson.data.feature_categories.map((c: any) => c.id));
  assert.ok(v2CatIds.has(cloneJson.data.feature_presentations[0].category_id));
  assert.notEqual(cloneJson.data.feature_presentations[0].category_id, "cat-core-1");

  const v2EntOffer = cloneJson.data.offers.find((o: any) => o.offer_code === "ENTERPRISE_PER_SEAT");
  assert.equal(cloneJson.data.enterprise_config.price_offer_id, v2EntOffer.id);
  assert.notEqual(v2EntOffer.id, "offer-ent-1");

  // 3. Duplicate version_code rejected with 409
  const dupRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "create-pricing-version",
        payload: { version_code: "PMS-2.0", version_name: "Duplicate" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(dupRes.status, 409);

  // 4. Update ENTERPRISE_PRICING syncs ENTERPRISE_PER_SEAT offer
  const entEditRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "update-pricing-configuration",
        payload: {
          pricing_version_id: v2Id,
          entity_type: "ENTERPRISE_PRICING",
          operation: "UPDATE",
          entity_id: cloneJson.data.enterprise_config.id,
          data: { indicative_price_per_seat: 449, minimum_term_months: 24, default_seats: 15 }
        }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(entEditRes.status, 200);
  const syncedEntOffer = tables.pms_pricing_offers.find((o) => o.id === v2EntOffer.id);
  assert.equal(syncedEntOffer.price_amount, 449);

  // 5. Block exposing PA-002 in FEATURE_PRESENTATION
  const v2Pa2 = cloneJson.data.feature_presentations.find((f: any) => f.feature_id === "PA-002");
  const pa2ExposeRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "update-pricing-configuration",
        payload: {
          pricing_version_id: v2Id,
          entity_type: "FEATURE_PRESENTATION",
          operation: "UPDATE",
          entity_id: v2Pa2.id,
          data: { is_visible: true, is_customer_facing: true }
        }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(pa2ExposeRes.status, 400);

  // 6. Block stale concurrency update on version metadata
  const staleMetaRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "update-version-metadata",
        payload: {
          pricing_version_id: v2Id,
          version_name: "Should Fail Stale",
          expected_revision_number: 1
        }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(staleMetaRes.status, 409);

  // 7. Block mutating PUBLISHED version (PMS-1.0 after status switch)
  tables.pms_pricing_versions[0].status = "PUBLISHED";
  const pubEditRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "update-version-metadata",
        payload: { pricing_version_id: "ver-pms-1", version_name: "Illegal Edit" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(pubEditRes.status, 409);

  // 8. Cannot delete PUBLISHED version, CAN delete DRAFT v2
  const delPubRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "delete-draft-version",
        payload: { pricing_version_id: "ver-pms-1" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(delPubRes.status, 409);

  const delDraftRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "delete-draft-version",
        payload: { pricing_version_id: v2Id }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(delDraftRes.status, 200);
  assert.equal(tables.pms_pricing_versions.some((v) => v.id === v2Id), false);

  // 9. History & Audit endpoints succeed
  const auditRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "get-pricing-audit-logs", payload: { page: 1, page_size: 20 } })
    }),
    client,
    "anon-key"
  );
  assert.equal(auditRes.status, 200);
  const auditJson: any = await auditRes.json();
  assert.ok(auditJson.data.events.length >= 3);
  assert.ok(tables.revos_auth_audit_logs.length >= 3);
});

test("Blank draft scaffolding, initialize-draft-scaffold, and sync-missing-catalog-presentations (PIPE-007)", async () => {
  const fixture = buildBaselineFixture();
  fixture.feature_catalog.push({
    id: "PIPE-007",
    feature_key: "pipe.competitive_intelligence",
    feature_name: "Competitive Intelligence & Battlecard",
    category: "Advanced Feature",
    display_order: 29,
    description: "Competitive intelligence and battlecards."
  });
  const { client, tables } = createInMemorySupabase(fixture);
  const headers = {
    Authorization: "Bearer header.superadmin.sig",
    "Content-Type": "application/json"
  };

  // 1. Blank draft (no clone_from_version_id) automatically scaffolds plans, 8 offers, enterprise config & live catalog incl. PIPE-007
  const blankRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "create-pricing-version",
        payload: {
          version_code: "PMS-BLANK-1",
          version_name: "Blank Draft Auto Scaffold",
          currency_code: "USD"
        }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(blankRes.status, 201);
  const blankJson: any = await blankRes.json();
  assert.equal(blankJson.data.plan_configs.length, 4);
  assert.equal(blankJson.data.offers.length, 8);
  assert.ok(blankJson.data.enterprise_config);
  assert.ok(blankJson.data.offers.some((o: any) => o.offer_code === "PAID_MONTHLY"));
  assert.ok(blankJson.data.offers.some((o: any) => o.offer_code === "SUPER_PAID_MONTHLY"));
  assert.ok(blankJson.data.feature_presentations.some((f: any) => f.feature_id === "PIPE-007"));
  const pa1Row = blankJson.data.feature_presentations.find((f: any) => f.feature_id === "PA-001");
  assert.equal(pa1Row?.is_visible, false);
  assert.equal(pa1Row?.is_customer_facing, false);

  // 2. initialize-draft-scaffold repairs a legacy empty draft
  tables.pms_pricing_versions.push({
    id: "ver-empty-legacy",
    version_code: "PMS-LEGACY-EMPTY",
    version_name: "Legacy Empty Draft",
    status: "DRAFT",
    validation_status: "FAILED",
    reconciliation_status: "PENDING",
    currency_code: "USD",
    created_by: "user-super-1",
    revision_number: 1
  });
  const initRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "initialize-draft-scaffold",
        payload: { pricing_version_id: "ver-empty-legacy" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(initRes.status, 200);
  const initJson: any = await initRes.json();
  assert.equal(initJson.data.bundle.offers.length, 8);
  assert.equal(initJson.data.scaffold_summary.added_offers, 8);

  // 3. sync-missing-catalog-presentations adds PIPE-007 to an editable cloned draft
  tables.pms_pricing_versions[0].status = "DRAFT";
  const syncRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "sync-missing-catalog-presentations",
        payload: { pricing_version_id: "ver-pms-1" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(syncRes.status, 200);
  const syncJson: any = await syncRes.json();
  assert.ok(syncJson.data.sync_summary.added_feature_ids.includes("PIPE-007"));
  assert.ok(syncJson.data.bundle.feature_presentations.some((f: any) => f.feature_id === "PIPE-007"));

  // 4. Reject scaffold & sync on PUBLISHED versions with 409
  tables.pms_pricing_versions[0].status = "PUBLISHED";
  const lockedSyncRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "sync-missing-catalog-presentations",
        payload: { pricing_version_id: "ver-pms-1" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(lockedSyncRes.status, 409);

  const lockedInitRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "initialize-draft-scaffold",
        payload: { pricing_version_id: "ver-pms-1" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(lockedInitRes.status, 409);
});

test("Monthly promotional discounts validate against reference_monthly_price and leave annual baseline untouched", async () => {
  // 1. Valid monthly promo passes validateMonthlyPromoConsistency & validateOfferCommercialRules
  const okPromo = validateMonthlyPromoConsistency({
    listMonthlyPrice: 49.99,
    promoMonthlyPrice: 39.99,
    discountPercentage: 20,
    currencyCode: "USD"
  });
  assert.equal(okPromo.valid, true);

  const okSub = validateOfferCommercialRules({
    offer_code: "PAID_MONTHLY",
    billing_model: "SUBSCRIPTION",
    billing_interval: "MONTHLY",
    term_months: 1,
    renewal_mode: "AUTO",
    price_amount: 39.99,
    reference_monthly_price: 49.99,
    discount_percentage: 20,
    currency_code: "USD",
    price_unit: "ACCOUNT",
    price_reference_period: "MONTH",
    is_online_checkout_allowed: true
  });
  assert.equal(okSub.valid, true);
  assert.equal(okSub.normalizedDiscount, 20);

  // 2. Rejects promo missing list price, promo >= list price, and mismatching %
  const noList = validateMonthlyPromoConsistency({
    listMonthlyPrice: 0,
    promoMonthlyPrice: 39.99,
    discountPercentage: 20,
    currencyCode: "USD"
  });
  assert.equal(noList.valid, false);

  const promoHigher = validateMonthlyPromoConsistency({
    listMonthlyPrice: 49.99,
    promoMonthlyPrice: 55,
    discountPercentage: 10,
    currencyCode: "USD"
  });
  assert.equal(promoHigher.valid, false);

  const mismatch = validateMonthlyPromoConsistency({
    listMonthlyPrice: 49.99,
    promoMonthlyPrice: 39.99,
    discountPercentage: 40,
    currencyCode: "USD"
  });
  assert.equal(mismatch.valid, false);

  // 3. Router update of PAID_MONTHLY keeps reference_monthly_price=49.99 while price_amount=39.99,
  //    and updating PAID_ANNUAL_AUTO still validates against baseline 49.99 (not promo 39.99)
  const { client, tables } = createInMemorySupabase(buildBaselineFixture());
  const headers = {
    Authorization: "Bearer header.superadmin.sig",
    "Content-Type": "application/json"
  };

  const moPromoRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "update-pricing-configuration",
        payload: {
          pricing_version_id: "ver-pms-1",
          entity_type: "PRICE_OFFER",
          operation: "UPDATE",
          entity_id: "offer-paid-mo",
          data: {
            price_amount: 39.99,
            reference_monthly_price: 49.99,
            discount_percentage: 20
          }
        }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(moPromoRes.status, 200);
  const updatedMo = tables.pms_pricing_offers.find((o) => o.id === "offer-paid-mo");
  assert.equal(updatedMo.price_amount, 39.99);
  assert.equal(updatedMo.reference_monthly_price, 49.99);
  assert.equal(updatedMo.discount_percentage, 20);

  // Annual update ($555 / 7.5%) succeeds because baseline list is still $49.99 (12 * 49.99 = 599.88)
  const annualRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "update-pricing-configuration",
        payload: {
          pricing_version_id: "ver-pms-1",
          entity_type: "PRICE_OFFER",
          operation: "UPDATE",
          entity_id: "offer-paid-aa",
          data: {
            price_amount: 555,
            discount_percentage: 7.5
          }
        }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(annualRes.status, 200);
  const updatedAnnual = tables.pms_pricing_offers.find((o) => o.id === "offer-paid-aa");
  assert.equal(updatedAnnual.reference_monthly_price, 49.99);

  // Non-discounted monthly edit syncs reference_monthly_price back to price_amount when not explicitly provided
  const moResetRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "update-pricing-configuration",
        payload: {
          pricing_version_id: "ver-pms-1",
          entity_type: "PRICE_OFFER",
          operation: "UPDATE",
          entity_id: "offer-paid-mo",
          data: {
            price_amount: 59.99,
            discount_percentage: 0
          }
        }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(moResetRes.status, 200);
  const resetMo = tables.pms_pricing_offers.find((o) => o.id === "offer-paid-mo");
  assert.equal(resetMo.price_amount, 59.99);
  assert.equal(resetMo.reference_monthly_price, 59.99);
  assert.equal(resetMo.discount_percentage, 0);
});

test("Hard deletion allows SUPERSEDED versions without active publications and logs DELETE_SUPERSEDED_VERSION", async () => {
  const { client, tables } = createInMemorySupabase(buildBaselineFixture());
  if (!tables.pms_pricing_publications) tables.pms_pricing_publications = [];
  tables.pms_pricing_versions.push({
    id: "ver-sup-active",
    version_code: "PMS-0.9-ACTIVE",
    version_name: "Superseded With Active Pub Guard",
    status: "SUPERSEDED",
    currency_code: "USD",
    revision_number: 1
  });
  tables.pms_pricing_publications.push({
    id: "pub-active-guard",
    pricing_version_id: "ver-sup-active",
    publication_status: "ACTIVE"
  });
  tables.pms_pricing_versions.push({
    id: "ver-sup-clean",
    version_code: "PMS-0.8",
    version_name: "Superseded Clean",
    status: "SUPERSEDED",
    currency_code: "USD",
    revision_number: 1
  });
  tables.pms_pricing_publications.push({
    id: "pub-sup-clean",
    pricing_version_id: "ver-sup-clean",
    publication_status: "SUPERSEDED"
  });

  const headers = {
    Authorization: "Bearer header.superadmin.sig",
    "Content-Type": "application/json"
  };

  // Blocked if referenced by ACTIVE publication
  const blockedRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "delete-draft-version",
        payload: { pricing_version_id: "ver-sup-active" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(blockedRes.status, 409);
  assert.equal(tables.pms_pricing_versions.some((v) => v.id === "ver-sup-active"), true);

  // Allowed when only non-active publication rows exist
  const okRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "delete-draft-version",
        payload: { pricing_version_id: "ver-sup-clean" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(okRes.status, 200);
  assert.equal(tables.pms_pricing_versions.some((v) => v.id === "ver-sup-clean"), false);
  assert.equal(tables.pms_pricing_publications.some((p) => p.pricing_version_id === "ver-sup-clean"), false);
  assert.equal(
    tables.pms_audit_events.some(
      (a) => a.action_type === "DELETE_SUPERSEDED_VERSION" && a.entity_id === "ver-sup-clean"
    ),
    true
  );

  // Verify ARCHIVED remains strictly non-deletable
  tables.pms_pricing_versions.push({
    id: "ver-arch",
    version_code: "PMS-0.7",
    version_name: "Archived",
    status: "ARCHIVED",
    currency_code: "USD",
    revision_number: 1
  });
  const archRes = await handlePmsAdminRequest(
    new Request("https://fn.local/pms-admin", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "delete-draft-version",
        payload: { pricing_version_id: "ver-arch" }
      })
    }),
    client,
    "anon-key"
  );
  assert.equal(archRes.status, 409);
  assert.equal(tables.pms_pricing_versions.some((v) => v.id === "ver-arch"), true);
});
