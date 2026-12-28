import { requireAuthenticatedMonitoringAdmin, verifyFreshPasswordReauth } from "./auth.ts";
import {
  handleGetAiCreditAnalytics,
  handleGetOrgUsageDetail,
  handleGetOverview,
  handleGetResourceConsumption,
  handleListOrgUsage
} from "./handlersCore.ts";
import {
  handleCaptureStorageSnapshot,
  handleExportReport,
  handleGetStorageMetrics,
  handleListTransactions,
  handlePreviewPurgeMonitoringData,
  handlePurgeMonitoringData,
  handleRunReconciliation,
  handleUpdateStorageQuotas
} from "./handlersOps.ts";
import {
  MONITORING_CORS_HEADERS,
  jsonErr,
  toHttpResponse,
  type MonitoringPermissionKey,
  type SupabaseAdminLike
} from "./types.ts";

export * from "./types.ts";
export * from "./utils.ts";
export * from "./auth.ts";
export * from "./handlersCore.ts";
export * from "./handlersOps.ts";

const ACTION_PERMISSION_MAP: Record<string, MonitoringPermissionKey> = {
  "get-overview": "monitoring.view",
  "get-ai-credit-analytics": "monitoring.view",
  "get-resource-consumption": "monitoring.view",
  "list-org-usage": "monitoring.view",
  "get-org-usage-detail": "monitoring.view",
  "get-storage-metrics": "monitoring.view",
  "capture-storage-snapshot": "monitoring.capture_storage",
  "update-storage-quotas": "monitoring.capture_storage",
  "list-transactions": "monitoring.view",
  "run-reconciliation": "monitoring.reconcile",
  "export-report": "monitoring.export",
  "preview-purge-monitoring-data": "monitoring.purge",
  "purge-monitoring-data": "monitoring.purge"
};

export const handleEntitlementMonitoringRequest = async (
  req: Request,
  adminSupabase: SupabaseAdminLike,
  anonKey: string
): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: MONITORING_CORS_HEADERS });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();
    const payload =
      body?.payload && typeof body.payload === "object"
        ? (body.payload as Record<string, unknown>)
        : (body as Record<string, unknown>);

    const requiredPermission = ACTION_PERMISSION_MAP[action] || "monitoring.view";

    const auth = await requireAuthenticatedMonitoringAdmin(
      req,
      adminSupabase,
      anonKey,
      requiredPermission,
      { actionType: action || "UNKNOWN_ACTION" }
    );
    if (!auth.ok) {
      return jsonErr(auth.code, auth.message, auth.status);
    }

    // Strict defense-in-depth scope check: reject forged client-supplied scope overrides
    if (
      payload?.scope_mode &&
      String(payload.scope_mode).trim().toLowerCase() !== "platform" &&
      auth.callerRole !== "super_admin"
    ) {
      return jsonErr(
        "MONITORING_FORBIDDEN",
        "Forbidden: scope override attempted without super_admin authority.",
        403
      );
    }

    switch (action) {
      case "get-overview":
        return toHttpResponse(await handleGetOverview(adminSupabase, auth, payload));
      case "get-ai-credit-analytics":
        return toHttpResponse(await handleGetAiCreditAnalytics(adminSupabase, auth, payload));
      case "get-resource-consumption":
        return toHttpResponse(await handleGetResourceConsumption(adminSupabase, auth, payload));
      case "list-org-usage":
        return toHttpResponse(await handleListOrgUsage(adminSupabase, auth, payload));
      case "get-org-usage-detail":
        return toHttpResponse(await handleGetOrgUsageDetail(adminSupabase, auth, payload));
      case "get-storage-metrics":
        return toHttpResponse(await handleGetStorageMetrics(adminSupabase, auth, payload));
      case "capture-storage-snapshot":
        return toHttpResponse(await handleCaptureStorageSnapshot(adminSupabase, auth, payload));
      case "update-storage-quotas":
        return toHttpResponse(await handleUpdateStorageQuotas(adminSupabase, auth, payload));
      case "list-transactions":
        return toHttpResponse(await handleListTransactions(adminSupabase, auth, payload));
      case "run-reconciliation":
        return toHttpResponse(await handleRunReconciliation(adminSupabase, auth, payload));
      case "export-report":
        return toHttpResponse(await handleExportReport(adminSupabase, auth, payload));
      case "preview-purge-monitoring-data":
        return toHttpResponse(await handlePreviewPurgeMonitoringData(adminSupabase, auth, payload));
      case "purge-monitoring-data": {
        const reauthCheck = verifyFreshPasswordReauth(req);
        return toHttpResponse(await handlePurgeMonitoringData(adminSupabase, auth, payload, reauthCheck));
      }
      default:
        return jsonErr(
          "MONITORING_INVALID_INPUT",
          `Unsupported Entitlement Monitoring action "${action}".`,
          400
        );
    }
  } catch (err: any) {
    return jsonErr(
      "MONITORING_INTERNAL_ERROR",
      err?.message || "Unexpected internal failure in entitlement-monitoring.",
      500
    );
  }
};
