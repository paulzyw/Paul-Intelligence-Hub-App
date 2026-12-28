import {
  requireAuthenticatedFuimAdmin,
  requireAuthenticatedFuimTracker,
  verifyFreshPasswordReauth
} from "./auth.ts";
import {
  handleGetAccountTierAnalytics,
  handleGetFeatureAnalytics,
  handleGetFilterMetadata,
  handleGetHeatmapMatrix,
  handleGetOrganizationAnalytics,
  handleGetOverview,
  handleGetUserAnalytics,
  handleGetUserDetail,
  handleListAuditEvents
} from "./handlersAnalytics.ts";
import {
  handleExportFuimReport,
  handlePreviewPurgeFuimData,
  handlePurgeFuimData,
  handleReconcileRollups
} from "./handlersOps.ts";
import { handleTrackClientEvent } from "./handlersTracking.ts";
import {
  FUIM_CORS_HEADERS,
  jsonErr,
  toHttpResponse,
  type FuimPermissionKey,
  type SupabaseAdminLike
} from "./types.ts";

export * from "./types.ts";
export * from "./utils.ts";
export * from "./auth.ts";
export * from "./handlersTracking.ts";
export * from "./handlersAnalytics.ts";
export * from "./handlersOps.ts";

const ADMIN_ACTION_PERMISSION_MAP: Record<string, FuimPermissionKey> = {
  "get-filter-metadata": "fuim.view",
  "get-overview": "fuim.view",
  "get-feature-analytics": "fuim.view",
  "get-heatmap-matrix": "fuim.view",
  "get-account-tier-analytics": "fuim.view",
  "get-organization-analytics": "fuim.view",
  "get-user-analytics": "fuim.view",
  "get-user-detail": "fuim.view",
  "list-audit-events": "fuim.view",
  "export-fuim-report": "fuim.export",
  "reconcile-rollups": "fuim.reconcile",
  "preview-purge-fuim-data": "fuim.purge",
  "purge-fuim-data": "fuim.purge"
};

export const handleFeatureUsageMonitoringRequest = async (
  req: Request,
  adminSupabase: SupabaseAdminLike,
  anonKey: string
): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: FUIM_CORS_HEADERS });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();
    const payload =
      body?.payload && typeof body.payload === "object"
        ? (body.payload as Record<string, unknown>)
        : (body as Record<string, unknown>);

    // 1. Authenticated user telemetry ingestion endpoint (all 7 active roles)
    if (action === "track-client-event") {
      const trackerAuth = await requireAuthenticatedFuimTracker(
        req,
        adminSupabase,
        anonKey,
        { actionType: action }
      );
      if (!trackerAuth.ok) {
        return jsonErr(trackerAuth.code, trackerAuth.message, trackerAuth.status);
      }
      return toHttpResponse(await handleTrackClientEvent(adminSupabase, trackerAuth, payload));
    }

    // 2. Super Admin FUIM intelligence, export, reconcile & purge endpoints (PA-002 only)
    const requiredPermission = ADMIN_ACTION_PERMISSION_MAP[action] || "fuim.view";
    const auth = await requireAuthenticatedFuimAdmin(
      req,
      adminSupabase,
      anonKey,
      requiredPermission,
      { actionType: action || "UNKNOWN_ACTION" }
    );
    if (!auth.ok) {
      return jsonErr(auth.code, auth.message, auth.status);
    }

    // Defense-in-depth scope override rejection
    if (
      payload?.scope_mode &&
      String(payload.scope_mode).trim().toLowerCase() !== "platform"
    ) {
      return jsonErr(
        "FUIM_FORBIDDEN",
        "Forbidden: scope_mode override is not permitted on FUIM console endpoints.",
        403
      );
    }

    switch (action) {
      case "get-filter-metadata":
        return toHttpResponse(await handleGetFilterMetadata(adminSupabase, auth, payload));
      case "get-overview":
        return toHttpResponse(await handleGetOverview(adminSupabase, auth, payload));
      case "get-feature-analytics":
        return toHttpResponse(await handleGetFeatureAnalytics(adminSupabase, auth, payload));
      case "get-heatmap-matrix":
        return toHttpResponse(await handleGetHeatmapMatrix(adminSupabase, auth, payload));
      case "get-account-tier-analytics":
        return toHttpResponse(await handleGetAccountTierAnalytics(adminSupabase, auth, payload));
      case "get-organization-analytics":
        return toHttpResponse(await handleGetOrganizationAnalytics(adminSupabase, auth, payload));
      case "get-user-analytics":
        return toHttpResponse(await handleGetUserAnalytics(adminSupabase, auth, payload));
      case "get-user-detail":
        return toHttpResponse(await handleGetUserDetail(adminSupabase, auth, payload));
      case "list-audit-events":
        return toHttpResponse(await handleListAuditEvents(adminSupabase, auth, payload));
      case "export-fuim-report":
        return toHttpResponse(await handleExportFuimReport(adminSupabase, auth, payload));
      case "reconcile-rollups":
        return toHttpResponse(await handleReconcileRollups(adminSupabase, auth, payload));
      case "preview-purge-fuim-data":
        return toHttpResponse(await handlePreviewPurgeFuimData(adminSupabase, auth, payload));
      case "purge-fuim-data": {
        const reauthCheck = verifyFreshPasswordReauth(req);
        return toHttpResponse(await handlePurgeFuimData(adminSupabase, auth, payload, reauthCheck));
      }
      default:
        return jsonErr(
          "FUIM_INVALID_INPUT",
          `Unsupported Feature Usage Monitoring action "${action}".`,
          400
        );
    }
  } catch (err: any) {
    return jsonErr(
      "FUIM_INTERNAL_ERROR",
      err?.message || "Unexpected internal failure in feature-usage-monitoring.",
      500
    );
  }
};
