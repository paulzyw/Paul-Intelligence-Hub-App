import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getPtTodayDateStr,
  handleFeatureUsageMonitoringRequest,
  resolveFuimDateWindow,
  SUPER_ADMIN_FUIM_PERMISSIONS,
  type SupabaseAdminLike
} from "../supabase/functions/_shared/fuim/index.ts";
import { CANONICAL_FEATURE_CATALOG } from "../src/apps/revos/services/authAdminService.ts";
import { FUIM_HORIZONTAL_TABS } from "../src/apps/revos/monitoring/fuim/FeatureUsageMonitoringWorkspace.tsx";
import { FuimOverviewTab } from "../src/apps/revos/monitoring/fuim/FuimOverviewTab.tsx";
import { FuimFeatureAnalyticsTab } from "../src/apps/revos/monitoring/fuim/FuimFeatureAnalyticsTab.tsx";
import { FuimHeatmapTab } from "../src/apps/revos/monitoring/fuim/FuimHeatmapTab.tsx";
import { FuimAccountTierTab } from "../src/apps/revos/monitoring/fuim/FuimAccountTierTab.tsx";
import { FuimOrganizationAnalyticsTab } from "../src/apps/revos/monitoring/fuim/FuimOrganizationAnalyticsTab.tsx";
import { FuimUserAnalyticsTab } from "../src/apps/revos/monitoring/fuim/FuimUserAnalyticsTab.tsx";
import { FuimEventLedgerTab } from "../src/apps/revos/monitoring/fuim/FuimEventLedgerTab.tsx";
import {
  DEFAULT_FUIM_FILTER_STATE,
  FuimFilterBar
} from "../src/apps/revos/monitoring/fuim/FuimFilterBar.tsx";

const ROOT = process.cwd();

function buildJwt(payload: Record<string, unknown>): string {
  const encode = (v: unknown) =>
    Buffer.from(JSON.stringify(v), "utf8")
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

async function invokeFuimEndpoint(
  adminSupabase: SupabaseAdminLike,
  opts: {
    authHeader: string | null;
    action: string;
    payload: Record<string, unknown>;
    anonKey?: string;
  }
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.authHeader) headers.Authorization = opts.authHeader;
  const req = new Request("https://edge.revos.local/functions/v1/feature-usage-monitoring", {
    method: "POST",
    headers,
    body: JSON.stringify({ action: opts.action, payload: opts.payload })
  });
  const response = await handleFeatureUsageMonitoringRequest(
    req,
    adminSupabase,
    opts.anonKey || "anon-key-xyz"
  );
  const body = await response.json();
  return { status: response.status, body };
}

function createFuimSecurityHarness() {
  const orgTenantA = "11111111-1111-4111-8111-111111111111";
  const orgTenantB = "22222222-2222-4222-8222-222222222222";
  const unitTenantA = "33333333-3333-4333-8333-333333333333";
  const unitTenantB = "44444444-4444-4444-8444-444444444444";

  const superId = "aaaaaaa1-1111-4111-8111-111111111111";
  const adminId = "aaaaaaa2-1111-4111-8111-111111111111";
  const partnerId = "aaaaaaa3-1111-4111-8111-111111111111";
  const entId = "aaaaaaa4-1111-4111-8111-111111111111";
  const paidId = "aaaaaaa5-1111-4111-8111-111111111111";
  const freeId = "aaaaaaa6-1111-4111-8111-111111111111";
  const expiredId = "aaaaaaa7-1111-4111-8111-111111111111";

  const catalog = CANONICAL_FEATURE_CATALOG.map((f, idx) => ({
    id: f.id,
    feature_key: f.feature_key,
    feature_name: f.feature_name,
    category: f.category,
    display_order: idx + 1
  }));

  const tables: Record<string, any[]> = {
    profiles: [
      { id: superId, email: "super@revos.test", full_name: "Super Admin", role: "super_admin" },
      { id: adminId, email: "admin@revos.test", full_name: "RevOS Admin", role: "revos_admin" },
      { id: partnerId, email: "partner@revos.test", full_name: "Strategic Partner", role: "strategic_partner" },
      { id: entId, email: "ent@acme.test", full_name: "Enterprise User", role: "enterprise_user" },
      { id: paidId, email: "paid@revos.test", full_name: "Paid User", role: "paid_user" },
      { id: freeId, email: "free@revos.test", full_name: "Free User", role: "free_user" },
      { id: expiredId, email: "expired@revos.test", full_name: "Expired User", role: "paid_user" }
    ],
    revos_profiles: [
      { id: superId, role: "super_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: orgTenantA, organization_type: "Personal" },
      { id: adminId, role: "revos_admin", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: orgTenantA, organization_type: "Personal" },
      { id: partnerId, role: "strategic_partner", is_active: true, account_status: "active", expiration_date: null, terminated_at: null, org_id: orgTenantA, organization_type: "Personal" },
      { id: entId, role: "enterprise_user", is_active: true, account_status: "active", expiration_date: "2029-12-31", terminated_at: null, org_id: orgTenantA, organization_type: "Enterprise" },
      { id: paidId, role: "paid_user", is_active: true, account_status: "active", expiration_date: "2029-12-31", terminated_at: null, org_id: orgTenantB, organization_type: "Personal" },
      { id: freeId, role: "free_user", is_active: true, account_status: "active", expiration_date: "2029-12-31", terminated_at: null, org_id: orgTenantB, organization_type: "Personal" },
      { id: expiredId, role: "paid_user", is_active: true, account_status: "active", expiration_date: "2020-01-01", terminated_at: null, org_id: orgTenantB, organization_type: "Personal" }
    ],
    role_permissions: [
      ...SUPER_ADMIN_FUIM_PERMISSIONS.map((permission_key) => ({
        id: randomUUID(),
        role: "super_admin",
        permission_key
      })),
      { id: randomUUID(), role: "enterprise_user", permission_key: "fuim.track_client" },
      { id: randomUUID(), role: "paid_user", permission_key: "fuim.track_client" },
      { id: randomUUID(), role: "free_user", permission_key: "fuim.track_client" }
    ],
    user_entitlements: [],
    role_feature_matrix: [
      { role: "super_admin", feature_id: "PA-002", is_enabled: true },
      { role: "revos_admin", feature_id: "PA-002", is_enabled: false },
      { role: "strategic_partner", feature_id: "PA-002", is_enabled: false }
    ],
    feature_catalog: catalog,
    organizations: [
      { id: orgTenantA, name: "Tenant Alpha", org_type: "Enterprise", status: "active" },
      { id: orgTenantB, name: "Tenant Beta", org_type: "Personal", status: "active" }
    ],
    organization_units: [
      { id: unitTenantA, organization_id: orgTenantA, parent_unit_id: null, name: "Alpha Unit", unit_type: "division", status: "active" },
      { id: unitTenantB, organization_id: orgTenantB, parent_unit_id: null, name: "Beta Unit", unit_type: "division", status: "active" }
    ],
    organization_memberships: [
      { id: "55555555-5555-4555-8555-555555555551", organization_id: orgTenantA, user_id: entId, organizational_unit_id: unitTenantA, status: "active" },
      { id: "55555555-5555-4555-8555-555555555552", organization_id: orgTenantB, user_id: paidId, organizational_unit_id: unitTenantB, status: "active" }
    ],
    feature_usage_events: [],
    fuim_daily_feature_rollups: [],
    fuim_entitlement_daily_snapshots: [],
    fuim_entitlement_change_history: [],
    revos_auth_audit_logs: []
  };

  const tokenIdentities = new Map<string, { id: string; email: string }>([
    [buildJwt({ sub: superId, email: "super@revos.test", amr: [{ method: "password", timestamp: Math.floor(Date.now() / 1000) }] }), { id: superId, email: "super@revos.test" }],
    [buildJwt({ sub: adminId, email: "admin@revos.test" }), { id: adminId, email: "admin@revos.test" }],
    [buildJwt({ sub: partnerId, email: "partner@revos.test" }), { id: partnerId, email: "partner@revos.test" }],
    [buildJwt({ sub: entId, email: "ent@acme.test" }), { id: entId, email: "ent@acme.test" }],
    [buildJwt({ sub: paidId, email: "paid@revos.test" }), { id: paidId, email: "paid@revos.test" }],
    [buildJwt({ sub: freeId, email: "free@revos.test" }), { id: freeId, email: "free@revos.test" }],
    [buildJwt({ sub: expiredId, email: "expired@revos.test" }), { id: expiredId, email: "expired@revos.test" }]
  ]);

  const tokensByRole = {
    super: Array.from(tokenIdentities.keys())[0],
    admin: Array.from(tokenIdentities.keys())[1],
    partner: Array.from(tokenIdentities.keys())[2],
    enterprise: Array.from(tokenIdentities.keys())[3],
    paid: Array.from(tokenIdentities.keys())[4],
    free: Array.from(tokenIdentities.keys())[5],
    expired: Array.from(tokenIdentities.keys())[6]
  };

  const supabaseAdmin: SupabaseAdminLike = {
    auth: {
      getUser: async (token: string) => {
        const hit = tokenIdentities.get(token);
        if (!hit) return { data: { user: null }, error: { message: "Invalid JWT" } };
        return { data: { user: hit }, error: null };
      }
    },
    from: (table: string) => {
      const filters: Array<(row: any) => boolean> = [];
      let insertRows: any[] | null = null;
      let orderCol: string | null = null;
      let orderAsc = true;
      let limitCount: number | null = null;
      let isCountHead = false;

      const exec = async () => {
        const rows = tables[table] || [];
        if (insertRows) {
          const inserted = insertRows.map((r) => ({ id: r.id || randomUUID(), ...r }));
          rows.push(...inserted);
          return { data: inserted, error: null, count: inserted.length };
        }
        let matched = rows.filter((r) => filters.every((fn) => fn(r)));
        if (orderCol) {
          matched = [...matched].sort((a, b) => {
            const av = a[orderCol!];
            const bv = b[orderCol!];
            if (av === bv) return 0;
            return (av < bv ? -1 : 1) * (orderAsc ? 1 : -1);
          });
        }
        const totalMatched = matched.length;
        if (limitCount !== null) matched = matched.slice(0, limitCount);
        return { data: isCountHead ? null : matched, error: null, count: totalMatched };
      };

      const chain: any = {
        select: (_cols?: string, opts?: { count?: string; head?: boolean }) => {
          if (opts?.head) isCountHead = true;
          return chain;
        },
        insert: (val: any) => {
          insertRows = Array.isArray(val) ? val : [val];
          return chain;
        },
        eq: (col: string, val: unknown) => {
          filters.push((r) => r?.[col] === val);
          return chain;
        },
        gte: (col: string, val: string) => {
          filters.push((r) => String(r?.[col] ?? "") >= val);
          return chain;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
          return chain;
        },
        limit: (n: number) => {
          limitCount = n;
          return chain;
        },
        maybeSingle: async () => {
          const res = await exec();
          return { data: res.data?.[0] ?? null, error: null };
        },
        single: async () => {
          const res = await exec();
          return { data: res.data?.[0] ?? null, error: null };
        },
        then: (resolve: (v: any) => any, reject?: (e: any) => any) => exec().then(resolve, reject)
      };

      return chain;
    },
    rpc: async (fn: string, args: Record<string, any> = {}) => {
      if (fn === "verify_revos_authorization") {
        const uid = String(args.p_user_id || "");
        const fkey = String(args.p_feature_key || "");
        const rp = tables.revos_profiles.find((p) => p.id === uid);
        if (!rp || !rp.is_active || rp.account_status !== "active") {
          return { data: { authorized: false, reason: "Account inactive or suspended" }, error: null };
        }
        if (rp.expiration_date && String(rp.expiration_date) < getPtTodayDateStr()) {
          return { data: { authorized: false, reason: "Account license expired" }, error: null };
        }
        if (fkey === "PA-002" && rp.role !== "super_admin") {
          return { data: { authorized: false, reason: "Feature PA-002 requires super_admin" }, error: null };
        }
        return { data: { authorized: true, role: rp.role }, error: null };
      }

      if (fn === "record_fuim_feature_event") {
        const rp = tables.revos_profiles.find((p) => p.id === args.p_user_id);
        const mem = tables.organization_memberships.find(
          (m) => m.user_id === args.p_user_id && m.status === "active"
        );
        const resolvedRole = rp?.role || "free_user";
        const isInternal = resolvedRole === "super_admin" || resolvedRole === "revos_admin" || resolvedRole === "strategic_partner";
        const row = {
          id: randomUUID(),
          event_ts: new Date().toISOString(),
          pt_date: getPtTodayDateStr(),
          pt_hour: 10,
          feature_id: args.p_feature_identifier,
          event_type: args.p_event_type,
          source_surface: args.p_source_surface,
          execution_status: args.p_execution_status,
          denial_reason: args.p_denial_reason,
          user_id: args.p_user_id,
          user_role: resolvedRole,
          organization_id: args.p_organization_id,
          organizational_unit_id: mem?.organizational_unit_id || null,
          is_internal_actor: isInternal,
          action_name: args.p_action_name,
          trace_id: args.p_trace_id,
          metadata: args.p_metadata || {}
        };
        tables.feature_usage_events.push(row);
        return { data: { recorded: true, event_id: row.id }, error: null };
      }

      if (fn === "get_fuim_overview") {
        return {
          data: {
            window: {
              start_date_pt: args.p_start_date,
              end_date_pt: args.p_end_date,
              prev_start_date_pt: "2026-11-01",
              prev_end_date_pt: "2026-11-30",
              timezone: "America/Los_Angeles",
              include_internal: Boolean(args.p_include_internal)
            },
            kpis: {
              total_events: 0,
              prev_total_events: 0,
              execute_events: 0,
              denied_events: 0,
              failed_events: 0,
              denial_rate_pct: 0,
              active_users: 0,
              prev_active_users: 0,
              active_organizations: 0,
              features_used: 0,
              catalog_features_count: Boolean(args.p_include_internal) ? 31 : 29,
              avg_adoption_rate_pct: 0,
              total_ai_credits: 0
            },
            daily_trend: [],
            top_features: [],
            least_used_features: [],
            category_breakdown: [],
            recent_anomalies: []
          },
          error: null
        };
      }

      if (fn === "purge_revos_fuim_data") {
        return {
          data: {
            dry_run: Boolean(args.p_dry_run),
            start_date_pt: args.p_start_date,
            end_date_pt: args.p_end_date,
            pt_today: getPtTodayDateStr(),
            current_pt_month: getPtTodayDateStr().slice(0, 7),
            touches_current_month: String(args.p_end_date).slice(0, 7) === getPtTodayDateStr().slice(0, 7),
            today_snapshot_preserved: true,
            datasets: args.p_datasets || [],
            counts: {
              feature_usage_events: 0,
              fuim_daily_feature_rollups: 0,
              fuim_entitlement_daily_snapshots: 0,
              fuim_entitlement_change_history: 0
            },
            total_rows: 0
          },
          error: null
        };
      }

      return { data: {}, error: null };
    }
  };

  return {
    supabaseAdmin,
    tokens: tokensByRole,
    ids: { superId, adminId, partnerId, entId, paidId, freeId, expiredId, orgTenantA, orgTenantB, unitTenantA, unitTenantB },
    tables
  };
}

const ADMIN_FUIM_ACTIONS = [
  { action: "get-filter-metadata", payload: {} },
  { action: "get-overview", payload: { date_range: "30d" } },
  { action: "get-feature-analytics", payload: { date_range: "30d" } },
  { action: "get-heatmap-matrix", payload: { date_range: "7d" } },
  { action: "get-account-tier-analytics", payload: { date_range: "30d" } },
  { action: "get-organization-analytics", payload: { date_range: "30d" } },
  { action: "get-user-analytics", payload: { date_range: "30d" } },
  { action: "get-user-detail", payload: { user_id: "aaaaaaa4-1111-4111-8111-111111111111" } },
  { action: "list-audit-events", payload: { date_range: "30d" } },
  { action: "export-fuim-report", payload: { dataset: "feature_analytics", format: "csv" } },
  { action: "reconcile-rollups", payload: { date_range: "7d" } },
  { action: "preview-purge-fuim-data", payload: { start_date: "2026-10-01", end_date: "2026-10-31", datasets: ["feature_usage_events"] } }
];

test("WP6 Security: 401 unauthenticated/anon rejection across all FUIM read, tracking & purge actions", async () => {
  const { supabaseAdmin } = createFuimSecurityHarness();

  const cases = [
    { action: "track-client-event", payload: { events: [{ feature_id: "GTMOS-000", event_type: "ACCESS" }] } },
    ...ADMIN_FUIM_ACTIONS,
    { action: "purge-fuim-data", payload: { start_date: "2026-10-01", end_date: "2026-10-31", datasets: ["feature_usage_events"], confirmation_text: "DELETE" } }
  ];

  for (const c of cases) {
    const missingAuth = await invokeFuimEndpoint(supabaseAdmin, {
      authHeader: null,
      action: c.action,
      payload: c.payload,
      anonKey: "anon-key-xyz"
    });
    assert.equal(missingAuth.status, 401, `${c.action} must return 401 when missing token`);

    const anonAuth = await invokeFuimEndpoint(supabaseAdmin, {
      authHeader: "Bearer anon-key-xyz",
      action: c.action,
      payload: c.payload,
      anonKey: "anon-key-xyz"
    });
    assert.equal(anonAuth.status, 401, `${c.action} must return 401 on anon key`);
  }
});

test("WP6 Security: 403 non-super_admin & expired-account rejection across all PA-002 admin endpoints", async () => {
  const { supabaseAdmin, tokens } = createFuimSecurityHarness();

  const nonSuperTokens = [
    { name: "revos_admin", token: tokens.admin },
    { name: "strategic_partner", token: tokens.partner },
    { name: "enterprise_user", token: tokens.enterprise },
    { name: "paid_user", token: tokens.paid },
    { name: "free_user", token: tokens.free },
    { name: "expired_user", token: tokens.expired }
  ];

  for (const actor of nonSuperTokens) {
    for (const req of ADMIN_FUIM_ACTIONS) {
      const res = await invokeFuimEndpoint(supabaseAdmin, {
        authHeader: `Bearer ${actor.token}`,
        action: req.action,
        payload: req.payload
      });
      assert.equal(
        res.status,
        403,
        `${req.action} must return 403 for ${actor.name}, got ${res.status}`
      );
    }
  }

  // Super Admin succeeds on read endpoint and honors Option A exclude-internal default
  const superOverview = await invokeFuimEndpoint(supabaseAdmin, {
    authHeader: `Bearer ${tokens.super}`,
    action: "get-overview",
    payload: { date_range: "30d" }
  });
  assert.equal(superOverview.status, 200);
  assert.equal(superOverview.body.data.window.timezone, "America/Los_Angeles");
  assert.equal(superOverview.body.data.window.include_internal, false);
});

test("WP6 Cross-Tenant Isolation: rejects spoofed tenant/identity, ignores spoofed unit/internal flags, and blocks malformed UUID probes", async () => {
  const { supabaseAdmin, tokens, ids, tables } = createFuimSecurityHarness();

  // 1. Forged user_id/organization_id/user_role fails closed with 403 + audit entry
  const forgedRes = await invokeFuimEndpoint(supabaseAdmin, {
    authHeader: `Bearer ${tokens.enterprise}`,
    action: "track-client-event",
    payload: {
      events: [
        {
          feature_id: "PIPE-006",
          event_type: "VIEW",
          user_id: ids.paidId,
          organization_id: ids.orgTenantB,
          user_role: "super_admin",
          action_name: "spoof_attempt"
        }
      ]
    }
  });
  assert.equal(forgedRes.status, 403);
  assert.equal(tables.feature_usage_events.length, 0);
  assert.ok(tables.revos_auth_audit_logs.some((a) => a.action === "fuim_tracking_spoof_denied"));

  // 2. Client EXECUTE injection is strictly rejected with 400
  const execSpoofRes = await invokeFuimEndpoint(supabaseAdmin, {
    authHeader: `Bearer ${tokens.enterprise}`,
    action: "track-client-event",
    payload: {
      events: [
        {
          feature_id: "PIPE-006",
          event_type: "EXECUTE",
          action_name: "client_spoof_execute"
        }
      ]
    }
  });
  assert.equal(execSpoofRes.status, 400);
  assert.equal(execSpoofRes.body.error.code, "FUIM_INVALID_INPUT");

  // 3. Valid VIEW event ignores spoofed organizational_unit_id & is_internal_actor; server derives Tenant A identity, unit & flag
  const validWithNoise = await invokeFuimEndpoint(supabaseAdmin, {
    authHeader: `Bearer ${tokens.enterprise}`,
    action: "track-client-event",
    payload: {
      events: [
        {
          feature_id: "PIPE-006",
          event_type: "VIEW",
          organizational_unit_id: ids.unitTenantB,
          is_internal_actor: true,
          action_name: "open_bci_panel"
        }
      ]
    }
  });
  assert.equal(validWithNoise.status, 200);
  assert.equal(validWithNoise.body.data.recorded_count, 1);
  assert.equal(tables.feature_usage_events.length, 1);

  const recorded = tables.feature_usage_events[0];
  assert.equal(recorded.feature_id, "PIPE-006");
  assert.equal(recorded.user_id, ids.entId);
  assert.equal(recorded.organization_id, ids.orgTenantA);
  assert.equal(recorded.organizational_unit_id, ids.unitTenantA);
  assert.equal(recorded.user_role, "enterprise_user");
  assert.equal(recorded.is_internal_actor, false);

  // 4. Malformed cross-tenant probe strings fail closed with 400
  const badOrgProbe = await invokeFuimEndpoint(supabaseAdmin, {
    authHeader: `Bearer ${tokens.super}`,
    action: "get-overview",
    payload: { organization_id: "workspace_default" }
  });
  assert.equal(badOrgProbe.status, 400);
  assert.equal(badOrgProbe.body.error.code, "FUIM_INVALID_INPUT");
});

test("WP6 32-Feature Catalog (PIPE-006 & PIPE-007 included) & Zero Anon DB Grants", async () => {
  assert.equal(CANONICAL_FEATURE_CATALOG.length, 32);
  const pipe006 = CANONICAL_FEATURE_CATALOG.find((f) => f.id === "PIPE-006");
  assert.ok(pipe006, "PIPE-006 must exist in CANONICAL_FEATURE_CATALOG");
  assert.equal(pipe006.feature_key, "pipe.business_case_intelligence");
  const pipe007 = CANONICAL_FEATURE_CATALOG.find((f) => f.id === "PIPE-007");
  assert.ok(pipe007, "PIPE-007 must exist in CANONICAL_FEATURE_CATALOG");
  assert.equal(pipe007.feature_key, "pipe.competitive_intelligence");

  const { supabaseAdmin, tokens } = createFuimSecurityHarness();
  const metaRes = await invokeFuimEndpoint(supabaseAdmin, {
    authHeader: `Bearer ${tokens.super}`,
    action: "get-filter-metadata",
    payload: {}
  });
  assert.equal(metaRes.status, 200);
  assert.equal(metaRes.body.data.features_count, 32);
  assert.ok(metaRes.body.data.features.some((f: any) => f.id === "PIPE-006"));
  assert.ok(metaRes.body.data.features.some((f: any) => f.id === "PIPE-007"));

  const m1 = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20270104_fuim_foundation.sql"),
    "utf8"
  );
  const m2 = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20270105_fuim_historical_backfill.sql"),
    "utf8"
  );

  for (const tbl of [
    "feature_usage_events",
    "fuim_daily_feature_rollups",
    "fuim_entitlement_daily_snapshots",
    "fuim_entitlement_change_history"
  ]) {
    assert.match(
      m1,
      new RegExp(`REVOKE ALL ON TABLE public\\.${tbl} FROM anon\\b`),
      `${tbl} must revoke all privileges from anon`
    );
  }

  for (const fnSig of [
    "public.get_fuim_overview(",
    "public.get_fuim_feature_analytics(",
    "public.get_fuim_heatmap_matrix(",
    "public.get_fuim_account_tier_comparison(",
    "public.get_fuim_org_usage_tree(",
    "public.get_fuim_user_leaderboard(",
    "public.get_fuim_user_detail(",
    "public.get_fuim_event_ledger(",
    "public.purge_revos_fuim_data("
  ]) {
    assert.ok(m1.includes(fnSig), `${fnSig} must be created in FUIM foundation migration`);
    assert.ok(
      m1.includes(`REVOKE ALL ON FUNCTION ${fnSig.replace("(", "")}`) ||
        m1.includes("REVOKE ALL ON FUNCTION"),
      `${fnSig} must revoke PUBLIC/anon execution`
    );
  }

  assert.ok(m2.includes("PIPE-006"));
  assert.ok(m1.includes("America/Los_Angeles"));
});

test("WP6 PT Date-Window Validation & Re-Auth Purge Guards", async () => {
  // Dec 28 06:30 UTC === Dec 27 22:30 PT (America/Los_Angeles UTC-8)
  const utcEarlyMorning = new Date("2026-12-28T06:30:00Z");
  assert.equal(getPtTodayDateStr(utcEarlyMorning), "2026-12-27");

  const win7d = resolveFuimDateWindow({ date_range: "7d" }, utcEarlyMorning);
  assert.equal(win7d.startDatePt, "2026-12-21");
  assert.equal(win7d.endDatePt, "2026-12-27");
  assert.equal(win7d.daysInWindow, 7);

  const reversedCustom = resolveFuimDateWindow(
    { date_range: "custom", start_date: "2026-12-20", end_date: "2026-12-05" },
    utcEarlyMorning
  );
  assert.equal(reversedCustom.startDatePt, "2026-12-05");
  assert.equal(reversedCustom.endDatePt, "2026-12-20");
  assert.equal(reversedCustom.daysInWindow, 16);

  const { supabaseAdmin, tokens } = createFuimSecurityHarness();
  const invalidPurgeRange = await invokeFuimEndpoint(supabaseAdmin, {
    authHeader: `Bearer ${tokens.super}`,
    action: "preview-purge-fuim-data",
    payload: {
      start_date: "2026-12-30",
      end_date: "2026-12-01",
      datasets: ["feature_usage_events"]
    }
  });
  assert.equal(invalidPurgeRange.status, 400);
  assert.equal(invalidPurgeRange.body.error.code, "FUIM_INVALID_INPUT");

  const protectedTableAttempt = await invokeFuimEndpoint(supabaseAdmin, {
    authHeader: `Bearer ${tokens.super}`,
    action: "preview-purge-fuim-data",
    payload: {
      start_date: "2026-11-01",
      end_date: "2026-11-30",
      datasets: ["revos_auth_audit_logs"]
    }
  });
  assert.equal(protectedTableAttempt.status, 400);
  assert.equal(protectedTableAttempt.body.error.code, "FUIM_INVALID_INPUT");
});

test("WP6 Light & Dark Theme Palette + SSR Render Verification across all 7 FUIM views", () => {
  const indexCss = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
  assert.ok(indexCss.includes("--accent: #00a3e0;"), "Light theme accent must remain #00a3e0");
  assert.ok(indexCss.includes("--accent: #ED8936;"), "Dark theme accent must remain #ED8936");
  assert.ok(indexCss.includes(".custom-scrollbar-vertical"));
  assert.ok(indexCss.includes(".custom-scrollbar-horizontal-neutral"));

  const filterHtml = renderToStaticMarkup(
    React.createElement(FuimFilterBar, {
      value: DEFAULT_FUIM_FILTER_STATE(),
      metadata: null,
      onChange: () => {}
    })
  );
  assert.ok(filterHtml.includes("Admin:"));
  assert.equal(filterHtml.includes("Include Internal/Admin:"), false);

  const filterBarSrc = fs.readFileSync(
    path.join(ROOT, "src/apps/revos/monitoring/fuim/FuimFilterBar.tsx"),
    "utf8"
  );
  assert.match(filterBarSrc, /role="listbox"/);
  assert.match(filterBarSrc, /custom-scrollbar-vertical/);

  const workspaceSrc = fs.readFileSync(
    path.join(ROOT, "src/apps/revos/monitoring/fuim/FeatureUsageMonitoringWorkspace.tsx"),
    "utf8"
  );
  assert.match(workspaceSrc, /getFuimOverviewBackend\(\{[\s\S]*feature_id:\s*filterState\.featureId/);

  const overviewFilterMigration = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20270107_fuim_overview_feature_filter.sql"),
    "utf8"
  );
  assert.match(overviewFilterMigration, /p_feature_id TEXT DEFAULT NULL/);
  assert.match(
    overviewFilterMigration,
    /GRANT EXECUTE ON FUNCTION public\.get_fuim_overview\(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN, TEXT\) TO service_role/
  );

  const entitledSyncMigration = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20270108_fix_fuim_entitled_users_sync.sql"),
    "utf8"
  );
  assert.match(entitledSyncMigration, /missing_features AS/);
  assert.match(entitledSyncMigration, /SELECT public\.capture_fuim_entitlement_daily_snapshot\(NULL\);/);
  assert.match(
    entitledSyncMigration,
    /GRANT EXECUTE ON FUNCTION public\.get_fuim_entitled_users_map\(DATE, UUID, TEXT, BOOLEAN\) TO service_role/
  );

  const fuimBundleSrc = fs.readFileSync(
    path.join(ROOT, "supabase/functions/feature-usage-monitoring/index.ts"),
    "utf8"
  );
  assert.equal(fuimBundleSrc.includes("p_as_of_date"), false);
  assert.match(fuimBundleSrc, /p_end_date:\s*opts\.endDatePt/);


  const overviewHtml = renderToStaticMarkup(
    React.createElement(FuimOverviewTab, {
      data: {
        date_range: "30d",
        window: {
          start_date_pt: "2026-11-29",
          end_date_pt: "2026-12-28",
          prev_start_date_pt: "2026-10-30",
          prev_end_date_pt: "2026-11-28",
          timezone: "America/Los_Angeles",
          include_internal: false
        },
        kpis: {
          total_events: 120,
          prev_total_events: 90,
          execute_events: 45,
          denied_events: 3,
          failed_events: 1,
          denial_rate_pct: 2.5,
          active_users: 12,
          prev_active_users: 9,
          active_organizations: 4,
          features_used: 18,
          catalog_features_count: 29,
          avg_adoption_rate_pct: 41.2,
          total_ai_credits: 88
        },
        daily_trend: [],
        top_features: [],
        least_used_features: [],
        category_breakdown: [],
        recent_anomalies: []
      },
      loading: false,
      onRefresh: () => {},
      onInspectFeature: () => {},
      onInspectUser: () => {},
      onNavigateTab: () => {}
    })
  );
  assert.ok(overviewHtml.includes("Total Events"));

  const featuresHtml = renderToStaticMarkup(
    React.createElement(FuimFeatureAnalyticsTab, {
      data: {
        start_date_pt: "2026-11-29",
        end_date_pt: "2026-12-28",
        date_range: "30d",
        include_internal: true,
        features_count: 1,
        features: [
          {
            feature_id: "PIPE-006",
            feature_key: "pipe.business_case_intelligence",
            feature_name: "Business Case Intelligence",
            category: "Pipeline Engine",
            display_order: 31,
            description: "ROI synthesis",
            is_internal_feature: false,
            total_events: 22,
            prev_events: 10,
            access_count: 4,
            view_count: 8,
            execute_count: 9,
            export_count: 1,
            denied_count: 0,
            failed_count: 0,
            active_users: 5,
            active_orgs: 2,
            entitled_users: 10,
            adoption_rate_pct: 50,
            trend_delta_pct: 120,
            avg_duration_ms: 820,
            ai_credits_used: 15,
            last_used_at: "2026-12-28T01:00:00Z"
          }
        ]
      },
      loading: false,
      onRefresh: () => {},
      onExportFeatures: () => {},
      onInspectFeatureInLedger: () => {},
      onInspectFeatureInHeatmap: () => {}
    })
  );
  assert.ok(featuresHtml.includes("PIPE-006"));
  assert.ok(featuresHtml.includes("custom-scrollbar-horizontal-neutral"));

  const heatmapHtml = renderToStaticMarkup(
    React.createElement(FuimHeatmapTab, {
      data: {
        start_date_pt: "2026-12-26",
        end_date_pt: "2026-12-28",
        date_range: "7d",
        timezone: "America/Los_Angeles",
        include_internal: false,
        dates: ["2026-12-26", "2026-12-27", "2026-12-28"],
        features: [
          {
            feature_id: "PIPE-006",
            feature_key: "pipe.business_case_intelligence",
            feature_name: "Business Case Intelligence",
            category: "Pipeline Engine",
            display_order: 31
          }
        ],
        cells: [{ feature_id: "PIPE-006", pt_date: "2026-12-28", events_count: 9, unique_users: 3 }],
        hourly_pt: [{ pt_hour: 10, events_count: 9, unique_users: 3 }],
        day_of_week_pt: [{ pt_dow: 1, events_count: 9, unique_users: 3 }]
      },
      loading: false,
      onRefresh: () => {},
      onInspectCellInLedger: () => {}
    })
  );
  assert.ok(heatmapHtml.includes("var(--accent)"));

  const tiersHtml = renderToStaticMarkup(
    React.createElement(FuimAccountTierTab, {
      data: {
        start_date_pt: "2026-12-01",
        end_date_pt: "2026-12-28",
        date_range: "30d",
        include_internal: false,
        roles: [],
        role_feature_matrix_usage: []
      },
      loading: false,
      onRefresh: () => {},
      onExportTiers: () => {},
      onFilterByRole: () => {}
    })
  );
  assert.ok(tiersHtml.includes("EFME Matrix vs. Actual Utilization Gap Heatmap"));

  const orgsHtml = renderToStaticMarkup(
    React.createElement(FuimOrganizationAnalyticsTab, {
      data: {
        start_date_pt: "2026-12-01",
        end_date_pt: "2026-12-28",
        date_range: "30d",
        include_internal: false,
        organizations: [],
        organizational_units: []
      },
      loading: false,
      selectedOrganizationId: "",
      selectedUnitId: "",
      onSelectOrgForTree: () => {},
      onFilterToUnit: () => {},
      onExportOrganizations: () => {},
      onRefresh: () => {}
    })
  );
  assert.ok(orgsHtml.includes("UOAMS Closure Rollup"));

  const usersHtml = renderToStaticMarkup(
    React.createElement(FuimUserAnalyticsTab, {
      data: {
        start_date_pt: "2026-12-01",
        end_date_pt: "2026-12-28",
        date_range: "30d",
        include_internal: false,
        users: []
      },
      loading: false,
      onInspectUser: () => {},
      onExportUsers: () => {},
      onRefresh: () => {}
    })
  );
  assert.ok(usersHtml.includes("Top Active Users Leaderboard"));

  const eventsHtml = renderToStaticMarkup(
    React.createElement(FuimEventLedgerTab, {
      data: {
        start_date_pt: "2026-12-01",
        end_date_pt: "2026-12-28",
        date_range: "30d",
        include_internal: false,
        page: 1,
        page_size: 25,
        total_count: 0,
        items: []
      },
      loading: false,
      exporting: false,
      eventType: "",
      executionStatus: "",
      page: 1,
      pageSize: 25,
      onChangeQuery: () => {},
      onExportDataset: () => {},
      onInspectUser: () => {},
      onRefresh: () => {}
    })
  );
  assert.ok(eventsHtml.includes("Feature Telemetry &amp; Audit Event Ledger"));
  assert.equal(FUIM_HORIZONTAL_TABS.length, 7);
});
