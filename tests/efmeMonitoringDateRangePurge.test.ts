import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  handleEntitlementMonitoringRequest,
  verifyFreshPasswordReauth
} from "../supabase/functions/_shared/entitlement-monitoring/index.ts";

const readRepoFile = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");

const makeJwt = (payload: Record<string, unknown>): string => {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), "utf8")
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
};

const createMockSupabase = (options: {
  role?: string;
  userId?: string;
  email?: string;
  rpcHandler?: (fn: string, args: Record<string, unknown>) => { data: any; error: any };
}) => {
  const userId = options.userId || "00000000-0000-0000-0000-000000000001";
  const email = options.email || "admin@revos.test";
  const role = options.role || "super_admin";
  const auditInserts: any[] = [];
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];

  const makeChain = (table: string) => {
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      neq: () => chain,
      in: () => chain,
      gte: () => chain,
      lte: () => chain,
      order: () => chain,
      range: () => chain,
      limit: () => chain,
      update: () => chain,
      delete: () => chain,
      insert: (row: any) => {
        if (table === "revos_auth_audit_logs") auditInserts.push(row);
        return Promise.resolve({ data: row, error: null });
      },
      maybeSingle: () => {
        if (table === "profiles") return Promise.resolve({ data: { role }, error: null });
        if (table === "revos_profiles") {
          return Promise.resolve({
            data: {
              role,
              is_active: true,
              account_status: "active",
              expiration_date: null,
              terminated_at: null,
              org_id: "00000000-0000-0000-0000-000000000099"
            },
            error: null
          });
        }
        if (table === "organizations") return Promise.resolve({ data: { status: "active" }, error: null });
        if (table === "role_feature_matrix") return Promise.resolve({ data: { is_enabled: role === "super_admin" }, error: null });
        return Promise.resolve({ data: null, error: null });
      },
      then: (resolve: any, reject: any) => {
        const result =
          table === "role_permissions"
            ? { data: role === "super_admin" ? [{ permission_key: "monitoring.purge" }] : [], error: null }
            : { data: [], error: null };
        return Promise.resolve(result).then(resolve, reject);
      }
    };
    return chain;
  };

  return {
    auditInserts,
    rpcCalls,
    client: {
      auth: {
        getUser: async () => ({
          data: { user: { id: userId, email } },
          error: null
        })
      },
      from: (table: string) => makeChain(table),
      rpc: async (fn: string, args: Record<string, unknown> = {}) => {
        rpcCalls.push({ fn, args });
        if (fn === "verify_revos_authorization") {
          return { data: { authorized: role === "super_admin" }, error: null };
        }
        if (options.rpcHandler) {
          return options.rpcHandler(fn, args);
        }
        return { data: null, error: null };
      }
    }
  };
};

test("Migration 20270103 defines atomic service_role-only purge RPC protecting audit logs and latest storage snapshot", () => {
  const sql = readRepoFile("supabase/migrations/20270103_monitoring_date_range_purge.sql");
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.purge_revos_monitoring_data\(/);
  assert.match(sql, /SECURITY DEFINER/);
  assert.match(sql, /SET search_path = public/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.purge_revos_monitoring_data\(DATE, DATE, TEXT\[\], BOOLEAN, UUID\) FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.purge_revos_monitoring_data\(DATE, DATE, TEXT\[\], BOOLEAN, UUID\) TO service_role;/);
  assert.match(sql, /'gemini_usage_logs'/);
  assert.match(sql, /'resource_consumption_events'/);
  assert.match(sql, /'storage_usage_snapshots'/);
  assert.match(sql, /'entitlement_reconciliation_logs'/);
  assert.match(sql, /'ai_credit_period_summaries'/);
  assert.match(sql, /s\.id <> v_latest_snapshot_id/);
  assert.match(sql, /INSERT INTO public\.revos_auth_audit_logs/);
  assert.doesNotMatch(sql, /DELETE FROM public\.revos_auth_audit_logs/i);
  assert.doesNotMatch(sql, /DELETE FROM public\.gemini_usage_buckets/i);
  assert.doesNotMatch(sql, /DELETE FROM public\.organization_gemini_usage_buckets/i);
});

test("verifyFreshPasswordReauth accepts fresh password JWT and rejects stale, missing-amr, or OAuth tokens", () => {
  const nowMs = Date.UTC(2026, 11, 27, 20, 0, 0);
  const nowSec = Math.floor(nowMs / 1000);

  const freshReq = new Request("https://example.test", {
    headers: {
      Authorization: `Bearer ${makeJwt({ iat: nowSec - 15, amr: [{ method: "password", timestamp: nowSec - 15 }] })}`
    }
  });
  assert.equal(verifyFreshPasswordReauth(freshReq, 180, nowMs).ok, true);

  const staleReq = new Request("https://example.test", {
    headers: {
      Authorization: `Bearer ${makeJwt({ iat: nowSec - 300, amr: [{ method: "password", timestamp: nowSec - 300 }] })}`
    }
  });
  assert.equal(verifyFreshPasswordReauth(staleReq, 180, nowMs).ok, false);

  const noAmrReq = new Request("https://example.test", {
    headers: {
      Authorization: `Bearer ${makeJwt({ iat: nowSec - 10 })}`
    }
  });
  assert.equal(verifyFreshPasswordReauth(noAmrReq, 180, nowMs).ok, false);

  const oauthReq = new Request("https://example.test", {
    headers: {
      Authorization: `Bearer ${makeJwt({ iat: nowSec - 10, amr: [{ method: "oauth", timestamp: nowSec - 10 }] })}`
    }
  });
  assert.equal(verifyFreshPasswordReauth(oauthReq, 180, nowMs).ok, false);
});

test("purge-monitoring-data enforces super_admin, fresh password re-auth, allowlist, confirmation text, and current-month acknowledgment", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const freshToken = makeJwt({
    iat: nowSec - 5,
    amr: [{ method: "password", timestamp: nowSec - 5 }]
  });
  const staleToken = makeJwt({
    iat: nowSec - 600,
    amr: [{ method: "password", timestamp: nowSec - 600 }]
  });

  // 1. Non-super_admin rejected with 403
  {
    const mock = createMockSupabase({ role: "revos_admin" });
    const req = new Request("https://example.test", {
      method: "POST",
      headers: { Authorization: `Bearer ${freshToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "purge-monitoring-data",
        payload: {
          start_date: "2026-11-01",
          end_date: "2026-11-30",
          datasets: ["gemini_usage_logs"],
          confirmation_text: "DELETE",
          acknowledge_current_month: false
        }
      })
    });
    const res = await handleEntitlementMonitoringRequest(req, mock.client as any, "anon");
    assert.equal(res.status, 403);
  }

  // 2. Stale password token rejected with 403 MONITORING_REAUTH_REQUIRED
  {
    const mock = createMockSupabase({ role: "super_admin" });
    const req = new Request("https://example.test", {
      method: "POST",
      headers: { Authorization: `Bearer ${staleToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "purge-monitoring-data",
        payload: {
          start_date: "2026-11-01",
          end_date: "2026-11-30",
          datasets: ["gemini_usage_logs"],
          confirmation_text: "DELETE"
        }
      })
    });
    const res = await handleEntitlementMonitoringRequest(req, mock.client as any, "anon");
    const body = await res.json();
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "MONITORING_REAUTH_REQUIRED");
    assert.ok(mock.auditInserts.some((a) => a.action === "monitoring_purge_denied"));
  }

  // 3. Protected dataset rejected with 400
  {
    const mock = createMockSupabase({ role: "super_admin" });
    const req = new Request("https://example.test", {
      method: "POST",
      headers: { Authorization: `Bearer ${freshToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "purge-monitoring-data",
        payload: {
          start_date: "2026-11-01",
          end_date: "2026-11-30",
          datasets: ["revos_auth_audit_logs"],
          confirmation_text: "DELETE"
        }
      })
    });
    const res = await handleEntitlementMonitoringRequest(req, mock.client as any, "anon");
    assert.equal(res.status, 400);
  }

  // 4. Missing current-month ack rejected with 400 MONITORING_CURRENT_MONTH_ACK_REQUIRED
  {
    const mock = createMockSupabase({
      role: "super_admin",
      rpcHandler: (fn, args) => {
        if (fn === "purge_revos_monitoring_data" && args.p_dry_run === true) {
          return {
            data: { dry_run: true, touches_current_month: true, total_rows: 12 },
            error: null
          };
        }
        return { data: null, error: new Error("Should not execute real delete") };
      }
    });
    const req = new Request("https://example.test", {
      method: "POST",
      headers: { Authorization: `Bearer ${freshToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "purge-monitoring-data",
        payload: {
          start_date: "2026-12-01",
          end_date: "2026-12-27",
          datasets: ["gemini_usage_logs"],
          confirmation_text: "DELETE",
          acknowledge_current_month: false
        }
      })
    });
    const res = await handleEntitlementMonitoringRequest(req, mock.client as any, "anon");
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.error.code, "MONITORING_CURRENT_MONTH_ACK_REQUIRED");
  }

  // 5. Valid fresh password JWT + DELETE + current-month ack executes atomic RPC
  {
    const mock = createMockSupabase({
      role: "super_admin",
      rpcHandler: (fn, args) => {
        if (fn === "purge_revos_monitoring_data") {
          return {
            data: {
              dry_run: args.p_dry_run,
              touches_current_month: true,
              start_date_pt: args.p_start_date,
              end_date_pt: args.p_end_date,
              total_rows: 15,
              counts: {
                gemini_usage_logs: 10,
                resource_consumption_events: 5,
                storage_usage_snapshots: 0,
                org_storage_snapshots_cascaded: 0,
                entitlement_reconciliation_logs: 0,
                ai_credit_period_summaries: 0
              }
            },
            error: null
          };
        }
        return { data: null, error: null };
      }
    });
    const req = new Request("https://example.test", {
      method: "POST",
      headers: { Authorization: `Bearer ${freshToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "purge-monitoring-data",
        payload: {
          start_date: "2026-12-01",
          end_date: "2026-12-27",
          datasets: ["gemini_usage_logs", "resource_consumption_events"],
          confirmation_text: "DELETE",
          acknowledge_current_month: true
        }
      })
    });
    const res = await handleEntitlementMonitoringRequest(req, mock.client as any, "anon");
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.dry_run, false);
    assert.equal(body.data.total_rows, 15);
    assert.ok(mock.rpcCalls.some((c) => c.fn === "purge_revos_monitoring_data" && c.args.p_dry_run === false));
  }
});

test("Self-contained bundle and frontend purge modal wire all 5 tables, isolated password re-auth, and Primary Scrolling Bar", () => {
  const bundleSrc = readRepoFile("supabase/functions/entitlement-monitoring/index.ts");
  const modalSrc = readRepoFile("src/apps/revos/monitoring/MonitoringPurgeModal.tsx");
  const wsSrc = readRepoFile("src/apps/revos/monitoring/EntitlementMonitoringWorkspace.tsx");
  const svcSrc = readRepoFile("src/apps/revos/services/entitlementMonitoringService.ts");

  assert.ok(bundleSrc.includes('"preview-purge-monitoring-data"'));
  assert.ok(bundleSrc.includes('"purge-monitoring-data"'));
  assert.ok(bundleSrc.includes("verifyFreshPasswordReauth"));
  assert.doesNotMatch(bundleSrc, /from "\.\//);

  assert.ok(svcSrc.includes("persistSession: false"));
  assert.ok(svcSrc.includes("overrideAccessToken: freshAccessToken"));
  assert.ok(modalSrc.includes("custom-scrollbar-horizontal-neutral"));
  assert.ok(modalSrc.includes("createPortal("));
  assert.ok(modalSrc.includes("reauthenticateWithPasswordForFreshToken"));
  assert.ok(modalSrc.includes("purgeMonitoringDataBackend"));
  assert.ok(modalSrc.includes("revos_auth_audit_logs"));
  assert.ok(wsSrc.includes("MonitoringPurgeModal"));
  assert.ok(wsSrc.includes('aria-label="Purge historical monitoring data"'));
});
