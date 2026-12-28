import type { MonitoringAuthContext, MonitoringHandlerResult, SupabaseAdminLike } from "./types.ts";
import {
  computeUtilization,
  recordMonitoringAudit,
  resolveDateWindow,
  resolveLogPricingMetrics,
  toCsvString
} from "./utils.ts";
import {
  buildOrgDirectoryRows,
  handleGetAiCreditAnalytics
} from "./handlersCore.ts";

// =============================================================================
// 6. GET-STORAGE-METRICS
// =============================================================================
export const handleGetStorageMetrics = async (
  adminSupabase: SupabaseAdminLike,
  _auth: MonitoringAuthContext,
  _payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const [{ data: snapshots, error: snapErr }, { data: orgs }] = await Promise.all([
    adminSupabase
      .from("storage_usage_snapshots")
      .select("*")
      .order("snapshot_date", { ascending: false })
      .limit(90),
    adminSupabase.from("organizations").select("id, name, org_type, status")
  ]);

  if (snapErr) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_QUERY_ERROR",
      message: snapErr.message || "Failed to load storage telemetry snapshots."
    };
  }

  const latest = Array.isArray(snapshots) && snapshots[0] ? snapshots[0] : null;
  let orgSnapshots: any[] = [];
  if (latest?.id) {
    const { data: oss } = await adminSupabase
      .from("org_storage_snapshots")
      .select("*")
      .eq("snapshot_id", latest.id)
      .order("total_footprint_bytes", { ascending: false });
    orgSnapshots = oss || [];
  }

  const orgById = new Map((orgs || []).map((o: any) => [String(o.id), o]));
  const totalDb = Number(latest?.total_database_bytes || 0);
  const dbQuota = Number(latest?.configured_db_quota_bytes || 536_870_912);
  const totalBucket = Number(latest?.total_storage_bucket_bytes || 0);
  const storageQuota = Number(latest?.configured_storage_quota_bytes || 1_073_741_824);

  const orgFootprints = orgSnapshots.map((row: any) => {
    const org = orgById.get(String(row.organization_id));
    const totalFootprint = Number(row.total_footprint_bytes || 0);
    const totalPlatformCombined = Math.max(1, totalDb + totalBucket);
    return {
      organization_id: row.organization_id,
      org_name: org?.name || "Workspace",
      org_type: org?.org_type || "Personal",
      org_status: org?.status || "active",
      estimated_db_bytes: Number(row.estimated_db_bytes || 0),
      storage_object_bytes: Number(row.storage_object_bytes || 0),
      storage_object_count: Number(row.storage_object_count || 0),
      total_footprint_bytes: totalFootprint,
      total_records_count: Number(row.total_records_count || 0),
      share_of_platform_pct: Number(((totalFootprint / totalPlatformCombined) * 100).toFixed(2)),
      module_breakdown: row.module_breakdown || {}
    };
  });

  const topTables = Array.isArray(latest?.table_breakdown)
    ? [...latest.table_breakdown].sort(
        (a: any, b: any) => Number(b?.total_bytes || 0) - Number(a?.total_bytes || 0)
      )
    : [];

  const buckets = Array.isArray(latest?.bucket_breakdown)
    ? [...latest.bucket_breakdown].sort(
        (a: any, b: any) => Number(b?.total_bytes || 0) - Number(a?.total_bytes || 0)
      )
    : [];

  return {
    ok: true,
    status: 200,
    message: "Loaded Database & Storage Metrics.",
    data: {
      latest_snapshot: latest
        ? {
            id: latest.id,
            snapshot_date: latest.snapshot_date,
            captured_at: latest.captured_at,
            capture_source: latest.capture_source,
            total_database_bytes: totalDb,
            public_schema_bytes: Number(latest.public_schema_bytes || 0),
            total_storage_bucket_bytes: totalBucket,
            total_storage_objects: Number(latest.total_storage_objects || 0),
            configured_db_quota_bytes: dbQuota,
            configured_storage_quota_bytes: storageQuota,
            db_utilization: computeUtilization(totalDb, dbQuota),
            storage_utilization: computeUtilization(totalBucket, storageQuota)
          }
        : null,
      history: [...(snapshots || [])].reverse().map((s: any) => ({
        snapshot_date: s.snapshot_date,
        capture_source: s.capture_source,
        total_database_bytes: Number(s.total_database_bytes || 0),
        public_schema_bytes: Number(s.public_schema_bytes || 0),
        total_storage_bucket_bytes: Number(s.total_storage_bucket_bytes || 0),
        total_storage_objects: Number(s.total_storage_objects || 0)
      })),
      top_tables: topTables,
      buckets,
      organization_footprints: orgFootprints
    }
  };
};

const MIN_STORAGE_QUOTA_BYTES = 1_048_576; // 1 MiB
const MAX_STORAGE_QUOTA_BYTES = 10_995_116_277_760; // 10 TiB

const parseValidatedQuotaBytes = (
  raw: unknown
): { ok: true; value: number | null } | { ok: false; message: string } => {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, value: null };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < MIN_STORAGE_QUOTA_BYTES || num > MAX_STORAGE_QUOTA_BYTES) {
    return {
      ok: false,
      message: "Quota value must be between 1 MB and 10 TB."
    };
  }
  return { ok: true, value: Math.round(num) };
};

// =============================================================================
// 7. CAPTURE-STORAGE-SNAPSHOT
// =============================================================================
export const handleCaptureStorageSnapshot = async (
  adminSupabase: SupabaseAdminLike,
  auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  if (typeof adminSupabase.rpc !== "function") {
    return {
      ok: false,
      status: 500,
      code: "MONITORING_INTERNAL_ERROR",
      message: "RPC client unavailable for storage snapshot capture."
    };
  }

  const parsedDb = parseValidatedQuotaBytes(payload?.db_quota_bytes);
  if (!parsedDb.ok) {
    return { ok: false, status: 400, code: "MONITORING_INVALID_INPUT", message: `Database quota invalid: ${parsedDb.message}` };
  }
  const parsedStorage = parseValidatedQuotaBytes(payload?.storage_quota_bytes);
  if (!parsedStorage.ok) {
    return { ok: false, status: 400, code: "MONITORING_INVALID_INPUT", message: `Storage bucket quota invalid: ${parsedStorage.message}` };
  }

  let dbQuota = parsedDb.value;
  let storageQuota = parsedStorage.value;

  // Carry forward previously saved quotas when caller omits them
  if (dbQuota === null || storageQuota === null) {
    const { data: latestRows } = await adminSupabase
      .from("storage_usage_snapshots")
      .select("configured_db_quota_bytes, configured_storage_quota_bytes")
      .order("snapshot_date", { ascending: false })
      .limit(1);
    const prev = Array.isArray(latestRows) && latestRows[0] ? latestRows[0] : null;
    if (dbQuota === null && prev?.configured_db_quota_bytes && Number(prev.configured_db_quota_bytes) > 0) {
      dbQuota = Math.round(Number(prev.configured_db_quota_bytes));
    }
    if (storageQuota === null && prev?.configured_storage_quota_bytes && Number(prev.configured_storage_quota_bytes) > 0) {
      storageQuota = Math.round(Number(prev.configured_storage_quota_bytes));
    }
  }

  const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc("collect_revos_storage_snapshot", {
    p_capture_source: "manual",
    p_db_quota_bytes: dbQuota,
    p_storage_quota_bytes: storageQuota
  });

  if (rpcErr) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_RPC_ERROR",
      message: rpcErr.message || "Failed to capture live database and storage snapshot."
    };
  }

  await recordMonitoringAudit(adminSupabase, {
    actorUserId: auth.userId,
    action: "monitoring_capture_storage_snapshot",
    details: {
      capture_source: "manual",
      result: rpcRes || {}
    }
  });

  const refreshed = await handleGetStorageMetrics(adminSupabase, auth, {});
  return {
    ok: true,
    status: 200,
    message: "Captured live database and storage telemetry snapshot.",
    data: {
      snapshot_result: rpcRes,
      storage_metrics: refreshed.ok ? refreshed.data : null
    }
  };
};

// =============================================================================
// 7B. UPDATE-STORAGE-QUOTAS
// =============================================================================
export const handleUpdateStorageQuotas = async (
  adminSupabase: SupabaseAdminLike,
  auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const parsedDb = parseValidatedQuotaBytes(payload?.db_quota_bytes);
  if (!parsedDb.ok) {
    return { ok: false, status: 400, code: "MONITORING_INVALID_INPUT", message: `Database quota invalid: ${parsedDb.message}` };
  }
  const parsedStorage = parseValidatedQuotaBytes(payload?.storage_quota_bytes);
  if (!parsedStorage.ok) {
    return { ok: false, status: 400, code: "MONITORING_INVALID_INPUT", message: `Storage bucket quota invalid: ${parsedStorage.message}` };
  }

  if (parsedDb.value === null && parsedStorage.value === null) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_INVALID_INPUT",
      message: "Provide at least one positive quota value (db_quota_bytes or storage_quota_bytes)."
    };
  }

  const { data: latestRows, error: latestErr } = await adminSupabase
    .from("storage_usage_snapshots")
    .select("id, snapshot_date, configured_db_quota_bytes, configured_storage_quota_bytes")
    .order("snapshot_date", { ascending: false })
    .limit(1);

  if (latestErr) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_QUERY_ERROR",
      message: latestErr.message || "Failed to read current storage quota configuration."
    };
  }

  const latest = Array.isArray(latestRows) && latestRows[0] ? latestRows[0] : null;
  const previousDbQuota = Number(latest?.configured_db_quota_bytes || 536_870_912);
  const previousStorageQuota = Number(latest?.configured_storage_quota_bytes || 1_073_741_824);
  const nextDbQuota = parsedDb.value ?? previousDbQuota;
  const nextStorageQuota = parsedStorage.value ?? previousStorageQuota;

  if (latest?.id) {
    const updatePatch: Record<string, number> = {};
    if (parsedDb.value !== null) updatePatch.configured_db_quota_bytes = parsedDb.value;
    if (parsedStorage.value !== null) updatePatch.configured_storage_quota_bytes = parsedStorage.value;

    const { error: updateErr } = await adminSupabase
      .from("storage_usage_snapshots")
      .update(updatePatch)
      .eq("id", latest.id);

    if (updateErr) {
      return {
        ok: false,
        status: 400,
        code: "MONITORING_QUERY_ERROR",
        message: updateErr.message || "Failed to persist updated storage quota benchmarks."
      };
    }
  } else if (typeof adminSupabase.rpc === "function") {
    const { error: rpcErr } = await adminSupabase.rpc("collect_revos_storage_snapshot", {
      p_capture_source: "manual",
      p_db_quota_bytes: nextDbQuota,
      p_storage_quota_bytes: nextStorageQuota
    });
    if (rpcErr) {
      return {
        ok: false,
        status: 400,
        code: "MONITORING_RPC_ERROR",
        message: rpcErr.message || "Failed to initialize storage snapshot with configured quotas."
      };
    }
  } else {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_INVALID_INPUT",
      message: "No storage snapshot exists yet. Capture a live snapshot before updating quotas."
    };
  }

  await recordMonitoringAudit(adminSupabase, {
    actorUserId: auth.userId,
    action: "monitoring_update_storage_quotas",
    details: {
      snapshot_id: latest?.id || null,
      snapshot_date: latest?.snapshot_date || null,
      previous_db_quota_bytes: previousDbQuota,
      previous_storage_quota_bytes: previousStorageQuota,
      configured_db_quota_bytes: nextDbQuota,
      configured_storage_quota_bytes: nextStorageQuota
    }
  });

  const refreshed = await handleGetStorageMetrics(adminSupabase, auth, {});
  return {
    ok: true,
    status: 200,
    message: "Saved database and storage bucket quota benchmarks.",
    data: {
      configured_db_quota_bytes: nextDbQuota,
      configured_storage_quota_bytes: nextStorageQuota,
      storage_metrics: refreshed.ok ? refreshed.data : null
    }
  };
};

// =============================================================================
// 8. LIST-TRANSACTIONS
// =============================================================================
export const handleListTransactions = async (
  adminSupabase: SupabaseAdminLike,
  _auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const ledgerType = String(payload?.ledger_type || "ai_calls").trim();
  const orgFilter = String(payload?.organization_id || "").trim();
  const userFilter = String(payload?.user_id || "").trim();
  const search = String(payload?.search || "").trim().toLowerCase();
  const engineFilter = String(payload?.engine || "").trim().toLowerCase();
  const modelFilter = String(payload?.model || "").trim().toLowerCase();
  const statusFilter = String(payload?.request_status || "").trim().toLowerCase();
  const reservationFilter = String(payload?.reservation_status || "").trim().toLowerCase();
  const resourceFilter = String(payload?.resource_type || "").trim().toLowerCase();
  const eventFilter = String(payload?.event_type || "").trim().toLowerCase();
  const severityFilter = String(payload?.severity || "").trim().toLowerCase();
  const page = Math.max(1, Math.floor(Number(payload?.page || 1)));
  const pageSize = Math.max(1, Math.min(200, Math.floor(Number(payload?.page_size || 50))));

  const win = resolveDateWindow({ date_range: payload?.date_range || "30d", ...payload });
  const directory = await buildOrgDirectoryRows(adminSupabase);
  const orgNameMap = new Map(directory.rows.map((r) => [r.organization_id, r.name]));

  if (ledgerType === "resource_events") {
    let q = adminSupabase
      .from("resource_consumption_events")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(2000);
    if (win.startIso) q = q.gte("occurred_at", win.startIso);
    if (win.endIso) q = q.lte("occurred_at", win.endIso);
    if (orgFilter) q = q.eq("org_id", orgFilter);
    if (userFilter) q = q.eq("user_id", userFilter);

    const { data: rows } = await q;
    const enriched = (rows || [])
      .map((r: any) => {
        const u = r?.user_id ? directory.userMap.get(String(r.user_id)) : undefined;
        return {
          ...r,
          org_name: r?.org_id ? orgNameMap.get(String(r.org_id)) || "Workspace" : "Personal",
          user_email: u?.email || "",
          user_name: u?.full_name || u?.email || ""
        };
      })
      .filter((r: any) => {
        if (resourceFilter && String(r.resource_type || "").toLowerCase() !== resourceFilter) return false;
        if (eventFilter && String(r.event_type || "").toLowerCase() !== eventFilter) return false;
        if (search) {
          const hay = `${r.record_label || ""} ${r.source_record_id || ""} ${r.org_name} ${r.user_email} ${r.resource_type}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    const total = enriched.length;
    const items = enriched.slice((page - 1) * pageSize, page * pageSize);
    return {
      ok: true,
      status: 200,
      message: "Loaded resource consumption ledger.",
      data: { ledger_type: ledgerType, items, total, page, page_size: pageSize }
    };
  }

  if (ledgerType === "reconciliation") {
    let q = adminSupabase
      .from("entitlement_reconciliation_logs")
      .select("*")
      .order("detected_at", { ascending: false })
      .limit(1000);
    if (orgFilter) q = q.eq("organization_id", orgFilter);

    const { data: rows } = await q;
    const enriched = (rows || [])
      .map((r: any) => ({
        ...r,
        org_name: r?.organization_id ? orgNameMap.get(String(r.organization_id)) || "Workspace" : "Platform"
      }))
      .filter((r: any) => {
        if (severityFilter && String(r.severity || "").toLowerCase() !== severityFilter) return false;
        if (search) {
          const hay = `${r.discrepancy_type || ""} ${r.check_category || ""} ${r.org_name} ${r.expected_value || ""} ${r.actual_value || ""}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    const total = enriched.length;
    const items = enriched.slice((page - 1) * pageSize, page * pageSize);
    return {
      ok: true,
      status: 200,
      message: "Loaded EFME reconciliation logs.",
      data: { ledger_type: ledgerType, items, total, page, page_size: pageSize }
    };
  }

  if (ledgerType === "admin_audit") {
    const { data: rows } = await adminSupabase
      .from("revos_auth_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000);

    const enriched = (rows || [])
      .map((r: any) => {
        const actor = r?.actor_user_id ? directory.userMap.get(String(r.actor_user_id)) : undefined;
        const target = r?.target_user_id ? directory.userMap.get(String(r.target_user_id)) : undefined;
        return {
          ...r,
          actor_email: actor?.email || "",
          target_email: target?.email || ""
        };
      })
      .filter((r: any) => {
        if (search) {
          const hay = `${r.action || ""} ${r.actor_email} ${r.target_email} ${JSON.stringify(r.details || {})}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    const total = enriched.length;
    const items = enriched.slice((page - 1) * pageSize, page * pageSize);
    return {
      ok: true,
      status: 200,
      message: "Loaded governance audit trail.",
      data: { ledger_type: ledgerType, items, total, page, page_size: pageSize }
    };
  }

  // Default: AI Calls Ledger (`gemini_usage_logs`)
  let q = adminSupabase
    .from("gemini_usage_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (win.startIso) q = q.gte("created_at", win.startIso);
  if (win.endIso) q = q.lte("created_at", win.endIso);
  if (orgFilter) q = q.eq("org_id", orgFilter);
  if (userFilter) q = q.eq("user_id", userFilter);

  const { data: rows } = await q;
  const enriched = (rows || [])
    .map((log: any) => {
      const u = log?.user_id ? directory.userMap.get(String(log.user_id)) : undefined;
      const metrics = resolveLogPricingMetrics(log, directory.sortedDefs);
      return {
        ...log,
        ...metrics,
        org_name: log?.org_id ? orgNameMap.get(String(log.org_id)) || "Workspace" : "Personal",
        user_email: u?.email || "",
        user_name: u?.full_name || u?.email || ""
      };
    })
    .filter((r: any) => {
      if (engineFilter && String(r.engine || "").toLowerCase() !== engineFilter) return false;
      if (modelFilter && String(r.model || "").toLowerCase() !== modelFilter) return false;
      if (statusFilter && String(r.request_status || "").toLowerCase() !== statusFilter) return false;
      if (reservationFilter && String(r.reservation_status || "").toLowerCase() !== reservationFilter) return false;
      if (search) {
        const hay = `${r.trace_id || ""} ${r.action || ""} ${r.model || ""} ${r.engine || ""} ${r.org_name} ${r.user_email} ${r.user_name}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

  const total = enriched.length;
  const items = enriched.slice((page - 1) * pageSize, page * pageSize);

  return {
    ok: true,
    status: 200,
    message: "Loaded AI transactions ledger.",
    data: {
      ledger_type: "ai_calls",
      items,
      total,
      page,
      page_size: pageSize,
      summary: {
        total_credits: Number(enriched.reduce((a: number, r: any) => a + Number(r.credits_consumed || 0), 0).toFixed(4)),
        total_cost_usd: Number(enriched.reduce((a: number, r: any) => a + Number(r.total_cost_usd || 0), 0).toFixed(6)),
        total_tokens: enriched.reduce((a: number, r: any) => a + Number(r.input_tokens || 0) + Number(r.output_tokens || 0), 0)
      }
    }
  };
};

// =============================================================================
// 9. RUN-RECONCILIATION
// =============================================================================
export const handleRunReconciliation = async (
  adminSupabase: SupabaseAdminLike,
  auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  if (typeof adminSupabase.rpc !== "function") {
    return {
      ok: false,
      status: 500,
      code: "MONITORING_INTERNAL_ERROR",
      message: "RPC client unavailable for EFME reconciliation."
    };
  }

  const autoRemediate = payload?.auto_remediate === true;
  const { data: auditResult, error: rpcErr } = await adminSupabase.rpc("run_efme_reconciliation_audit", {
    p_auto_remediate: autoRemediate,
    p_triggered_by: auth.userId
  });

  if (rpcErr) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_RPC_ERROR",
      message: rpcErr.message || "Failed to execute EFME reconciliation audit."
    };
  }

  const runId = auditResult?.run_id ? String(auditResult.run_id) : null;
  const [{ data: recentLogs }, { data: orgs }] = await Promise.all([
    adminSupabase.from("entitlement_reconciliation_logs").select("*").order("detected_at", { ascending: false }).limit(100),
    adminSupabase.from("organizations").select("id, name")
  ]);

  const orgNameMap = new Map((orgs || []).map((o: any) => [String(o.id), String(o.name || "Workspace")]));
  const enrichedLogs = (recentLogs || []).map((l: any) => ({
    ...l,
    org_name: l?.organization_id ? orgNameMap.get(String(l.organization_id)) || "Workspace" : "Platform"
  }));

  const runFindings = runId ? enrichedLogs.filter((l: any) => String(l.run_id) === runId) : [];

  return {
    ok: true,
    status: 200,
    message: autoRemediate
      ? "Executed EFME reconciliation audit with auto-remediation."
      : "Executed EFME reconciliation audit.",
    data: {
      audit_result: auditResult,
      run_findings: runFindings,
      recent_logs: enrichedLogs
    }
  };
};

// =============================================================================
// 10. EXPORT-REPORT (CSV Formula-Injection Safe or JSON)
// =============================================================================
export const handleExportReport = async (
  adminSupabase: SupabaseAdminLike,
  auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const dataset = String(payload?.dataset || "transactions").trim().toLowerCase();
  const format = String(payload?.format || "csv").trim().toLowerCase() === "json" ? "json" : "csv";
  const stamp = new Date().toISOString().slice(0, 10);

  let rows: Array<Record<string, unknown>> = [];
  let headers: string[] = [];

  if (dataset === "organizations") {
    const dir = await buildOrgDirectoryRows(adminSupabase);
    headers = [
      "organization_id",
      "name",
      "org_type",
      "status",
      "plan_name",
      "owner_email",
      "purchased_licenses",
      "active_seats_allocated",
      "ai_credit_pool",
      "ai_credits_used",
      "ai_credit_pct",
      "gtmos_used",
      "gtmos_limit",
      "leads_used",
      "leads_limit",
      "pipeline_used",
      "pipeline_limit",
      "ve_used",
      "ve_limit",
      "retention_days",
      "expires_at",
      "storage_total_bytes",
      "highest_risk_band"
    ];
    rows = dir.rows.map((r) => ({
      organization_id: r.organization_id,
      name: r.name,
      org_type: r.org_type,
      status: r.status,
      plan_name: r.plan_name,
      owner_email: r.owner_email,
      purchased_licenses: r.purchased_licenses,
      active_seats_allocated: r.active_seats_allocated,
      ai_credit_pool: r.ai_credit_pool,
      ai_credits_used: r.ai_credits_used,
      ai_credit_pct: r.ai_credit_pct,
      gtmos_used: r.gtmos.used,
      gtmos_limit: r.gtmos.limit,
      leads_used: r.leads.used,
      leads_limit: r.leads.limit,
      pipeline_used: r.pipeline.used,
      pipeline_limit: r.pipeline.limit,
      ve_used: r.ve.used,
      ve_limit: r.ve.limit,
      retention_days: r.retention_days,
      expires_at: r.expires_at || "",
      storage_total_bytes: r.storage_total_bytes,
      highest_risk_band: r.highest_risk_band
    }));
  } else if (dataset === "storage") {
    const st = await handleGetStorageMetrics(adminSupabase, auth, payload);
    const list = st.ok ? (st.data as any)?.organization_footprints || [] : [];
    headers = [
      "organization_id",
      "org_name",
      "org_type",
      "estimated_db_bytes",
      "storage_object_bytes",
      "storage_object_count",
      "total_footprint_bytes",
      "total_records_count",
      "share_of_platform_pct"
    ];
    rows = list;
  } else if (dataset === "ai_analytics") {
    const analytics = await handleGetAiCreditAnalytics(adminSupabase, auth, payload);
    const byOrg = analytics.ok ? (analytics.data as any)?.top_organizations || [] : [];
    headers = [
      "organization_id",
      "org_name",
      "calls",
      "input_tokens",
      "output_tokens",
      "credits_consumed",
      "cost_usd"
    ];
    rows = byOrg;
  } else if (dataset === "reconciliation") {
    const tx = await handleListTransactions(adminSupabase, auth, { ...payload, ledger_type: "reconciliation", page: 1, page_size: 2000 });
    const list = tx.ok ? (tx.data as any)?.items || [] : [];
    headers = [
      "id",
      "run_id",
      "org_name",
      "check_category",
      "severity",
      "discrepancy_type",
      "expected_value",
      "actual_value",
      "auto_remediated",
      "detected_at",
      "resolved_at"
    ];
    rows = list;
  } else if (dataset === "resource_events") {
    const tx = await handleListTransactions(adminSupabase, auth, { ...payload, ledger_type: "resource_events", page: 1, page_size: 2000 });
    const list = tx.ok ? (tx.data as any)?.items || [] : [];
    headers = [
      "id",
      "occurred_at",
      "org_name",
      "user_email",
      "resource_type",
      "event_type",
      "quantity_delta",
      "record_label",
      "source_table",
      "source_record_id"
    ];
    rows = list;
  } else {
    // Default: transactions (ai_calls)
    const tx = await handleListTransactions(adminSupabase, auth, { ...payload, ledger_type: "ai_calls", page: 1, page_size: 2000 });
    const list = tx.ok ? (tx.data as any)?.items || [] : [];
    headers = [
      "created_at",
      "trace_id",
      "org_name",
      "user_email",
      "engine",
      "action",
      "model",
      "request_status",
      "reservation_status",
      "input_tokens",
      "output_tokens",
      "credits_consumed",
      "total_cost_usd",
      "latency_ms"
    ];
    rows = list;
  }

  const content = format === "json" ? JSON.stringify(rows, null, 2) : toCsvString(headers, rows);
  const mimeType = format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8";
  const filename = `revos-entitlement-monitoring-${dataset}-${stamp}.${format}`;

  await recordMonitoringAudit(adminSupabase, {
    actorUserId: auth.userId,
    action: "monitoring_export_report",
    details: {
      dataset,
      format,
      row_count: rows.length,
      filename
    }
  });

  return {
    ok: true,
    status: 200,
    message: `Generated ${format.toUpperCase()} export (${rows.length} rows).`,
    data: {
      dataset,
      format,
      filename,
      mime_type: mimeType,
      row_count: rows.length,
      content
    }
  };
};

// =============================================================================
// 11. PREVIEW & PURGE HISTORICAL MONITORING DATA (DATE RANGE + PASSWORD RE-AUTH)
// =============================================================================
export const ALLOWED_PURGE_DATASETS = [
  "gemini_usage_logs",
  "resource_consumption_events",
  "storage_usage_snapshots",
  "entitlement_reconciliation_logs",
  "ai_credit_period_summaries"
] as const;

export type PurgeMonitoringDataset = (typeof ALLOWED_PURGE_DATASETS)[number];

const ALLOWED_PURGE_DATASET_SET = new Set<string>(ALLOWED_PURGE_DATASETS);

const isValidIsoDateOnly = (raw: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
};

const parsePurgeParams = (
  payload: Record<string, any> = {}
):
  | { ok: true; startDate: string; endDate: string; datasets: PurgeMonitoringDataset[] }
  | { ok: false; message: string } => {
  const startDate = String(payload?.start_date || "").trim().slice(0, 10);
  const endDate = String(payload?.end_date || "").trim().slice(0, 10);

  if (!isValidIsoDateOnly(startDate) || !isValidIsoDateOnly(endDate)) {
    return {
      ok: false,
      message: "Please provide valid Start Date and End Date values in YYYY-MM-DD (PT) format."
    };
  }
  if (startDate > endDate) {
    return {
      ok: false,
      message: "Start Date cannot be later than End Date."
    };
  }

  const rawDatasets = Array.isArray(payload?.datasets) ? payload.datasets : [];
  if (rawDatasets.length === 0) {
    return {
      ok: false,
      message: "Select at least one historical monitoring dataset to preview or delete."
    };
  }

  const unique: PurgeMonitoringDataset[] = [];
  for (const item of rawDatasets) {
    const key = String(item || "").trim();
    if (!ALLOWED_PURGE_DATASET_SET.has(key)) {
      return {
        ok: false,
        message: `Dataset "${key || "(empty)"}" is protected or invalid and cannot be purged.`
      };
    }
    if (!unique.includes(key as PurgeMonitoringDataset)) {
      unique.push(key as PurgeMonitoringDataset);
    }
  }

  return { ok: true, startDate, endDate, datasets: unique };
};

export const handlePreviewPurgeMonitoringData = async (
  adminSupabase: SupabaseAdminLike,
  _auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const parsed = parsePurgeParams(payload);
  if (!parsed.ok) {
    return { ok: false, status: 400, code: "MONITORING_INVALID_INPUT", message: parsed.message };
  }

  if (typeof adminSupabase.rpc !== "function") {
    return {
      ok: false,
      status: 500,
      code: "MONITORING_INTERNAL_ERROR",
      message: "RPC client unavailable for monitoring data purge preview."
    };
  }

  const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc("purge_revos_monitoring_data", {
    p_start_date: parsed.startDate,
    p_end_date: parsed.endDate,
    p_datasets: parsed.datasets,
    p_dry_run: true,
    p_actor_user_id: null
  });

  if (rpcErr) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_RPC_ERROR",
      message:
        rpcErr.message ||
        "Failed to preview affected monitoring records. Ensure migration 20270103_monitoring_date_range_purge.sql has been applied."
    };
  }

  return {
    ok: true,
    status: 200,
    message: "Previewed historical monitoring records eligible for deletion.",
    data: rpcRes
  };
};

export const handlePurgeMonitoringData = async (
  adminSupabase: SupabaseAdminLike,
  auth: MonitoringAuthContext,
  payload: Record<string, any> = {},
  reauthResult: { ok: true; issuedAt: number } | { ok: false; message: string }
): Promise<MonitoringHandlerResult> => {
  if (!reauthResult.ok) {
    await recordMonitoringAudit(adminSupabase, {
      actorUserId: auth.userId,
      action: "monitoring_purge_denied",
      details: { reason: reauthResult.message }
    });
    return {
      ok: false,
      status: 403,
      code: "MONITORING_REAUTH_REQUIRED",
      message: reauthResult.message
    };
  }

  const parsed = parsePurgeParams(payload);
  if (!parsed.ok) {
    return { ok: false, status: 400, code: "MONITORING_INVALID_INPUT", message: parsed.message };
  }

  const confirmationText = String(payload?.confirmation_text || "").trim();
  if (confirmationText !== "DELETE") {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_CONFIRMATION_REQUIRED",
      message: 'Please type "DELETE" to confirm permanent deletion.'
    };
  }

  if (typeof adminSupabase.rpc !== "function") {
    return {
      ok: false,
      status: 500,
      code: "MONITORING_INTERNAL_ERROR",
      message: "RPC client unavailable for monitoring data purge."
    };
  }

  // Dry-run first to deterministically enforce current-month acknowledgment on server
  const { data: previewRes, error: previewErr } = await adminSupabase.rpc(
    "purge_revos_monitoring_data",
    {
      p_start_date: parsed.startDate,
      p_end_date: parsed.endDate,
      p_datasets: parsed.datasets,
      p_dry_run: true,
      p_actor_user_id: auth.userId
    }
  );

  if (previewErr) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_RPC_ERROR",
      message:
        previewErr.message ||
        "Failed to validate monitoring purge scope. Ensure migration 20270103_monitoring_date_range_purge.sql has been applied."
    };
  }

  if (previewRes?.touches_current_month === true && payload?.acknowledge_current_month !== true) {
    await recordMonitoringAudit(adminSupabase, {
      actorUserId: auth.userId,
      action: "monitoring_purge_denied",
      details: {
        reason: "Current PT month acknowledgment checkbox not checked.",
        start_date_pt: parsed.startDate,
        end_date_pt: parsed.endDate,
        datasets: parsed.datasets
      }
    });
    return {
      ok: false,
      status: 400,
      code: "MONITORING_CURRENT_MONTH_ACK_REQUIRED",
      message:
        "This date range includes the current Pacific Time month. Please check the acknowledgment box confirming live quota buckets will remain unchanged."
    };
  }

  // Execute atomic purge (also records immutable audit entry in revos_auth_audit_logs in same transaction)
  const { data: purgeRes, error: purgeErr } = await adminSupabase.rpc(
    "purge_revos_monitoring_data",
    {
      p_start_date: parsed.startDate,
      p_end_date: parsed.endDate,
      p_datasets: parsed.datasets,
      p_dry_run: false,
      p_actor_user_id: auth.userId
    }
  );

  if (purgeErr) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_RPC_ERROR",
      message: purgeErr.message || "Failed to purge historical monitoring records."
    };
  }

  return {
    ok: true,
    status: 200,
    message: `Deleted ${Number(purgeRes?.total_rows || 0).toLocaleString()} historical monitoring record(s).`,
    data: purgeRes
  };
};
