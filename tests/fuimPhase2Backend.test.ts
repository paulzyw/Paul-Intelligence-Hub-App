import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  ALLOWED_FUIM_PURGE_DATASETS,
  FUIM_CLIENT_MAX_EVENTS_PER_MINUTE,
  escapeCsvCell,
  getPtTodayDateStr,
  handleFeatureUsageMonitoringRequest,
  resolveFuimDateWindow,
  SUPER_ADMIN_FUIM_PERMISSIONS,
  type SupabaseAdminLike
} from "../supabase/functions/_shared/fuim/index.ts";

function buildTestJwt(payloadObj: Record<string, unknown>): string {
  const b64url = (v: unknown) =>
    Buffer.from(JSON.stringify(v), "utf8")
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payloadObj)}.sig`;
}

function createInMemoryFuimSupabase(seed: Record<string, any[]> = {}) {
  const orgEntId = "11111111-1111-4111-8111-111111111111";
  const orgPersId = "22222222-2222-4222-8222-222222222222";
  const unitRootId = "33333333-3333-4333-8333-333333333333";
  const userSuperId = "aaaaaaa1-1111-4111-8111-111111111111";
  const userAdminId = "aaaaaaa2-1111-4111-8111-111111111111";
  const userPartnerId = "aaaaaaa3-1111-4111-8111-111111111111";
  const userEntId = "aaaaaaa4-1111-4111-8111-111111111111";
  const userPaidId = "aaaaaaa5-1111-4111-8111-111111111111";
  const userFreeId = "aaaaaaa6-1111-4111-8111-111111111111";
  const userSuspId = "aaaaaaa7-1111-4111-8111-111111111111";

  const todayPt = getPtTodayDateStr();
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];

  const featureCatalog = [
    { id: "GTMOS-000", feature_key: "gtmos", feature_name: "GTM Operating System", category: "GTM Intelligence", display_order: 10 },
    { id: "LEAD-000", feature_key: "lead_qualification", feature_name: "Lead Qualification", category: "Lead Engine", display_order: 20 },
    { id: "PIPE-000", feature_key: "pipeline_assessment", feature_name: "Pipeline Assessment", category: "Pipeline Engine", display_order: 30 },
    { id: "PIPE-006", feature_key: "pipeline.business_case_intelligence", feature_name: "Business Case Intelligence", category: "Pipeline Engine", display_order: 36 },
    { id: "REV-000", feature_key: "revenue_intelligence", feature_name: "Revenue Intelligence", category: "Revenue Engine", display_order: 40 },
    { id: "T-VE-000", feature_key: "value_engineering", feature_name: "Value Engineering", category: "Value Engineering", display_order: 50 },
    { id: "PA-001", feature_key: "platform.admin_panel", feature_name: "Admin Panel", category: "Platform Admin", display_order: 90 },
    { id: "PA-002", feature_key: "platform.revos_console", feature_name: "RevOS Console", category: "Platform Admin", display_order: 95 }
  ];

  const tables: Record<string, any[]> = {
    profiles: [
      { id: userSuperId, email: "super@revos.test", full_name: "Super Owner", role: "super_admin" },
      { id: userAdminId, email: "admin@revos.test", full_name: "Ops Admin", role: "revos_admin" },
      { id: userPartnerId, email: "partner@revos.test", full_name: "Partner User", role: "strategic_partner" },
      { id: userEntId, email: "ceo@acme.test", full_name: "Acme CEO", role: "enterprise_user" },
      { id: userPaidId, email: "paid@revos.test", full_name: "Paid Pro", role: "paid_user" },
      { id: userFreeId, email: "free@revos.test", full_name: "Free Trial", role: "free_user" },
      { id: userSuspId, email: "susp@revos.test", full_name: "Suspended User", role: "paid_user" }
    ],
    revos_profiles: [
      { id: userSuperId, role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: orgPersId, organization_type: "Personal" },
      { id: userAdminId, role: "revos_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: orgPersId, organization_type: "Personal" },
      { id: userPartnerId, role: "strategic_partner", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: orgPersId, organization_type: "Personal" },
      { id: userEntId, role: "enterprise_user", is_active: true, account_status: "active", expiration_date: "2028-12-31", terminated_at: null, org_id: orgEntId, organization_type: "Enterprise" },
      { id: userPaidId, role: "paid_user", is_active: true, account_status: "active", expiration_date: "2028-06-30", terminated_at: null, org_id: orgPersId, organization_type: "Personal" },
      { id: userFreeId, role: "free_user", is_active: true, account_status: "active", expiration_date: "2028-01-10", terminated_at: null, org_id: null, organization_type: "Personal" },
      { id: userSuspId, role: "paid_user", is_active: false, account_status: "suspended", expiration_date: null, terminated_at: null, org_id: orgPersId, organization_type: "Personal" }
    ],
    role_permissions: [
      ...SUPER_ADMIN_FUIM_PERMISSIONS.map((permission_key) => ({
        id: randomUUID(),
        role: "super_admin",
        permission_key
      })),
      { id: randomUUID(), role: "paid_user", permission_key: "fuim.track_client" },
      { id: randomUUID(), role: "free_user", permission_key: "fuim.track_client" },
      { id: randomUUID(), role: "enterprise_user", permission_key: "fuim.track_client" }
    ],
    user_entitlements: [],
    role_feature_matrix: [
      { role: "super_admin", feature_id: "PA-002", is_enabled: true },
      { role: "revos_admin", feature_id: "PA-002", is_enabled: false }
    ],
    feature_catalog: featureCatalog,
    organizations: [
      { id: orgEntId, name: "Acme Enterprise", org_type: "Enterprise", status: "active" },
      { id: orgPersId, name: "=SUM(A1:A9) Formula Org", org_type: "Personal", status: "active" }
    ],
    organization_units: [
      { id: unitRootId, organization_id: orgEntId, parent_unit_id: null, name: "Revenue Ops HQ", unit_type: "division", status: "active" }
    ],
    organization_memberships: [
      { id: "44444444-4444-4444-8444-444444444444", organization_id: orgEntId, user_id: userEntId, organizational_unit_id: unitRootId, status: "active" },
      { id: "55555555-5555-4555-8555-555555555555", organization_id: orgPersId, user_id: userPaidId, organizational_unit_id: null, status: "active" }
    ],
    feature_usage_events: [],
    fuim_daily_feature_rollups: [],
    fuim_entitlement_daily_snapshots: [],
    fuim_entitlement_change_history: [],
    revos_auth_audit_logs: []
  };

  for (const [k, v] of Object.entries(seed)) {
    tables[k] = [...v];
  }

  const tokens = {
    "tok-super": buildTestJwt({ sub: userSuperId, email: "super@revos.test" }),
    "tok-admin": buildTestJwt({ sub: userAdminId, email: "admin@revos.test" }),
    "tok-partner": buildTestJwt({ sub: userPartnerId, email: "partner@revos.test" }),
    "tok-ent": buildTestJwt({ sub: userEntId, email: "ceo@acme.test" }),
    "tok-paid": buildTestJwt({ sub: userPaidId, email: "paid@revos.test" }),
    "tok-free": buildTestJwt({ sub: userFreeId, email: "free@revos.test" }),
    "tok-susp": buildTestJwt({ sub: userSuspId, email: "susp@revos.test" })
  };

  const tokenMap = new Map<string, { id: string; email: string }>([
    [tokens["tok-super"], { id: userSuperId, email: "super@revos.test" }],
    [tokens["tok-admin"], { id: userAdminId, email: "admin@revos.test" }],
    [tokens["tok-partner"], { id: userPartnerId, email: "partner@revos.test" }],
    [tokens["tok-ent"], { id: userEntId, email: "ceo@acme.test" }],
    [tokens["tok-paid"], { id: userPaidId, email: "paid@revos.test" }],
    [tokens["tok-free"], { id: userFreeId, email: "free@revos.test" }],
    [tokens["tok-susp"], { id: userSuspId, email: "susp@revos.test" }]
  ]);

  const adminSupabase: SupabaseAdminLike = {
    auth: {
      getUser: async (token: string) => {
        if (tokenMap.has(token)) {
          return { data: { user: tokenMap.get(token)! }, error: null };
        }
        try {
          const parts = token.split(".");
          if (parts.length === 3) {
            const payload = JSON.parse(Buffer.from(parts[1], "base64").toString("utf8"));
            if (payload?.sub) {
              return { data: { user: { id: String(payload.sub), email: String(payload.email || "") } }, error: null };
            }
          }
        } catch {
          // ignore
        }
        return { data: { user: null }, error: { message: "invalid token" } };
      }
    },
    from: (table: string) => {
      const filters: Array<(r: any) => boolean> = [];
      let orderCol: string | null = null;
      let orderAsc = true;
      let limitVal: number | null = null;
      let insertRows: any[] | null = null;
      let countOnly = false;

      const exec = async () => {
        const list = tables[table] || [];
        if (insertRows) {
          const inserted = insertRows.map((row) => ({ id: row.id || randomUUID(), ...row }));
          list.push(...inserted);
          tables[table] = list;
          return { data: inserted.length === 1 ? inserted[0] : inserted, error: null };
        }
        let filtered = list.filter((row) => filters.every((fn) => fn(row)));
        if (orderCol) {
          const col = orderCol;
          filtered = [...filtered].sort((a, b) => {
            const av = a?.[col] ?? "";
            const bv = b?.[col] ?? "";
            if (av === bv) return 0;
            return (av < bv ? -1 : 1) * (orderAsc ? 1 : -1);
          });
        }
        const total = filtered.length;
        if (limitVal !== null) {
          filtered = filtered.slice(0, limitVal);
        }
        return {
          data: countOnly ? null : filtered,
          error: null,
          count: total
        };
      };

      const builder: any = {
        select: (_cols?: string, opts?: { count?: string; head?: boolean }) => {
          if (opts?.head) countOnly = true;
          return builder;
        },
        insert: (vals: any) => {
          insertRows = Array.isArray(vals) ? vals : [vals];
          return builder;
        },
        update: () => builder,
        delete: () => builder,
        eq: (col: string, val: any) => {
          filters.push((r) => r?.[col] === val);
          return builder;
        },
        neq: (col: string, val: any) => {
          filters.push((r) => r?.[col] !== val);
          return builder;
        },
        in: (col: string, vals: any[]) => {
          filters.push((r) => vals.includes(r?.[col]));
          return builder;
        },
        gte: (col: string, val: any) => {
          filters.push((r) => String(r?.[col] ?? "") >= String(val));
          return builder;
        },
        lte: (col: string, val: any) => {
          filters.push((r) => String(r?.[col] ?? "") <= String(val));
          return builder;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
          return builder;
        },
        range: () => builder,
        limit: (n: number) => {
          limitVal = n;
          return builder;
        },
        maybeSingle: async () => {
          const res = await exec();
          const arr = Array.isArray(res.data) ? res.data : res.data ? [res.data] : [];
          return { data: arr[0] ?? null, error: res.error };
        },
        then: (resolve: any, reject: any) => exec().then(resolve, reject)
      };
      return builder;
    },
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      rpcCalls.push({ fn, args });
      if (fn === "verify_revos_authorization") {
        const rp = tables.revos_profiles.find((r) => r.id === args.p_user_id);
        return { data: { authorized: rp?.role === "super_admin" && rp?.is_active !== false }, error: null };
      }
      if (fn === "record_fuim_feature_event") {
        const id = randomUUID();
        const ev = {
          id,
          event_ts: new Date().toISOString(),
          pt_date: todayPt,
          user_id: args.p_user_id,
          organization_id: args.p_organization_id ?? null,
          feature_id: args.p_feature_identifier,
          feature_key: args.p_feature_identifier,
          event_type: args.p_event_type,
          source_surface: args.p_source_surface,
          execution_status: args.p_execution_status,
          denial_reason: args.p_denial_reason ?? null,
          action_name: args.p_action_name,
          trace_id: args.p_trace_id ?? null,
          resource_id: args.p_resource_id ?? null,
          duration_ms: args.p_duration_ms ?? null,
          ai_credits_used: args.p_ai_credits_used ?? 0,
          metadata: args.p_metadata ?? {}
        };
        tables.feature_usage_events.push(ev);
        return { data: { recorded: true, event_id: id, pt_date: todayPt, feature_id: args.p_feature_identifier, event_type: args.p_event_type }, error: null };
      }
      if (fn === "get_fuim_overview") {
        return {
          data: {
            window: { start_date_pt: args.p_start_date, end_date_pt: args.p_end_date, include_internal: args.p_include_internal },
            kpis: { total_events: 42, execute_events: 15, denied_events: 2, active_users: 4, features_used: 6, catalog_features_count: 31, avg_adoption_rate_pct: 58.5 },
            daily_trend: [],
            top_features: [
              { feature_id: "PIPE-006", feature_key: "pipeline.business_case_intelligence", feature_name: "Business Case Intelligence", category: "Pipeline Engine", total_events: 18, execute_events: 10, denied_events: 0, active_users: 3, entitled_users: 5, adoption_rate_pct: 60 }
            ],
            least_used_features: [
              { feature_id: "LEAD-000", feature_key: "lead_qualification", feature_name: "Lead Qualification", category: "Lead Engine", total_events: 1, execute_events: 0, denied_events: 0, active_users: 1, entitled_users: 5, adoption_rate_pct: 20 }
            ],
            category_breakdown: [],
            recent_anomalies: []
          },
          error: null
        };
      }
      if (fn === "get_fuim_feature_analytics") {
        return {
          data: {
            start_date_pt: args.p_start_date,
            end_date_pt: args.p_end_date,
            features_count: 2,
            features: [
              { feature_id: "PIPE-006", feature_key: "pipeline.business_case_intelligence", feature_name: "=SUM(1,2) Malicious Feature", category: "Pipeline Engine", is_internal_feature: false, total_events: 18, prev_events: 10, access_count: 4, view_count: 4, execute_count: 10, export_count: 0, denied_count: 0, failed_count: 0, active_users: 3, active_orgs: 1, entitled_users: 5, adoption_rate_pct: 60, trend_delta_pct: 80, avg_duration_ms: 420, ai_credits_used: 12.5, last_used_at: new Date().toISOString() },
              { feature_id: "GTMOS-000", feature_key: "gtmos", feature_name: "GTM Operating System", category: "GTM Intelligence", is_internal_feature: false, total_events: 24, prev_events: 20, access_count: 10, view_count: 8, execute_count: 5, export_count: 1, denied_count: 0, failed_count: 0, active_users: 4, active_orgs: 2, entitled_users: 5, adoption_rate_pct: 80, trend_delta_pct: 20, avg_duration_ms: 310, ai_credits_used: 5, last_used_at: new Date().toISOString() }
            ]
          },
          error: null
        };
      }
      if (fn === "get_fuim_heatmap_matrix") {
        return {
          data: {
            start_date_pt: args.p_start_date,
            end_date_pt: args.p_end_date,
            dates: [todayPt],
            features: featureCatalog.slice(0, 2),
            cells: [{ feature_id: "PIPE-006", pt_date: todayPt, events_count: 18, unique_users: 3 }],
            hourly_pt: [{ pt_hour: 9, events_count: 10, unique_users: 2 }],
            day_of_week_pt: [{ pt_dow: 1, events_count: 18, unique_users: 3 }]
          },
          error: null
        };
      }
      if (fn === "get_fuim_account_tier_comparison") {
        return {
          data: {
            start_date_pt: args.p_start_date,
            end_date_pt: args.p_end_date,
            roles: [
              { role: "enterprise_user", is_internal: false, total_accounts: 3, matrix_enabled_features: 29, features_actually_used: 12, active_using_users: 2, total_events: 25, execute_events: 10, denied_events: 0, total_ai_credits: 12.5, account_activation_pct: 66.67, feature_breadth_pct: 41.38 }
            ],
            role_feature_matrix_usage: []
          },
          error: null
        };
      }
      if (fn === "get_fuim_org_usage_tree") {
        return {
          data: {
            start_date_pt: args.p_start_date,
            end_date_pt: args.p_end_date,
            organizations: [
              { organization_id: orgPersId, name: "=CMD|' /C calc'!A0", org_type: "Personal", status: "active", plan_code: "personal_paid", purchased_licenses: 1, active_members: 1, total_events: 12, execute_events: 3, denied_events: 0, active_using_users: 1, features_used_count: 4, total_ai_credits: 3 }
            ],
            organizational_units: args.p_org_id
              ? [{ unit_id: unitRootId, parent_unit_id: null, name: "Revenue Ops HQ", unit_type: "division", status: "active", depth_from_root: 0, direct_events: 9, subtree_events: 14, subtree_active_users: 2 }]
              : []
          },
          error: null
        };
      }
      if (fn === "get_fuim_user_leaderboard") {
        return {
          data: {
            start_date_pt: args.p_start_date,
            end_date_pt: args.p_end_date,
            users: [{ user_id: userEntId, email: "ceo@acme.test", full_name: "Acme CEO", user_role: "enterprise_user", organization_id: orgEntId, organization_name: "Acme Enterprise", org_type: "Enterprise", total_events: 20, execute_events: 9, denied_events: 0, features_used_count: 5, ai_credits_used: 12, last_active_at: new Date().toISOString() }]
          },
          error: null
        };
      }
      if (fn === "get_fuim_user_detail") {
        const exists = tables.revos_profiles.some((p) => p.id === args.p_user_id);
        return {
          data: exists
            ? { found: true, start_date_pt: args.p_start_date, end_date_pt: args.p_end_date, profile: { id: args.p_user_id, email: "ceo@acme.test", role: "enterprise_user" }, features: [], recent_events: [] }
            : { found: false },
          error: null
        };
      }
      if (fn === "get_fuim_event_ledger") {
        return {
          data: {
            start_date_pt: args.p_start_date,
            end_date_pt: args.p_end_date,
            page: args.p_page,
            page_size: args.p_page_size,
            total_count: 1,
            items: [{ id: "ev-1", event_ts: new Date().toISOString(), pt_date: todayPt, pt_hour: 9, feature_id: "PIPE-006", feature_key: "pipeline.business_case_intelligence", feature_name: "Business Case Intelligence", category: "Pipeline Engine", event_type: "EXECUTE", source_surface: "backend_edge", execution_status: "success", action_name: "+1+1 FormulaAction", user_email: "ceo@acme.test", user_role: "enterprise_user", organization_name: "Acme Enterprise", org_type: "Enterprise", is_internal_actor: false }]
          },
          error: null
        };
      }
      if (fn === "refresh_fuim_daily_rollups") {
        return { data: { status: "ok", start_date_pt: args.p_start_date, end_date_pt: args.p_end_date, rows_upserted: 5 }, error: null };
      }
      if (fn === "capture_fuim_entitlement_daily_snapshot") {
        return { data: { status: "ok", snapshot_date_pt: args.p_snapshot_date, snapshots_upserted: 31 }, error: null };
      }
      if (fn === "purge_revos_fuim_data") {
        const currentMonth = todayPt.slice(0, 7);
        const startM = String(args.p_start_date || "").slice(0, 7);
        const endM = String(args.p_end_date || "").slice(0, 7);
        const touchesCurrent = startM <= currentMonth && endM >= currentMonth;
        return {
          data: {
            dry_run: Boolean(args.p_dry_run),
            start_date_pt: args.p_start_date,
            end_date_pt: args.p_end_date,
            touches_current_month: touchesCurrent,
            today_snapshot_preserved: touchesCurrent && Array.isArray(args.p_datasets) && args.p_datasets.includes("fuim_entitlement_daily_snapshots"),
            datasets: args.p_datasets,
            counts: { feature_usage_events: 12, fuim_daily_feature_rollups: 3, fuim_entitlement_daily_snapshots: 2, fuim_entitlement_change_history: 1 },
            total_rows: 18
          },
          error: null
        };
      }
      return { data: null, error: { message: `Unhandled test RPC ${fn}` } };
    }
  };

  return {
    adminSupabase,
    tables,
    rpcCalls,
    tokens,
    ids: { orgEntId, orgPersId, unitRootId, userSuperId, userEntId, userPaidId, userFreeId }
  };
}

function makeReq(token: string | null, action: string, payload: Record<string, unknown> = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request("https://edge.revos.local/feature-usage-monitoring", {
    method: "POST",
    headers,
    body: JSON.stringify({ action, payload })
  });
}

test("WP2-1: Unauthenticated and anon-key calls fail closed with 401 across tracking & admin routes", async () => {
  const { adminSupabase } = createInMemoryFuimSupabase();
  for (const action of ["get-overview", "track-client-event", "purge-fuim-data"]) {
    const resNoAuth = await handleFeatureUsageMonitoringRequest(
      makeReq(null, action, {}),
      adminSupabase,
      "anon-public-key"
    );
    assert.equal(resNoAuth.status, 401);

    const resAnon = await handleFeatureUsageMonitoringRequest(
      makeReq("anon-public-key", action, {}),
      adminSupabase,
      "anon-public-key"
    );
    assert.equal(resAnon.status, 401);
  }
});

test("WP2-2: Non-super_admin roles (including revos_admin & strategic_partner) get 403 on PA-002 admin endpoints", async () => {
  const { adminSupabase, ids, tokens } = createInMemoryFuimSupabase();
  for (const tokKey of ["tok-admin", "tok-partner", "tok-ent", "tok-paid", "tok-free"] as const) {
    for (const action of ["get-overview", "get-feature-analytics", "export-fuim-report", "reconcile-rollups", "preview-purge-fuim-data"]) {
      const res = await handleFeatureUsageMonitoringRequest(
        makeReq(tokens[tokKey], action, { start_date: "2026-12-01", end_date: "2026-12-15", datasets: ["feature_usage_events"] }),
        adminSupabase,
        "anon-key"
      );
      assert.equal(res.status, 403, `Expected 403 for ${tokKey} on ${action}`);
    }
  }

  // Also reject scope_mode override even for super_admin
  const scopeRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-super"], "get-overview", { scope_mode: "tenant", organization_id: ids.orgEntId }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(scopeRes.status, 403);
});

test("WP2-3: track-client-event allows active authenticated users, derives identity server-side, blocks spoofing/EXECUTE/rate-flood, and deduplicates", async () => {
  const { adminSupabase, tables, ids, tokens } = createInMemoryFuimSupabase();

  // 1. Active paid_user tracks ACCESS on PIPE-006 (success)
  const okRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-paid"], "track-client-event", {
      feature_id: "PIPE-006",
      event_type: "ACCESS",
      action_name: "open_business_case_tab",
      resource_id: "opp-123"
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.data.recorded_count, 1);
  assert.equal(tables.feature_usage_events.length, 1);
  assert.equal(tables.feature_usage_events[0].user_id, ids.userPaidId);
  assert.equal(tables.feature_usage_events[0].source_surface, "client_verified");

  // 2. Duplicate within 30s dedup window is cleanly deduplicated (recorded_count = 0, deduplicated_count = 1)
  const dupRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-paid"], "track-client-event", {
      feature_id: "PIPE-006",
      event_type: "ACCESS",
      action_name: "open_business_case_tab",
      resource_id: "opp-123"
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(dupRes.status, 200);
  const dupJson = await dupRes.json();
  assert.equal(dupJson.data.recorded_count, 0);
  assert.equal(dupJson.data.deduplicated_count, 1);

  // 3. Suspended user gets 403
  const suspRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-susp"], "track-client-event", { feature_id: "GTMOS-000", event_type: "VIEW" }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(suspRes.status, 403);

  // 4. Forged user_id spoofing returns 403
  const spoofRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-free"], "track-client-event", {
      user_id: ids.userEntId,
      feature_id: "GTMOS-000",
      event_type: "VIEW"
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(spoofRes.status, 403);

  // 5. Client cannot forge EXECUTE event type (400) or unknown feature_id (400)
  const execRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-paid"], "track-client-event", { feature_id: "GTMOS-000", event_type: "EXECUTE" }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(execRes.status, 400);

  const badFeatRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-paid"], "track-client-event", { feature_id: "NON-EXISTENT-999", event_type: "VIEW" }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(badFeatRes.status, 400);

  // 6. Anti-flood rate limit (>60/min) returns 429
  for (let i = 0; i < FUIM_CLIENT_MAX_EVENTS_PER_MINUTE; i++) {
    tables.feature_usage_events.push({
      id: randomUUID(),
      user_id: ids.userFreeId,
      feature_id: "GTMOS-000",
      event_type: "VIEW",
      action_name: `flood_${i}`,
      resource_id: `r_${i}`,
      event_ts: new Date().toISOString()
    });
  }
  const floodRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-free"], "track-client-event", {
      feature_id: "GTMOS-000",
      event_type: "VIEW",
      action_name: "new_action_61",
      resource_id: "r_61"
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(floodRes.status, 429);
});

test("WP2-4: Super Admin analytics endpoints forward PT windows, include_internal flag, PIPE-006, and UOAMS org drill-down", async () => {
  const { adminSupabase, rpcCalls, ids, tokens } = createInMemoryFuimSupabase();

  const metaRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-super"], "get-filter-metadata", { organization_id: ids.orgEntId }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(metaRes.status, 200);
  const metaJson = await metaRes.json();
  assert.ok(metaJson.data.features.some((f: any) => f.id === "PIPE-006"));
  assert.equal(metaJson.data.organizational_units.length, 1);

  const overviewRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-super"], "get-overview", {
      date_range: "custom",
      start_date: "2026-12-01",
      end_date: "2026-12-20",
      include_internal: false
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(overviewRes.status, 200);
  const ovCall = rpcCalls.find((c) => c.fn === "get_fuim_overview");
  assert.equal(ovCall?.args.p_start_date, "2026-12-01");
  assert.equal(ovCall?.args.p_end_date, "2026-12-20");
  assert.equal(ovCall?.args.p_include_internal, false);

  for (const [action, extra] of [
    ["get-feature-analytics", { include_internal: true }],
    ["get-heatmap-matrix", {}],
    ["get-account-tier-analytics", {}],
    ["get-organization-analytics", { organization_id: ids.orgEntId }],
    ["get-user-analytics", { search: "acme" }],
    ["get-user-detail", { user_id: ids.userEntId }],
    ["list-audit-events", { page: 1, page_size: 25 }],
    ["reconcile-rollups", {}]
  ] as Array<[string, Record<string, unknown>]>) {
    const r = await handleFeatureUsageMonitoringRequest(
      makeReq(tokens["tok-super"], action, extra),
      adminSupabase,
      "anon-key"
    );
    assert.equal(r.status, 200, `Expected 200 for ${action}`);
  }

  // Unknown user_id returns 404 on get-user-detail, invalid UUID returns 400
  const badUuid = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-super"], "get-user-detail", { user_id: "not-a-uuid" }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(badUuid.status, 400);

  const missingUser = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-super"], "get-user-detail", { user_id: "99999999-9999-4999-8999-999999999999" }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(missingUser.status, 404);
});

test("WP2-5: export-fuim-report neutralizes CSV formula injection across feature & org exports", async () => {
  const { adminSupabase, tokens } = createInMemoryFuimSupabase();
  assert.equal(escapeCsvCell("=SUM(1,2)"), `"'=SUM(1,2)"`);
  assert.equal(escapeCsvCell("=A1"), "'=A1");

  const featCsvRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-super"], "export-fuim-report", { dataset: "feature_analytics", format: "csv" }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(featCsvRes.status, 200);
  const featCsvJson = await featCsvRes.json();
  assert.ok(String(featCsvJson.data.content).includes("'=SUM(1,2) Malicious Feature"));

  const orgCsvRes = await handleFeatureUsageMonitoringRequest(
    makeReq(tokens["tok-super"], "export-fuim-report", { dataset: "organizations", format: "csv" }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(orgCsvRes.status, 200);
  const orgCsvJson = await orgCsvRes.json();
  assert.ok(String(orgCsvJson.data.content).includes("'=CMD"));
});

test("WP2-6: purge-fuim-data strictly enforces fresh password re-auth, allowlist, DELETE confirmation & current PT month ack", async () => {
  const { adminSupabase, ids } = createInMemoryFuimSupabase();
  const nowSec = Math.floor(Date.now() / 1000);
  const todayPt = getPtTodayDateStr();

  const freshPassJwt = buildTestJwt({
    sub: ids.userSuperId,
    email: "super@revos.test",
    iat: nowSec - 10,
    amr: [{ method: "password", timestamp: nowSec - 10 }]
  });
  const stalePassJwt = buildTestJwt({
    sub: ids.userSuperId,
    email: "super@revos.test",
    iat: nowSec - 600,
    amr: [{ method: "password", timestamp: nowSec - 600 }]
  });
  const oauthJwt = buildTestJwt({
    sub: ids.userSuperId,
    email: "super@revos.test",
    iat: nowSec - 5,
    amr: [{ method: "oauth", timestamp: nowSec - 5 }]
  });

  // 1. Stale or OAuth JWT rejected with 403 FUIM_REAUTH_REQUIRED
  const staleRes = await handleFeatureUsageMonitoringRequest(
    makeReq(stalePassJwt, "purge-fuim-data", {
      start_date: "2026-10-01",
      end_date: "2026-10-31",
      datasets: ["feature_usage_events"],
      confirmation_text: "DELETE"
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(staleRes.status, 403);

  const oauthRes = await handleFeatureUsageMonitoringRequest(
    makeReq(oauthJwt, "purge-fuim-data", {
      start_date: "2026-10-01",
      end_date: "2026-10-31",
      datasets: ["feature_usage_events"],
      confirmation_text: "DELETE"
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(oauthRes.status, 403);

  // 2. Protected tables rejected (400)
  const protectedRes = await handleFeatureUsageMonitoringRequest(
    makeReq(freshPassJwt, "purge-fuim-data", {
      start_date: "2026-10-01",
      end_date: "2026-10-31",
      datasets: ["revos_auth_audit_logs"],
      confirmation_text: "DELETE"
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(protectedRes.status, 400);

  // 3. Current PT month requires explicit acknowledge_current_month
  const missingAckRes = await handleFeatureUsageMonitoringRequest(
    makeReq(freshPassJwt, "purge-fuim-data", {
      start_date: `${todayPt.slice(0, 7)}-01`,
      end_date: todayPt,
      datasets: [...ALLOWED_FUIM_PURGE_DATASETS],
      confirmation_text: "DELETE",
      acknowledge_current_month: false
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(missingAckRes.status, 400);

  // 4. Valid fresh password re-auth + acknowledgment succeeds
  const purgeOkRes = await handleFeatureUsageMonitoringRequest(
    makeReq(freshPassJwt, "purge-fuim-data", {
      start_date: `${todayPt.slice(0, 7)}-01`,
      end_date: todayPt,
      datasets: [...ALLOWED_FUIM_PURGE_DATASETS],
      confirmation_text: "DELETE",
      acknowledge_current_month: true
    }),
    adminSupabase,
    "anon-key"
  );
  assert.equal(purgeOkRes.status, 200);
  const purgeJson = await purgeOkRes.json();
  assert.equal(purgeJson.data.today_snapshot_preserved, true);
  assert.equal(purgeJson.data.total_rows, 18);
});

test("WP2-7: Standalone feature-usage-monitoring bundle & PT date window sanity checks", () => {
  const bundlePath = path.resolve(
    process.cwd(),
    "supabase/functions/feature-usage-monitoring/index.ts"
  );
  assert.equal(fs.existsSync(bundlePath), true);
  const content = fs.readFileSync(bundlePath, "utf8");
  assert.doesNotMatch(content, /from\s+["']\.\.?\//, "Bundled Edge Function must have zero relative imports");
  assert.match(content, /handleFeatureUsageMonitoringRequest/);
  assert.match(content, /purge_revos_fuim_data/);

  const customWin = resolveFuimDateWindow({
    date_range: "custom",
    start_date: "2026-12-20",
    end_date: "2026-12-10"
  });
  assert.equal(customWin.startDatePt, "2026-12-10");
  assert.equal(customWin.endDatePt, "2026-12-20");
  assert.equal(customWin.daysInWindow, 11);
});
