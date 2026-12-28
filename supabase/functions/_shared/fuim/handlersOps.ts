import {
  handleGetAccountTierAnalytics,
  handleGetFeatureAnalytics,
  handleGetHeatmapMatrix,
  handleGetOrganizationAnalytics,
  handleGetOverview,
  handleGetUserAnalytics,
  handleListAuditEvents
} from "./handlersAnalytics.ts";
import type {
  FuimAdminAuthContext,
  FuimHandlerResult,
  SupabaseAdminLike
} from "./types.ts";
import {
  getPtTodayDateStr,
  isValidIsoDateOnly,
  recordFuimAudit,
  resolveFuimDateWindow,
  toCsvString
} from "./utils.ts";

// =============================================================================
// 1. FORMULA-SAFE REPORT EXPORT (CSV / JSON across all FUIM dashboard views)
// =============================================================================
export const handleExportFuimReport = async (
  adminSupabase: SupabaseAdminLike,
  auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
  const dataset = String(payload?.dataset || "feature_analytics").trim().toLowerCase();
  const format = String(payload?.format || "csv").trim().toLowerCase() === "json" ? "json" : "csv";
  const stamp = getPtTodayDateStr();

  let headers: string[] = [];
  let rows: Array<Record<string, unknown>> = [];

  if (dataset === "overview_features") {
    const res = await handleGetOverview(adminSupabase, auth, payload);
    if (!res.ok) return res;
    const d = res.data as any;
    const combined = [...(d?.top_features || []), ...(d?.least_used_features || [])];
    const seen = new Set<string>();
    headers = [
      "feature_id",
      "feature_key",
      "feature_name",
      "category",
      "total_events",
      "execute_events",
      "denied_events",
      "active_users",
      "entitled_users",
      "adoption_rate_pct"
    ];
    for (const item of combined) {
      const fid = String(item?.feature_id || "");
      if (fid && !seen.has(fid)) {
        seen.add(fid);
        rows.push(item);
      }
    }
  } else if (dataset === "heatmap") {
    const res = await handleGetHeatmapMatrix(adminSupabase, auth, payload);
    if (!res.ok) return res;
    const d = res.data as any;
    headers = ["feature_id", "pt_date", "events_count", "unique_users"];
    rows = Array.isArray(d?.cells) ? d.cells : [];
  } else if (dataset === "account_tiers") {
    const res = await handleGetAccountTierAnalytics(adminSupabase, auth, payload);
    if (!res.ok) return res;
    const d = res.data as any;
    headers = [
      "role",
      "is_internal",
      "total_accounts",
      "matrix_enabled_features",
      "features_actually_used",
      "active_using_users",
      "total_events",
      "execute_events",
      "denied_events",
      "total_ai_credits",
      "account_activation_pct",
      "feature_breadth_pct"
    ];
    rows = Array.isArray(d?.roles) ? d.roles : [];
  } else if (dataset === "organizations") {
    const res = await handleGetOrganizationAnalytics(adminSupabase, auth, payload);
    if (!res.ok) return res;
    const d = res.data as any;
    headers = [
      "organization_id",
      "name",
      "org_type",
      "status",
      "plan_code",
      "purchased_licenses",
      "active_members",
      "total_events",
      "execute_events",
      "denied_events",
      "active_using_users",
      "features_used_count",
      "total_ai_credits"
    ];
    rows = Array.isArray(d?.organizations) ? d.organizations : [];
  } else if (dataset === "users") {
    const res = await handleGetUserAnalytics(adminSupabase, auth, { ...payload, limit: 200 });
    if (!res.ok) return res;
    const d = res.data as any;
    headers = [
      "user_id",
      "email",
      "full_name",
      "user_role",
      "organization_id",
      "organization_name",
      "org_type",
      "total_events",
      "execute_events",
      "denied_events",
      "features_used_count",
      "ai_credits_used",
      "last_active_at"
    ];
    rows = Array.isArray(d?.users) ? d.users : [];
  } else if (dataset === "event_ledger") {
    const res = await handleListAuditEvents(adminSupabase, auth, {
      ...payload,
      page: 1,
      page_size: 500
    });
    if (!res.ok) return res;
    const d = res.data as any;
    headers = [
      "id",
      "event_ts",
      "pt_date",
      "pt_hour",
      "feature_id",
      "feature_key",
      "feature_name",
      "category",
      "event_type",
      "source_surface",
      "execution_status",
      "denial_reason",
      "action_name",
      "trace_id",
      "resource_id",
      "duration_ms",
      "ai_credits_used",
      "user_email",
      "user_role",
      "organization_name",
      "org_type",
      "is_internal_actor"
    ];
    rows = Array.isArray(d?.items) ? d.items : [];
  } else if (dataset === "feature_analytics") {
    const res = await handleGetFeatureAnalytics(adminSupabase, auth, payload);
    if (!res.ok) return res;
    const d = res.data as any;
    headers = [
      "feature_id",
      "feature_key",
      "feature_name",
      "category",
      "is_internal_feature",
      "total_events",
      "prev_events",
      "access_count",
      "view_count",
      "execute_count",
      "export_count",
      "denied_count",
      "failed_count",
      "active_users",
      "active_orgs",
      "entitled_users",
      "adoption_rate_pct",
      "trend_delta_pct",
      "avg_duration_ms",
      "ai_credits_used",
      "last_used_at"
    ];
    rows = Array.isArray(d?.features) ? d.features : [];
  } else {
    return {
      ok: false,
      status: 400,
      code: "FUIM_INVALID_INPUT",
      message: `Unsupported export dataset "${dataset}".`
    };
  }

  const content = format === "json" ? JSON.stringify(rows, null, 2) : toCsvString(headers, rows);
  const mimeType = format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8";
  const filename = `revos-fuim-${dataset}-${stamp}.${format}`;

  await recordFuimAudit(adminSupabase, {
    actorUserId: auth.userId,
    action: "fuim_export_report",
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
    message: `Generated FUIM ${format.toUpperCase()} export (${rows.length} rows).`,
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
// 2. ON-DEMAND ROLLUP & SNAPSHOT RECONCILIATION
// =============================================================================
export const handleReconcileRollups = async (
  adminSupabase: SupabaseAdminLike,
  auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
  if (typeof adminSupabase.rpc !== "function") {
    return {
      ok: false,
      status: 500,
      code: "FUIM_INTERNAL_ERROR",
      message: "RPC client unavailable for FUIM rollup reconciliation."
    };
  }

  const win = resolveFuimDateWindow(payload);
  const captureSnapshot = payload?.capture_snapshot !== false;
  const snapshotDate = isValidIsoDateOnly(String(payload?.snapshot_date || "").trim())
    ? String(payload.snapshot_date).trim()
    : getPtTodayDateStr();

  const { data: rollupRes, error: rollupErr } = await adminSupabase.rpc(
    "refresh_fuim_daily_rollups",
    {
      p_start_date: win.startDatePt,
      p_end_date: win.endDatePt
    }
  );

  if (rollupErr) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: rollupErr.message || "Failed to refresh FUIM daily rollups."
    };
  }

  let snapshotRes: unknown = null;
  if (captureSnapshot) {
    const { data: snapData, error: snapErr } = await adminSupabase.rpc(
      "capture_fuim_entitlement_daily_snapshot",
      { p_snapshot_date: snapshotDate }
    );
    if (snapErr) {
      return {
        ok: false,
        status: 400,
        code: "FUIM_RPC_ERROR",
        message: snapErr.message || "Failed to capture FUIM entitlement daily snapshot."
      };
    }
    snapshotRes = snapData;
  }

  const [
    { count: catalogCount },
    { count: eventsCount },
    { count: rollupsCount },
    { count: snapshotsCount },
    { count: historyCount }
  ] = await Promise.all([
    adminSupabase.from("feature_catalog").select("id", { count: "exact", head: true }),
    adminSupabase.from("feature_usage_events").select("id", { count: "exact", head: true }),
    adminSupabase.from("fuim_daily_feature_rollups").select("bucket_key", { count: "exact", head: true }),
    adminSupabase.from("fuim_entitlement_daily_snapshots").select("snapshot_key", { count: "exact", head: true }),
    adminSupabase.from("fuim_entitlement_change_history").select("id", { count: "exact", head: true })
  ]);

  const diagnostics = {
    timezone: "America/Los_Angeles",
    reconciled_window_pt: {
      start_date_pt: win.startDatePt,
      end_date_pt: win.endDatePt
    },
    rollup_result: rollupRes,
    snapshot_result: snapshotRes,
    health_counts: {
      feature_catalog_rows: catalogCount ?? 0,
      feature_usage_events_rows: eventsCount ?? 0,
      daily_feature_rollups_rows: rollupsCount ?? 0,
      entitlement_snapshots_rows: snapshotsCount ?? 0,
      entitlement_change_history_rows: historyCount ?? 0
    }
  };

  await recordFuimAudit(adminSupabase, {
    actorUserId: auth.userId,
    action: "fuim_reconcile_rollups",
    details: diagnostics
  });

  return {
    ok: true,
    status: 200,
    message: "Reconciled FUIM daily rollups and entitlement snapshots.",
    data: diagnostics
  };
};

// =============================================================================
// 3. PREVIEW & PURGE HISTORICAL FUIM DATA (DATE RANGE + PASSWORD RE-AUTH)
// =============================================================================
export const ALLOWED_FUIM_PURGE_DATASETS = [
  "feature_usage_events",
  "fuim_daily_feature_rollups",
  "fuim_entitlement_daily_snapshots",
  "fuim_entitlement_change_history"
] as const;

export type PurgeFuimDataset = (typeof ALLOWED_FUIM_PURGE_DATASETS)[number];

const ALLOWED_FUIM_PURGE_DATASET_SET = new Set<string>(ALLOWED_FUIM_PURGE_DATASETS);

const parseFuimPurgeParams = (
  payload: Record<string, any> = {}
):
  | { ok: true; startDate: string; endDate: string; datasets: PurgeFuimDataset[] }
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
      message: "Select at least one FUIM dataset to preview or delete."
    };
  }

  const unique: PurgeFuimDataset[] = [];
  for (const item of rawDatasets) {
    const key = String(item || "").trim();
    if (!ALLOWED_FUIM_PURGE_DATASET_SET.has(key)) {
      return {
        ok: false,
        message: `Dataset "${key || "(empty)"}" is protected or invalid and cannot be purged.`
      };
    }
    if (!unique.includes(key as PurgeFuimDataset)) {
      unique.push(key as PurgeFuimDataset);
    }
  }

  return { ok: true, startDate, endDate, datasets: unique };
};

export const handlePreviewPurgeFuimData = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
  const parsed = parseFuimPurgeParams(payload);
  if (!parsed.ok) {
    return { ok: false, status: 400, code: "FUIM_INVALID_INPUT", message: parsed.message };
  }

  if (typeof adminSupabase.rpc !== "function") {
    return {
      ok: false,
      status: 500,
      code: "FUIM_INTERNAL_ERROR",
      message: "RPC client unavailable for FUIM data purge preview."
    };
  }

  const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc("purge_revos_fuim_data", {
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
      code: "FUIM_RPC_ERROR",
      message: rpcErr.message || "Failed to preview affected FUIM telemetry records."
    };
  }

  return {
    ok: true,
    status: 200,
    message: "Previewed historical FUIM telemetry records eligible for deletion.",
    data: rpcRes
  };
};

export const handlePurgeFuimData = async (
  adminSupabase: SupabaseAdminLike,
  auth: FuimAdminAuthContext,
  payload: Record<string, any> = {},
  reauthResult: { ok: true; issuedAt: number } | { ok: false; message: string }
): Promise<FuimHandlerResult> => {
  if (!reauthResult.ok) {
    await recordFuimAudit(adminSupabase, {
      actorUserId: auth.userId,
      action: "fuim_purge_denied",
      details: { reason: reauthResult.message }
    });
    return {
      ok: false,
      status: 403,
      code: "FUIM_REAUTH_REQUIRED",
      message: reauthResult.message
    };
  }

  const parsed = parseFuimPurgeParams(payload);
  if (!parsed.ok) {
    return { ok: false, status: 400, code: "FUIM_INVALID_INPUT", message: parsed.message };
  }

  const confirmationText = String(payload?.confirmation_text || "").trim();
  if (confirmationText !== "DELETE") {
    return {
      ok: false,
      status: 400,
      code: "FUIM_CONFIRMATION_REQUIRED",
      message: 'Please type "DELETE" to confirm permanent deletion.'
    };
  }

  if (typeof adminSupabase.rpc !== "function") {
    return {
      ok: false,
      status: 500,
      code: "FUIM_INTERNAL_ERROR",
      message: "RPC client unavailable for FUIM data purge."
    };
  }

  // Dry-run first to deterministically enforce current-month acknowledgment on server
  const { data: previewRes, error: previewErr } = await adminSupabase.rpc(
    "purge_revos_fuim_data",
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
      code: "FUIM_RPC_ERROR",
      message: previewErr.message || "Failed to validate FUIM purge scope."
    };
  }

  if (previewRes?.touches_current_month === true && payload?.acknowledge_current_month !== true) {
    await recordFuimAudit(adminSupabase, {
      actorUserId: auth.userId,
      action: "fuim_purge_denied",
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
      code: "FUIM_CURRENT_MONTH_ACK_REQUIRED",
      message:
        "This date range includes the current Pacific Time month. Please check the acknowledgment box confirming today's live entitlement denominator snapshot and protected tables remain unchanged."
    };
  }

  const { data: purgeRes, error: purgeErr } = await adminSupabase.rpc(
    "purge_revos_fuim_data",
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
      code: "FUIM_RPC_ERROR",
      message: purgeErr.message || "Failed to purge historical FUIM telemetry records."
    };
  }

  return {
    ok: true,
    status: 200,
    message: `Deleted ${Number(purgeRes?.total_rows || 0).toLocaleString()} historical FUIM record(s).`,
    data: purgeRes
  };
};
