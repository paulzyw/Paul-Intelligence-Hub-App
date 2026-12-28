import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  escapeCsvCell,
  getPtMonthStr,
  handleEntitlementMonitoringRequest,
  requireAuthenticatedMonitoringAdmin,
  SUPER_ADMIN_MONITORING_PERMISSIONS,
  type SupabaseAdminLike
} from "../supabase/functions/_shared/entitlement-monitoring/index.ts";

function createInMemoryMonitoringSupabase(seed: Record<string, any[]> = {}) {
  const currentPtMonth = getPtMonthStr();
  const prevMonthDate = new Date();
  prevMonthDate.setUTCMonth(prevMonthDate.getUTCMonth() - 1);
  const prevPtMonth = getPtMonthStr(prevMonthDate);
  const nowIso = new Date().toISOString();
  const todayPt = new Date().toISOString().slice(0, 10);

  const orgEntId = "org-ent-1";
  const orgPersId = "org-pers-1";
  const snapId = "snap-1";

  const tables: Record<string, any[]> = {
    profiles: [
      { id: "u-super", email: "super@revos.test", full_name: "Super Owner", role: "super_admin" },
      { id: "u-revos-admin", email: "admin@revos.test", full_name: "Ops Admin", role: "revos_admin" },
      { id: "u-ent-owner", email: "ceo@acme.test", full_name: "Acme CEO", role: "enterprise_user" },
      { id: "u-paid", email: "paid@revos.test", full_name: "Paid Pro", role: "paid_user" },
      { id: "u-free", email: "free@revos.test", full_name: "Free Trial", role: "free_user" },
      { id: "u-susp", email: "susp@revos.test", full_name: "Suspended Super", role: "super_admin" }
    ],
    revos_profiles: [
      { id: "u-super", role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: orgPersId },
      { id: "u-revos-admin", role: "revos_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: orgPersId },
      { id: "u-ent-owner", role: "enterprise_user", is_active: true, account_status: "active", expiration_date: "2028-12-31", terminated_at: null, org_id: orgEntId },
      { id: "u-paid", role: "paid_user", is_active: true, account_status: "active", expiration_date: "2027-06-30", terminated_at: null, org_id: orgPersId },
      { id: "u-free", role: "free_user", is_active: true, account_status: "active", expiration_date: "2027-01-10", terminated_at: null, org_id: null },
      { id: "u-susp", role: "super_admin", is_active: false, account_status: "suspended", expiration_date: null, terminated_at: null, org_id: null }
    ],
    role_permissions: SUPER_ADMIN_MONITORING_PERMISSIONS.map((permission_key) => ({
      id: randomUUID(),
      role: "super_admin",
      permission_key
    })),
    user_entitlements: [],
    role_feature_matrix: [
      { role: "super_admin", feature_id: "PA-002", is_enabled: true },
      { role: "revos_admin", feature_id: "PA-002", is_enabled: false }
    ],
    entitlement_catalog: [
      { id: "ENT-001", entitlement_key: "monthly_ai_credits", seat_scalable: true },
      { id: "ENT-002", entitlement_key: "gtmos_campaigns_quantity", seat_scalable: true },
      { id: "ENT-003", entitlement_key: "leads_quantity", seat_scalable: true },
      { id: "ENT-004", entitlement_key: "pipeline_opportunities_quantity", seat_scalable: true },
      { id: "ENT-005", entitlement_key: "ve_business_case_quantity", seat_scalable: true }
    ],
    role_entitlement_matrix: [
      { role: "enterprise_user", entitlement_id: "ENT-001", numeric_value: 1500 },
      { role: "enterprise_user", entitlement_id: "ENT-002", numeric_value: 30 },
      { role: "enterprise_user", entitlement_id: "ENT-003", numeric_value: 200 },
      { role: "enterprise_user", entitlement_id: "ENT-004", numeric_value: 100 },
      { role: "enterprise_user", entitlement_id: "ENT-005", numeric_value: 30 },
      { role: "paid_user", entitlement_id: "ENT-001", numeric_value: 500 }
    ],
    organizations: [
      { id: orgEntId, name: "Acme Enterprise", org_type: "Enterprise", status: "active", owner_user_id: "u-ent-owner", created_at: "2026-10-01T00:00:00Z" },
      { id: orgPersId, name: "=SUM(B1:B5) Formula Org", org_type: "Personal", status: "active", owner_user_id: "u-paid", created_at: "2026-11-01T00:00:00Z" }
    ],
    organization_subscriptions: [
      {
        id: "sub-1",
        organization_id: orgEntId,
        plan_code: "enterprise_standard",
        plan_name: "Enterprise Standard",
        status: "active",
        purchased_licenses: 5,
        retention_days: 21,
        org_ai_credit_pool: 7500,
        org_ai_credits_used: 6300,
        input_token_per_month: 2_500_000,
        output_token_per_month: 500_000,
        ai_credit_reset_month: currentPtMonth,
        gtmos_campaigns_quantity: 150,
        gtmos_campaigns_quantity_used: 125,
        leads_quantity: 1000,
        leads_quantity_used: 410,
        pipeline_opportunities_quantity: 500,
        pipeline_opportunities_quantity_used: 95,
        ve_business_case_quantity: 150,
        ve_business_case_quantity_used: 18,
        expires_at: "2027-12-31"
      },
      {
        id: "sub-2",
        organization_id: orgPersId,
        plan_code: "personal_paid",
        plan_name: "Professional",
        status: "active",
        purchased_licenses: 1,
        retention_days: 7,
        org_ai_credit_pool: 500,
        org_ai_credits_used: 10,
        input_token_per_month: 100_000,
        output_token_per_month: 20_000,
        ai_credit_reset_month: currentPtMonth,
        gtmos_campaigns_quantity: 10,
        gtmos_campaigns_quantity_used: 2,
        leads_quantity: 50,
        leads_quantity_used: 4,
        pipeline_opportunities_quantity: 20,
        pipeline_opportunities_quantity_used: 3,
        ve_business_case_quantity: 5,
        ve_business_case_quantity_used: 1,
        expires_at: "2027-06-30"
      }
    ],
    organization_memberships: [
      { id: "mem-1", organization_id: orgEntId, user_id: "u-ent-owner", membership_role: "owner", status: "active" },
      { id: "mem-2", organization_id: orgPersId, user_id: "u-paid", membership_role: "owner", status: "active" }
    ],
    membership_license_allocations: [
      { id: "alloc-1", organization_id: orgEntId, membership_id: "mem-1", status: "active" }
    ],
    ai_credit_definitions: [
      {
        id: "def-1",
        created_by: "u-super",
        ai_model: "gemini-3.1-flash-lite",
        input_token_price_per_million: 0.25,
        output_token_price_per_million: 1.5,
        credit_input_tokens: 1000,
        credit_output_tokens: 200,
        one_unit_credit_equivalent: 0.00055,
        equivalent_currency: "USD",
        updated_at: nowIso
      }
    ],
    gemini_usage_logs: [
      {
        id: "log-1",
        trace_id: "tr-1",
        user_id: "u-ent-owner",
        org_id: orgEntId,
        engine: "gtmos-api",
        action: "generate_strategy",
        model: "gemini-3.1-flash-lite",
        request_status: "success",
        counts_toward_quota: true,
        http_status: 200,
        input_tokens: 100_000,
        output_tokens: 20_000,
        cached_tokens: 0,
        total_tokens: 120_000,
        latency_ms: 820,
        credits_consumed: 100,
        input_cost_usd: 0.025,
        output_cost_usd: 0.03,
        total_cost_usd: 0.055,
        reservation_status: "post_settled",
        created_at: nowIso
      },
      {
        id: "log-2",
        trace_id: "tr-2",
        user_id: "u-paid",
        org_id: orgPersId,
        engine: "pipeline-assessment",
        action: "=CMD|'/C calc'!A0",
        model: "gemini-3.1-flash-lite",
        request_status: "blocked_by_quota",
        counts_toward_quota: false,
        http_status: 429,
        input_tokens: 0,
        output_tokens: 0,
        cached_tokens: 0,
        total_tokens: 0,
        latency_ms: 15,
        credits_consumed: 99, // Verify masked to 0 when blocked_by_quota!
        total_cost_usd: 5,
        reservation_status: "blocked_no_charge",
        created_at: nowIso
      }
    ],
    ai_credit_period_summaries: [
      {
        id: "sum-prev",
        organization_id: orgEntId,
        period_month: prevPtMonth,
        org_name_snapshot: "Acme Enterprise",
        ai_credit_limit_snapshot: 7500,
        ai_credits_consumed_snapshot: 1200,
        input_tokens_snapshot: 1_000_000,
        output_tokens_snapshot: 200_000,
        total_requests_snapshot: 45,
        total_cost_usd_snapshot: 0.55
      }
    ],
    resource_consumption_events: [
      {
        id: "ev-1",
        org_id: orgEntId,
        user_id: "u-ent-owner",
        resource_type: "gtmos_campaign",
        source_table: "revos_gtmos_strategies",
        source_record_id: "strat-1",
        event_type: "created",
        quantity_delta: 1,
        record_label: "FY27 Enterprise Expansion",
        occurred_at: nowIso
      },
      {
        id: "ev-2",
        org_id: orgPersId,
        user_id: "u-paid",
        resource_type: "ve_business_case",
        source_table: "ve_business_cases",
        source_record_id: "bc-1",
        event_type: "archived",
        quantity_delta: 0,
        record_label: "Q4 Case",
        occurred_at: nowIso
      }
    ],
    storage_usage_snapshots: [
      {
        id: snapId,
        snapshot_date: todayPt,
        captured_at: nowIso,
        capture_source: "scheduled",
        total_database_bytes: 63_605_907,
        public_schema_bytes: 24_559_616,
        total_storage_bucket_bytes: 29_160_526,
        total_storage_objects: 71,
        configured_db_quota_bytes: 536_870_912,
        configured_storage_quota_bytes: 1_073_741_824,
        table_breakdown: [
          { table_name: "gemini_usage_logs", row_estimate: 1400, total_bytes: 4_200_000, table_bytes: 3_000_000, index_bytes: 1_200_000, toast_bytes: 0 }
        ],
        bucket_breakdown: [
          { bucket_id: "ve-evidence", object_count: 68, total_bytes: 29_000_000 }
        ]
      }
    ],
    org_storage_snapshots: [
      {
        id: "oss-1",
        snapshot_id: snapId,
        snapshot_date: todayPt,
        organization_id: orgEntId,
        estimated_db_bytes: 12_000_000,
        storage_object_bytes: 28_000_000,
        storage_object_count: 60,
        total_footprint_bytes: 40_000_000,
        total_records_count: 638,
        module_breakdown: { gtmos_bytes: 2_000_000, value_engineering_bytes: 6_000_000 }
      }
    ],
    entitlement_reconciliation_logs: [
      {
        id: "rec-1",
        run_id: "run-init-1",
        organization_id: orgEntId,
        check_category: "quota_threshold_alert",
        severity: "warning",
        discrepancy_type: "GTMOS_NEAR_LIMIT",
        expected_value: "150",
        actual_value: "125 (83.33%)",
        auto_remediated: false,
        detected_at: nowIso,
        resolved_at: null
      }
    ],
    revos_auth_audit_logs: []
  };

  for (const [k, v] of Object.entries(seed)) {
    tables[k] = v.map((row) => ({ ...row }));
  }

  const tokenUsers: Record<string, { id: string; email: string }> = {
    "header.super.sig": { id: "u-super", email: "super@revos.test" },
    "header.revosadmin.sig": { id: "u-revos-admin", email: "admin@revos.test" },
    "header.enterprise.sig": { id: "u-ent-owner", email: "ceo@acme.test" },
    "header.paid.sig": { id: "u-paid", email: "paid@revos.test" },
    "header.free.sig": { id: "u-free", email: "free@revos.test" },
    "header.susp.sig": { id: "u-susp", email: "susp@revos.test" }
  };

  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];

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
        const inserted = items.map((item) => ({
          id: item.id || randomUUID(),
          created_at: item.created_at || new Date().toISOString(),
          ...item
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
        const kept: any[] = [];
        const deleted: any[] = [];
        for (const r of store) {
          if (filters.every((fn) => fn(r))) deleted.push(r);
          else kept.push(r);
        }
        tables[table] = kept;
        return { data: deleted, error: null, count: deleted.length };
      }

      let rows = store.filter((r) => filters.every((fn) => fn(r))).map((r) => ({ ...r }));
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
        const row = Array.isArray(res.data) ? res.data[0] ?? null : res.data;
        return { data: row, error: res.error, count: res.count };
      },
      then(resolve: any, reject: any) { return execute().then(resolve, reject); }
    };
    return builder;
  };

  const client: SupabaseAdminLike = {
    auth: {
      async getUser(token: string) {
        const u = tokenUsers[token];
        if (!u) return { data: { user: null }, error: { message: "Invalid token" } };
        return { data: { user: u }, error: null };
      }
    },
    from: (table: string) => makeQuery(table),
    async rpc(fn: string, args: Record<string, unknown> = {}) {
      rpcCalls.push({ fn, args });
      if (fn === "verify_revos_authorization") {
        const uid = String(args.p_user_id || "");
        const prof = tables.revos_profiles.find((p) => p.id === uid);
        const ok = Boolean(
          prof &&
            prof.role === "super_admin" &&
            prof.is_active !== false &&
            prof.account_status === "active"
        );
        return { data: { authorized: ok }, error: null };
      }
      if (fn === "collect_revos_storage_snapshot") {
        const snap = {
          status: "ok",
          snapshot_id: snapId,
          snapshot_date: todayPt,
          capture_source: args.p_capture_source || "manual",
          total_database_bytes: 64_100_000,
          public_schema_bytes: 25_000_000,
          total_storage_bucket_bytes: 29_500_000,
          total_storage_objects: 72,
          organizations_processed: 2
        };
        return { data: snap, error: null };
      }
      if (fn === "run_efme_reconciliation_audit") {
        const newRunId = "run-manual-2";
        tables.entitlement_reconciliation_logs.unshift({
          id: randomUUID(),
          run_id: newRunId,
          organization_id: orgEntId,
          check_category: "ai_credit_sync_drift",
          severity: "warning",
          discrepancy_type: "TEST_DRIFT",
          expected_value: "100",
          actual_value: "95",
          auto_remediated: Boolean(args.p_auto_remediate),
          detected_at: new Date().toISOString(),
          resolved_at: args.p_auto_remediate ? new Date().toISOString() : null
        });
        return {
          data: {
            status: "ok",
            run_id: newRunId,
            pt_month: currentPtMonth,
            auto_remediate: Boolean(args.p_auto_remediate),
            findings_count: 1,
            critical_count: 0,
            warning_count: 1,
            remediated_count: args.p_auto_remediate ? 1 : 0
          },
          error: null
        };
      }
      return { data: null, error: { message: `Unknown RPC ${fn}` } };
    }
  };

  return { client, tables, rpcCalls };
}

test("Self-contained Edge Function bundle exists with zero relative imports", () => {
  const bundlePath = path.resolve(process.cwd(), "supabase/functions/entitlement-monitoring/index.ts");
  assert.equal(fs.existsSync(bundlePath), true);
  const src = fs.readFileSync(bundlePath, "utf8");
  assert.match(src, /handleEntitlementMonitoringRequest/);
  assert.doesNotMatch(src, /from\s+["']\.\.?\//, "Edge Function bundle must have zero relative imports");
});

test("Auth enforces 401 on missing/anon/expired tokens and 403 on non-super_admin & suspended/revoked callers", async () => {
  const { client, tables } = createInMemoryMonitoringSupabase();

  // Missing bearer -> 401
  const rMissing = await requireAuthenticatedMonitoringAdmin(
    new Request("https://fn.local/entitlement-monitoring", { method: "POST" }),
    client,
    "anon-key",
    "monitoring.view"
  );
  assert.equal(rMissing.ok, false);
  if (!rMissing.ok) assert.equal(rMissing.status, 401);

  // Anon key -> 401
  const rAnon = await requireAuthenticatedMonitoringAdmin(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers: { Authorization: "Bearer anon-key" }
    }),
    client,
    "anon-key",
    "monitoring.view"
  );
  assert.equal(rAnon.ok, false);
  if (!rAnon.ok) assert.equal(rAnon.status, 401);

  // Invalid JWT -> 401
  const rInvalid = await requireAuthenticatedMonitoringAdmin(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers: { Authorization: "Bearer bad.jwt.token" }
    }),
    client,
    "anon-key",
    "monitoring.view"
  );
  assert.equal(rInvalid.ok, false);
  if (!rInvalid.ok) assert.equal(rInvalid.status, 401);

  // Non-super_admin roles strictly rejected with 403 (PA-002 Conflict 4 enforcement)
  for (const tok of ["header.revosadmin.sig", "header.enterprise.sig", "header.paid.sig", "header.free.sig"]) {
    const r = await requireAuthenticatedMonitoringAdmin(
      new Request("https://fn.local/entitlement-monitoring", {
        method: "POST",
        headers: { Authorization: `Bearer ${tok}` }
      }),
      client,
      "anon-key",
      "monitoring.view"
    );
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 403);
  }

  // Suspended super_admin -> 403
  const rSusp = await requireAuthenticatedMonitoringAdmin(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers: { Authorization: "Bearer header.susp.sig" }
    }),
    client,
    "anon-key",
    "monitoring.view"
  );
  assert.equal(rSusp.ok, false);
  if (!rSusp.ok) assert.equal(rSusp.status, 403);

  // Granular permission override revoking monitoring.reconcile blocks reconcile but permits view
  tables.user_entitlements.push({
    id: randomUUID(),
    user_id: "u-super",
    feature_key: "monitoring.reconcile",
    is_enabled: false
  });
  const superHeaders = { Authorization: "Bearer header.super.sig", "Content-Type": "application/json" };
  const rView = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers: superHeaders,
      body: JSON.stringify({ action: "get-overview" })
    }),
    client,
    "anon-key"
  );
  assert.equal(rView.status, 200);

  const rRec = await handleEntitlementMonitoringRequest(
    new Request("https://fn.local/entitlement-monitoring", {
      method: "POST",
      headers: superHeaders,
      body: JSON.stringify({ action: "run-reconciliation", payload: { auto_remediate: false } })
    }),
    client,
    "anon-key"
  );
  assert.equal(rRec.status, 403);
  assert.ok(tables.revos_auth_audit_logs.some((a) => a.action === "monitoring_auth_denied"));
});

test("All 10 entitlement-monitoring actions execute accurately and safely", async () => {
  const { client, tables, rpcCalls } = createInMemoryMonitoringSupabase();
  const headers = { Authorization: "Bearer header.super.sig", "Content-Type": "application/json" };
  const invoke = async (action: string, payload: Record<string, unknown> = {}) => {
    const res = await handleEntitlementMonitoringRequest(
      new Request("https://fn.local/entitlement-monitoring", {
        method: "POST",
        headers,
        body: JSON.stringify({ action, payload })
      }),
      client,
      "anon-key"
    );
    const json: any = await res.json();
    return { status: res.status, json };
  };

  // 1. get-overview
  const ov = await invoke("get-overview", { date_range: "30d" });
  assert.equal(ov.status, 200);
  assert.equal(ov.json.success, true);
  assert.equal(ov.json.data.kpis.total_organizations, 2);
  assert.equal(ov.json.data.kpis.enterprise_organizations, 1);
  assert.equal(ov.json.data.kpis.personal_organizations, 1);
  assert.equal(ov.json.data.monthly_ai_trend.length, 6);
  assert.ok(Array.isArray(ov.json.data.monthly_ai_trend_all_time));
  assert.ok(ov.json.data.monthly_ai_trend_all_time.length >= 1);
  assert.ok(Array.isArray(ov.json.data.daily_ai_trend_all_time));
  assert.ok(ov.json.data.daily_ai_trend_all_time.length >= 1);
  assert.ok(ov.json.data.kpis.high_risk_org_count >= 1);

  // 2. get-ai-credit-analytics (verifies blocked_by_quota call is zero-charged)
  const ai = await invoke("get-ai-credit-analytics", { date_range: "30d" });
  assert.equal(ai.status, 200);
  assert.equal(ai.json.data.summary.total_calls, 2);
  assert.equal(ai.json.data.summary.successful_calls, 1);
  assert.equal(ai.json.data.summary.blocked_calls, 1);
  assert.equal(ai.json.data.summary.total_credits_consumed, 100);
  assert.ok(Array.isArray(ai.json.data.daily_series_all_time));
  assert.ok(ai.json.data.daily_series_all_time.length >= 1);
  assert.equal(ai.json.data.active_rate_cards.length, 1);

  // 3. get-resource-consumption
  const rc = await invoke("get-resource-consumption", { date_range: "30d" });
  assert.equal(rc.status, 200);
  assert.equal(rc.json.data.authoritative_quotas.gtmos_campaign.used, 127);
  assert.equal(rc.json.data.high_utilization_orgs.length, 1);
  assert.equal(rc.json.data.recent_events.length, 2);
  assert.ok(Array.isArray(rc.json.data.timeline_daily_all_time));
  assert.ok(rc.json.data.timeline_daily_all_time.length >= 1);

  // 4. list-org-usage
  const list = await invoke("list-org-usage", { org_type: "Enterprise", page: 1, page_size: 10 });
  assert.equal(list.status, 200);
  assert.equal(list.json.data.total, 1);
  assert.equal(list.json.data.items[0].name, "Acme Enterprise");

  // 5. get-org-usage-detail (400 / 404 / 200)
  const detBad = await invoke("get-org-usage-detail", {});
  assert.equal(detBad.status, 400);
  const detMiss = await invoke("get-org-usage-detail", { organization_id: "00000000-0000-0000-0000-000000000000" });
  assert.equal(detMiss.status, 404);
  const detOk = await invoke("get-org-usage-detail", { organization_id: "org-ent-1" });
  assert.equal(detOk.status, 200);
  assert.equal(detOk.json.data.matrix_baseline.expected.monthly_ai_credits, 7500);
  assert.equal(detOk.json.data.members.length, 1);
  assert.equal(detOk.json.data.members[0].license_status, "active");

  // 6. get-storage-metrics
  const st = await invoke("get-storage-metrics", {});
  assert.equal(st.status, 200);
  assert.equal(st.json.data.latest_snapshot.total_database_bytes, 63_605_907);
  assert.equal(st.json.data.organization_footprints.length, 1);

  // 7. capture-storage-snapshot & update-storage-quotas
  const badQuota = await invoke("update-storage-quotas", { db_quota_bytes: 100 });
  assert.equal(badQuota.status, 400);
  const emptyQuota = await invoke("update-storage-quotas", {});
  assert.equal(emptyQuota.status, 400);

  const savedQuota = await invoke("update-storage-quotas", {
    db_quota_bytes: 8 * 1024 * 1024 * 1024,
    storage_quota_bytes: 100 * 1024 * 1024 * 1024
  });
  assert.equal(savedQuota.status, 200);
  assert.equal(savedQuota.json.data.configured_db_quota_bytes, 8 * 1024 * 1024 * 1024);
  assert.equal(savedQuota.json.data.configured_storage_quota_bytes, 100 * 1024 * 1024 * 1024);
  assert.equal(
    savedQuota.json.data.storage_metrics.latest_snapshot.configured_db_quota_bytes,
    8 * 1024 * 1024 * 1024
  );
  assert.ok(tables.revos_auth_audit_logs.some((a) => a.action === "monitoring_update_storage_quotas"));

  const cap = await invoke("capture-storage-snapshot", {});
  assert.equal(cap.status, 200);
  const lastCapRpc = [...rpcCalls].reverse().find((c) => c.fn === "collect_revos_storage_snapshot");
  assert.ok(lastCapRpc);
  assert.equal(lastCapRpc.args.p_db_quota_bytes, 8 * 1024 * 1024 * 1024);
  assert.equal(lastCapRpc.args.p_storage_quota_bytes, 100 * 1024 * 1024 * 1024);

  // 8. list-transactions (all 4 ledgers)
  for (const ledger_type of ["ai_calls", "resource_events", "reconciliation", "admin_audit"]) {
    const tx = await invoke("list-transactions", { ledger_type, page: 1, page_size: 20 });
    assert.equal(tx.status, 200);
    assert.equal(tx.json.data.ledger_type, ledger_type);
    assert.ok(Array.isArray(tx.json.data.items));
  }

  // 9. run-reconciliation
  const rec = await invoke("run-reconciliation", { auto_remediate: true });
  assert.equal(rec.status, 200);
  assert.equal(rec.json.data.audit_result.auto_remediate, true);
  assert.equal(rec.json.data.run_findings.length, 1);

  // 10. export-report CSV (verifies CSV formula-injection neutralization) & JSON
  assert.equal(escapeCsvCell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(escapeCsvCell("+1+2"), "'+1+2");
  assert.equal(escapeCsvCell("-10"), "'-10");
  assert.equal(escapeCsvCell("@cmd"), "'@cmd");

  const expCsv = await invoke("export-report", { dataset: "organizations", format: "csv" });
  assert.equal(expCsv.status, 200);
  assert.ok(expCsv.json.data.content.includes("'=SUM(B1:B5) Formula Org"));

  const expTxCsv = await invoke("export-report", { dataset: "transactions", format: "csv" });
  assert.equal(expTxCsv.status, 200);
  assert.ok(expTxCsv.json.data.content.includes("'=CMD"));

  const expJson = await invoke("export-report", { dataset: "storage", format: "json" });
  assert.equal(expJson.status, 200);
  assert.equal(Array.isArray(JSON.parse(expJson.json.data.content)), true);

  assert.ok(tables.revos_auth_audit_logs.some((a) => a.action === "monitoring_export_report"));
});
