import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  buildOrgDirectoryRows,
  calculateOrgMonthlyAiCreditConsumption,
  computeUtilization,
  getPtMonthStr,
  handleEntitlementMonitoringRequest,
  maxRiskBand,
  requireAuthenticatedMonitoringAdmin,
  resolveAuthoritativeOrgPlan,
  resolveLogPricingMetrics,
  sortCreditDefinitionsAdminPriority,
  SUPER_ADMIN_MONITORING_PERMISSIONS,
  toPtDateStr,
  toPtMonthStr,
  type SupabaseAdminLike
} from "../supabase/functions/_shared/entitlement-monitoring/index.ts";

function buildTestSupabase(overrides: {
  profiles?: any[];
  revos_profiles?: any[];
  organizations?: any[];
  organization_subscriptions?: any[];
  organization_memberships?: any[];
  membership_license_allocations?: any[];
  ai_credit_definitions?: any[];
  ai_credit_period_summaries?: any[];
  gemini_usage_logs?: any[];
  user_entitlements?: any[];
  role_feature_matrix?: any[];
  disableRpc?: boolean;
} = {}) {
  const currentPtMonth = getPtMonthStr();
  const prevDate = new Date();
  prevDate.setUTCMonth(prevDate.getUTCMonth() - 1);
  const prevPtMonth = getPtMonthStr(prevDate);
  const nowIso = new Date().toISOString();

  const tables: Record<string, any[]> = {
    profiles: overrides.profiles ?? [
      { id: "u-super", email: "super@revos.test", full_name: "Super Admin", role: "super_admin" },
      { id: "u-revos-admin", email: "ops@revos.test", full_name: "RevOS Admin", role: "revos_admin" },
      { id: "u-partner", email: "partner@revos.test", full_name: "Strategic Partner", role: "strategic_partner" },
      { id: "u-enterprise", email: "ent@revos.test", full_name: "Enterprise User", role: "enterprise_user" },
      { id: "u-super-paid", email: "spaid@revos.test", full_name: "Super Paid", role: "super_paid_user" },
      { id: "u-paid", email: "paid@revos.test", full_name: "Paid User", role: "paid_user" },
      { id: "u-free", email: "free@revos.test", full_name: "Free User", role: "free_user" },
      { id: "u-expired", email: "exp@revos.test", full_name: "Expired Super", role: "super_admin" },
      { id: "u-term", email: "term@revos.test", full_name: "Terminated Super", role: "super_admin" },
      { id: "u-susp-org", email: "susporg@revos.test", full_name: "Suspended Org Super", role: "super_admin" }
    ],
    revos_profiles: overrides.revos_profiles ?? [
      { id: "u-super", role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: "org-1" },
      { id: "u-revos-admin", role: "revos_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: "org-1" },
      { id: "u-partner", role: "strategic_partner", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: "org-1" },
      { id: "u-enterprise", role: "enterprise_user", is_active: true, account_status: "active", expiration_date: "2029-01-01", terminated_at: null, org_id: "org-1" },
      { id: "u-super-paid", role: "super_paid_user", is_active: true, account_status: "active", expiration_date: "2029-01-01", terminated_at: null, org_id: "org-2" },
      { id: "u-paid", role: "paid_user", is_active: true, account_status: "active", expiration_date: "2029-01-01", terminated_at: null, org_id: "org-2" },
      { id: "u-free", role: "free_user", is_active: true, account_status: "active", expiration_date: "2029-01-01", terminated_at: null, org_id: null },
      { id: "u-expired", role: "super_admin", is_active: true, account_status: "active", expiration_date: "2020-01-01", terminated_at: null, org_id: "org-1" },
      { id: "u-term", role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: "2026-05-01T00:00:00Z", org_id: "org-1" },
      { id: "u-susp-org", role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: "org-suspended" }
    ],
    role_permissions: SUPER_ADMIN_MONITORING_PERMISSIONS.map((permission_key) => ({
      id: randomUUID(),
      role: "super_admin",
      permission_key
    })),
    user_entitlements: overrides.user_entitlements ?? [],
    role_feature_matrix: overrides.role_feature_matrix ?? [
      { role: "super_admin", feature_id: "PA-002", is_enabled: true }
    ],
    entitlement_catalog: [
      { id: "ENT-001", entitlement_key: "monthly_ai_credits", seat_scalable: true }
    ],
    role_entitlement_matrix: [
      { role: "enterprise_user", entitlement_id: "ENT-001", numeric_value: 1500 }
    ],
    organizations: overrides.organizations ?? [
      { id: "org-1", name: "Alpha Org", org_type: "Enterprise", status: "active", owner_user_id: "u-enterprise", created_at: "2026-10-01T00:00:00Z" },
      { id: "org-2", name: "Beta Personal", org_type: "Personal", status: "active", owner_user_id: "u-paid", created_at: "2026-10-05T00:00:00Z" },
      { id: "org-suspended", name: "Gamma Suspended", org_type: "Enterprise", status: "suspended", owner_user_id: "u-susp-org", created_at: "2026-10-06T00:00:00Z" }
    ],
    organization_subscriptions: overrides.organization_subscriptions ?? [
      {
        id: "sub-1",
        organization_id: "org-1",
        plan_code: "enterprise_standard",
        plan_name: "Enterprise",
        status: "active",
        purchased_licenses: 2,
        retention_days: 21,
        org_ai_credit_pool: 3000,
        org_ai_credits_used: 500,
        input_token_per_month: 200_000,
        output_token_per_month: 150_000,
        ai_credit_reset_month: currentPtMonth,
        gtmos_campaigns_quantity: 60,
        gtmos_campaigns_quantity_used: 12,
        leads_quantity: 400,
        leads_quantity_used: 25,
        pipeline_opportunities_quantity: 200,
        pipeline_opportunities_quantity_used: 18,
        ve_business_case_quantity: 60,
        ve_business_case_quantity_used: 4
      },
      {
        id: "sub-2",
        organization_id: "org-2",
        plan_code: "personal_paid",
        plan_name: "Paid",
        status: "active",
        purchased_licenses: 1,
        retention_days: 7,
        org_ai_credit_pool: 500,
        org_ai_credits_used: 100,
        input_token_per_month: 100_000,
        output_token_per_month: 20_000,
        ai_credit_reset_month: currentPtMonth,
        gtmos_campaigns_quantity: 10,
        gtmos_campaigns_quantity_used: 1,
        leads_quantity: 50,
        leads_quantity_used: 5,
        pipeline_opportunities_quantity: 20,
        pipeline_opportunities_quantity_used: 2,
        ve_business_case_quantity: 5,
        ve_business_case_quantity_used: 1
      }
    ],
    organization_memberships: overrides.organization_memberships ?? [],
    membership_license_allocations: overrides.membership_license_allocations ?? [],
    ai_credit_definitions: overrides.ai_credit_definitions ?? [
      {
        id: "def-admin",
        created_by: "u-super",
        ai_model: "gemini-3.1-flash-lite",
        input_token_price_per_million: 0.25,
        output_token_price_per_million: 1.5,
        one_unit_credit_equivalent: 0.00055,
        equivalent_currency: "USD",
        updated_at: nowIso
      }
    ],
    gemini_usage_logs: overrides.gemini_usage_logs ?? [],
    ai_credit_period_summaries: overrides.ai_credit_period_summaries ?? [
      {
        id: "sum-prev",
        organization_id: "org-1",
        period_month: prevPtMonth,
        ai_credit_limit_snapshot: 3000,
        ai_credits_consumed_snapshot: 420,
        input_tokens_snapshot: 500_000,
        output_tokens_snapshot: 100_000,
        total_requests_snapshot: 20,
        total_cost_usd_snapshot: 0.275
      },
      // Simulate a snapshot/archive row existing for currentPtMonth as well — must NOT double-count live month!
      {
        id: "sum-cur-dup",
        organization_id: "org-1",
        period_month: currentPtMonth,
        ai_credit_limit_snapshot: 3000,
        ai_credits_consumed_snapshot: 9999,
        input_tokens_snapshot: 9_999_999,
        output_tokens_snapshot: 9_999_999,
        total_requests_snapshot: 999,
        total_cost_usd_snapshot: 999
      }
    ],
    resource_consumption_events: [],
    storage_usage_snapshots: [],
    org_storage_snapshots: [],
    entitlement_reconciliation_logs: [],
    revos_auth_audit_logs: []
  };

  const tokenUsers: Record<string, { id: string; email: string }> = {
    "tok.super.ok": { id: "u-super", email: "super@revos.test" },
    "tok.revosadmin.ok": { id: "u-revos-admin", email: "ops@revos.test" },
    "tok.partner.ok": { id: "u-partner", email: "partner@revos.test" },
    "tok.enterprise.ok": { id: "u-enterprise", email: "ent@revos.test" },
    "tok.superpaid.ok": { id: "u-super-paid", email: "spaid@revos.test" },
    "tok.paid.ok": { id: "u-paid", email: "paid@revos.test" },
    "tok.free.ok": { id: "u-free", email: "free@revos.test" },
    "tok.expired.ok": { id: "u-expired", email: "exp@revos.test" },
    "tok.term.ok": { id: "u-term", email: "term@revos.test" },
    "tok.susporg.ok": { id: "u-susp-org", email: "susporg@revos.test" }
  };

  const makeQuery = (table: string) => {
    const filters: Array<(row: any) => boolean> = [];
    let orderBy: { col: string; asc: boolean } | null = null;
    let limitN: number | null = null;
    let rangeSlice: [number, number] | null = null;
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: any = null;

    const execute = async () => {
      const store = tables[table] || (tables[table] = []);
      if (op === "insert") {
        const items = Array.isArray(payload) ? payload : [payload];
        const inserted = items.map((it) => ({
          id: it.id || randomUUID(),
          created_at: it.created_at || new Date().toISOString(),
          ...it
        }));
        store.push(...inserted);
        return { data: inserted, error: null, count: inserted.length };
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
        tables[table] = store.filter((r) => !filters.every((fn) => fn(r)));
        return { data: [], error: null, count: 0 };
      }
      let rows = store.filter((r) => filters.every((fn) => fn(r))).map((r) => ({ ...r }));
      const total = rows.length;
      if (orderBy) {
        const { col, asc } = orderBy;
        rows.sort((a, b) => (a[col] === b[col] ? 0 : a[col] < b[col] ? (asc ? -1 : 1) : asc ? 1 : -1));
      }
      if (rangeSlice) rows = rows.slice(rangeSlice[0], rangeSlice[1] + 1);
      else if (limitN !== null) rows = rows.slice(0, limitN);
      return { data: rows, error: null, count: total };
    };

    const builder: any = {
      select() { return builder; },
      insert(rows: any) { op = "insert"; payload = rows; return builder; },
      update(patch: any) { op = "update"; payload = patch; return builder; },
      delete() { op = "delete"; return builder; },
      eq(col: string, val: any) { filters.push((r) => r[col] === val); return builder; },
      neq(col: string, val: any) { filters.push((r) => r[col] !== val); return builder; },
      in(col: string, vals: any[]) { const s = new Set(vals); filters.push((r) => s.has(r[col])); return builder; },
      gte(col: string, val: any) { filters.push((r) => String(r[col] ?? "") >= String(val)); return builder; },
      lte(col: string, val: any) { filters.push((r) => String(r[col] ?? "") <= String(val)); return builder; },
      order(col: string, opts?: { ascending?: boolean }) { orderBy = { col, asc: opts?.ascending !== false }; return builder; },
      range(from: number, to: number) { rangeSlice = [from, to]; return builder; },
      limit(n: number) { limitN = n; return builder; },
      async maybeSingle() {
        const res = await execute();
        return { data: Array.isArray(res.data) ? res.data[0] ?? null : res.data, error: null, count: res.count };
      },
      then(resolve: any, reject: any) { return execute().then(resolve, reject); }
    };
    return builder;
  };

  const client: SupabaseAdminLike = {
    auth: {
      async getUser(token: string) {
        const u = tokenUsers[token];
        return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: "Expired or invalid JWT" } };
      }
    },
    from: (table: string) => makeQuery(table),
    rpc: overrides.disableRpc
      ? undefined
      : async (fn: string, args: Record<string, unknown> = {}) => {
          if (fn === "verify_revos_authorization") {
            const uid = String(args.p_user_id || "");
            const prof = tables.revos_profiles.find((p) => p.id === uid);
            const org = prof?.org_id ? tables.organizations.find((o) => o.id === prof.org_id) : null;
            const authorized = Boolean(
              prof &&
                prof.role === "super_admin" &&
                prof.is_active !== false &&
                prof.account_status === "active" &&
                !prof.terminated_at &&
                (!org || org.status === "active")
            );
            return { data: { authorized }, error: null };
          }
          return { data: null, error: { message: `Unhandled rpc ${fn}` } };
        }
  };

  return { client, tables, currentPtMonth, prevPtMonth };
}

test("Phase 4 Security: rejects missing, anon, malformed, and expired tokens with 401 and allows CORS OPTIONS", async () => {
  const { client } = buildTestSupabase();

  const optRes = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", { method: "OPTIONS" }),
    client,
    "anon-key-value"
  );
  assert.equal(optRes.status, 200);

  const unauthorizedHeaders = [
    undefined,
    "",
    "Bearer ",
    "Bearer anon-key-value",
    "Bearer malformed-not-jwt",
    "Bearer only.two",
    "Bearer expired.jwt.signature"
  ];

  for (const authHeader of unauthorizedHeaders) {
    const req = new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers: {
        ...(authHeader !== undefined ? { Authorization: authHeader } : {}),
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ action: "get-overview" })
    });
    const res = await handleEntitlementMonitoringRequest(req, client, "anon-key-value");
    assert.equal(res.status, 401, `Expected 401 for Authorization=${String(authHeader)}`);
  }
});

test("Phase 4 Security: rejects all 6 non-super_admin roles, expired/terminated/suspended accounts, forged scopes, and PA-002 overrides with 403", async () => {
  const { client, tables } = buildTestSupabase();

  const forbiddenTokens = [
    "tok.revosadmin.ok",
    "tok.partner.ok",
    "tok.enterprise.ok",
    "tok.superpaid.ok",
    "tok.paid.ok",
    "tok.free.ok",
    "tok.expired.ok",
    "tok.term.ok",
    "tok.susporg.ok"
  ];

  for (const tok of forbiddenTokens) {
    for (const action of ["get-overview", "list-org-usage", "export-report", "run-reconciliation", "capture-storage-snapshot"]) {
      const res = await handleEntitlementMonitoringRequest(
        new Request("https://fn.local/entitlement-monitoring", {
          method: "POST",
          headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
          body: JSON.stringify({ action, payload: { organization_id: "org-1", scope_mode: "org_admin" } })
        }),
        client,
        "anon-key"
      );
      assert.equal(res.status, 403, `Expected 403 for token=${tok} on action=${action}`);
    }
  }

  // Fallback path (when RPC is disabled) must still block suspended orgs with 403
  const fallbackCtx = buildTestSupabase({ disableRpc: true });
  const rFallbackSuspOrg = await requireAuthenticatedMonitoringAdmin(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers: { Authorization: "Bearer tok.susporg.ok" }
    }),
    fallbackCtx.client,
    "anon-key",
    "monitoring.view"
  );
  assert.equal(rFallbackSuspOrg.ok, false);
  if (!rFallbackSuspOrg.ok) assert.equal(rFallbackSuspOrg.status, 403);

  // Explicit PA-002 user_entitlements denial blocks even a valid super_admin
  tables.user_entitlements.push({
    id: randomUUID(),
    user_id: "u-super",
    feature_key: "PA-002",
    is_enabled: false
  });
  // Make fallback evaluate PA-002 override cleanly when RPC uses verify_revos_authorization fallback
  const paBlocked = buildTestSupabase({
    disableRpc: true,
    user_entitlements: [{ id: randomUUID(), user_id: "u-super", feature_key: "PA-002", is_enabled: false }]
  });
  const rPaBlocked = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers: { Authorization: "Bearer tok.super.ok", "Content-Type": "application/json" },
      body: JSON.stringify({ action: "get-overview" })
    }),
    paBlocked.client,
    "anon-key"
  );
  assert.equal(rPaBlocked.status, 403);

  // Granular capability overrides selectively gate export & capture_storage while keeping view intact
  const granularCtx = buildTestSupabase({
    user_entitlements: [
      { id: randomUUID(), user_id: "u-super", feature_key: "monitoring.export", is_enabled: false },
      { id: randomUUID(), user_id: "u-super", feature_key: "monitoring.capture_storage", is_enabled: false }
    ]
  });
  const superHeaders = { Authorization: "Bearer tok.super.ok", "Content-Type": "application/json" };
  const okOverview = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", { method: "POST", headers: superHeaders, body: JSON.stringify({ action: "get-overview" }) }),
    granularCtx.client,
    "anon-key"
  );
  assert.equal(okOverview.status, 200);

  const blockedExport = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", { method: "POST", headers: superHeaders, body: JSON.stringify({ action: "export-report" }) }),
    granularCtx.client,
    "anon-key"
  );
  assert.equal(blockedExport.status, 403);

  const blockedCapture = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", { method: "POST", headers: superHeaders, body: JSON.stringify({ action: "capture-storage-snapshot" }) }),
    granularCtx.client,
    "anon-key"
  );
  assert.equal(blockedCapture.status, 403);
});

test("Phase 4 Zero Double-Counting: monthly trends exclude current-month archive duplicates and zero-charge blocked/error logs", async () => {
  const { client, currentPtMonth, prevPtMonth } = buildTestSupabase();
  const headers = { Authorization: "Bearer tok.super.ok", "Content-Type": "application/json" };

  // Notice buildTestSupabase seeded a fake ai_credit_period_summaries row for `currentPtMonth` with 9999 credits!
  // Both get-overview and get-ai-credit-analytics MUST ignore it for currentPtMonth and compute from live subscriptions.
  const ovRes = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "get-overview", payload: { date_range: "30d" } })
    }),
    client,
    "anon-key"
  );
  assert.equal(ovRes.status, 200);
  const ovJson: any = await ovRes.json();

  const curTrend = ovJson.data.monthly_ai_trend.find((m: any) => m.period_month === currentPtMonth);
  const prevTrend = ovJson.data.monthly_ai_trend.find((m: any) => m.period_month === prevPtMonth);
  assert.ok(curTrend);
  assert.ok(prevTrend);
  assert.equal(curTrend.is_live_current_month, true);
  assert.equal(prevTrend.is_live_current_month, false);
  assert.equal(prevTrend.credits_consumed, 420);
  assert.ok(curTrend.credits_consumed < 9000, "Must never double-count archive summary row inside live PT month");
  assert.equal(curTrend.credits_consumed, ovJson.data.kpis.total_ai_credits_consumed);

  const aiRes = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "get-ai-credit-analytics", payload: { date_range: "30d" } })
    }),
    client,
    "anon-key"
  );
  assert.equal(aiRes.status, 200);
  const aiJson: any = await aiRes.json();
  const aiCur = aiJson.data.monthly_history.find((m: any) => m.period_month === currentPtMonth);
  assert.ok(aiCur.credits_consumed < 9000);

  // Blocked, rate-limited, and error logs with counts_toward_quota=false must always resolve to 0 credits/cost
  for (const status of ["blocked_by_quota", "rate_limited_429", "timeout", "upstream_error"]) {
    const res = resolveLogPricingMetrics(
      {
        request_status: status,
        counts_toward_quota: status === "blocked_by_quota" ? true : false,
        credits_consumed: 250,
        input_cost_usd: 1.25,
        output_cost_usd: 2.5,
        total_cost_usd: 3.75,
        pricing_model_matched: "gemini-3.1-flash-lite",
        input_tokens: 500_000,
        output_tokens: 100_000
      },
      []
    );
    assert.equal(res.credits_consumed, 0, `Expected 0 credits for status=${status}`);
    assert.equal(res.total_cost_usd, 0, `Expected 0 USD cost for status=${status}`);
  }
});

test("Phase 4 PT Timezone & Monthly Credit Math: validates PST/PDT cutoffs, stale-month rollover reset, admin rate-card priority, and risk bands", () => {
  // PST (-08:00) New Year boundary
  assert.equal(toPtDateStr("2027-01-01T07:59:59Z"), "2026-12-31");
  assert.equal(toPtMonthStr("2027-01-01T07:59:59Z"), "2026-12");
  assert.equal(toPtDateStr("2027-01-01T08:00:00Z"), "2027-01-01");
  assert.equal(toPtMonthStr("2027-01-01T08:00:00Z"), "2027-01");

  // PDT (-07:00) Summer month boundary
  assert.equal(toPtDateStr("2026-07-01T06:59:59Z"), "2026-06-30");
  assert.equal(toPtMonthStr("2026-07-01T06:59:59Z"), "2026-06");
  assert.equal(toPtDateStr("2026-07-01T07:00:00Z"), "2026-07-01");
  assert.equal(toPtMonthStr("2026-07-01T07:00:00Z"), "2026-07");

  // Admin-priority sorting beats fresher non-admin row
  const sortedDefs = sortCreditDefinitionsAdminPriority(
    [
      {
        id: "def-user",
        created_by: "u-paid",
        ai_model: "gemini-3.1-flash-lite",
        input_token_price_per_million: 99,
        output_token_price_per_million: 99,
        one_unit_credit_equivalent: 0.001,
        updated_at: "2027-12-31T00:00:00Z"
      },
      {
        id: "def-super",
        created_by: "u-super",
        ai_model: "gemini-3.1-flash-lite",
        input_token_price_per_million: 0.25,
        output_token_price_per_million: 1.5,
        one_unit_credit_equivalent: 0.00055,
        updated_at: "2026-10-01T00:00:00Z"
      }
    ],
    [
      { id: "u-paid", role: "paid_user" },
      { id: "u-super", role: "super_admin" }
    ]
  );
  assert.equal(sortedDefs[0].id, "def-super");

  // Active current PT month credit math:
  // (2_000_000 * 0.25 / 1e6) + (1_000_000 * 1.50 / 1e6) = $0.50 + $1.50 = $2.00 -> $2.00 / 0.00055 = 3636.3636 credits
  const activeCalc = calculateOrgMonthlyAiCreditConsumption(
    {
      ai_credit_reset_month: "2026-12",
      input_token_per_month: 2_000_000,
      output_token_per_month: 1_000_000,
      org_ai_credits_used: 123
    },
    sortedDefs,
    "2026-12"
  );
  assert.equal(activeCalc.is_stale_month, false);
  assert.equal(activeCalc.estimated_cost_usd, 2);
  assert.equal(activeCalc.ai_credits_consumed, 3636.3636);

  // Stale PT month resets un-reset DB counters cleanly to 0 for live display
  const staleCalc = calculateOrgMonthlyAiCreditConsumption(
    {
      ai_credit_reset_month: "2026-11",
      input_token_per_month: 2_000_000,
      output_token_per_month: 1_000_000,
      org_ai_credits_used: 3636.3636
    },
    sortedDefs,
    "2026-12"
  );
  assert.equal(staleCalc.is_stale_month, true);
  assert.equal(staleCalc.input_token_per_month, 0);
  assert.equal(staleCalc.output_token_per_month, 0);
  assert.equal(staleCalc.ai_credits_consumed, 0);
  assert.equal(staleCalc.estimated_cost_usd, 0);

  // Risk threshold band accuracy
  assert.equal(computeUtilization(0, 0).band, "unlimited");
  assert.equal(computeUtilization(79, 100).band, "healthy");
  assert.equal(computeUtilization(80, 100).band, "warning");
  assert.equal(computeUtilization(89.99, 100).band, "warning");
  assert.equal(computeUtilization(90, 100).band, "critical");
  assert.equal(computeUtilization(99.99, 100).band, "critical");
  assert.equal(computeUtilization(100, 100).band, "exhausted");
  assert.equal(maxRiskBand(["healthy", "warning", "critical"]), "critical");
});

test("Phase 4 Contract Preservation: the 5 AI Edge Functions remain intact with check_gemini_quota_access and record_gemini_usage", () => {
  const aiEdgeFiles = [
    "supabase/functions/gtmos-api/index.ts",
    "supabase/functions/lead-qualification/index.ts",
    "supabase/functions/pipeline-assessment/index.ts",
    "supabase/functions/revenue-intelligence/index.ts",
    "supabase/functions/value-engineering/index.ts"
  ];
  for (const rel of aiEdgeFiles) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    assert.match(src, /check_gemini_quota_access/, `${rel} must retain check_gemini_quota_access`);
    assert.match(src, /record_gemini_usage/, `${rel} must retain record_gemini_usage`);
    assert.doesNotMatch(src, /ai_credit_reservations/, `${rel} must remain free of reservation rewrites`);
    assert.doesNotMatch(src, /entitlement-monitoring/, `${rel} must not couple to monitoring edge function`);
  }
});

test("Plan & Seats extracts authoritative live plan and seats when a Personal org still has stale Enterprise Standard subscription metadata", async () => {
  const directFree = resolveAuthoritativeOrgPlan({
    orgType: "Personal",
    ownerRole: "free_user",
    subPlanCode: "enterprise_standard",
    subPlanName: "Enterprise Standard",
    pmsPlans: [
      { plan_code: "FREE", internal_plan_name: "Free User", efme_role_key: "free_user", account_category: "Free" }
    ]
  });
  assert.equal(directFree.plan_name, "Personal · Free User");
  assert.equal(directFree.plan_code, "personal_free");

  const stalePersonalSeed = buildTestSupabase({
    organizations: [
      { id: "org-downgraded", name: "Paul Workspace", org_type: "Personal", status: "active", owner_user_id: "u-paid", created_at: "2026-10-01T00:00:00Z" }
    ],
    organization_subscriptions: [
      {
        id: "sub-downgraded",
        organization_id: "org-downgraded",
        plan_code: "enterprise_standard",
        plan_name: "Enterprise Standard",
        status: "active",
        purchased_licenses: 25,
        retention_days: 7,
        org_ai_credit_pool: 500,
        org_ai_credits_used: 0,
        input_token_per_month: 0,
        output_token_per_month: 0,
        ai_credit_reset_month: getPtMonthStr()
      }
    ]
  });
  const dir = await buildOrgDirectoryRows(stalePersonalSeed.client);
  assert.equal(dir.rows.length, 1);
  assert.equal(dir.rows[0].org_type, "Personal");
  assert.equal(dir.rows[0].plan_name, "Personal Paid");
  assert.equal(dir.rows[0].purchased_licenses, 1);
  assert.equal(dir.rows[0].active_seats_allocated, 1);
});
