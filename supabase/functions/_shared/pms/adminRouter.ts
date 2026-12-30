import { requireAuthenticatedPmsAdmin } from "./auth.ts";
import { inspectUoamsCapabilities, readLiveEfmeAndCatalog } from "./efmeUoamsReader.ts";
import { invalidatePublicPricingCache } from "./publicPricingService.ts";
import { reconcilePmsSourceData } from "./reconciliationService.ts";
import {
  PMS_CORS_HEADERS,
  jsonErr,
  jsonOk,
  type PmsErrorCode,
  type PmsPermissionKey,
  type SupabaseAdminLike
} from "./types.ts";
import {
  createOrClonePricingVersion,
  deleteDraftPricingVersion,
  getPmsAdminOverview,
  getPricingAuditLogs,
  getPricingVersionHistory,
  initializeDraftScaffold,
  mutateDraftConfiguration,
  seedInitialDraftVersion,
  syncMissingCatalogPresentations,
  updateDraftVersionMetadata,
  updateGovernanceSettings,
  type ServiceResult
} from "./versionService.ts";
import {
  approvePricingVersion,
  publishPricingVersion,
  transitionPricingVersionState,
  validatePricingVersion,
  withdrawPricingPublication
} from "./workflowService.ts";

const resolveRequiredPermissionForAction = (
  action: string,
  payload: Record<string, any>
): PmsPermissionKey => {
  switch (action) {
    case "get-pms-admin-data":
    case "get-live-efme-uoams":
      return "pms.view";
    case "seed-initial-draft":
    case "create-pricing-version":
    case "restore-version-as-draft":
      return "pms.create_version";
    case "delete-draft-version":
    case "update-version-metadata":
    case "initialize-draft-scaffold":
    case "sync-missing-catalog-presentations":
    case "revert-version-to-draft":
    case "archive-pricing-version":
      return "pms.edit_draft";
    case "update-pricing-configuration": {
      const entityType = String(payload?.entity_type || "").toUpperCase();
      return entityType === "PAGE_CONTENT" ? "pms.manage_content" : "pms.edit_draft";
    }
    case "manage-pricing-content":
      return "pms.manage_content";
    case "update-governance-settings":
      return "pms.manage_settings";
    case "get-pricing-version-history":
      return "pms.view_history";
    case "get-pricing-audit-logs":
      return "pms.view_audit";
    case "validate-pricing-version":
      return "pms.validate";
    case "reconcile-pms-source-data":
      return "pms.reconcile";
    case "approve-pricing-version":
      return "pms.approve";
    case "publish-pricing-version":
    case "invalidate-public-cache":
      return "pms.publish";
    case "withdraw-pricing-publication":
      return "pms.withdraw";
    default:
      return "pms.view";
  }
};

const toHttpResponse = (res: ServiceResult): Response => {
  if (res.ok) {
    return jsonOk(res.data ?? null, res.message, res.status || 200);
  }
  return jsonErr(
    (res.code as PmsErrorCode) || "PMS_INTERNAL_ERROR",
    res.message,
    res.status || 400,
    res.details || []
  );
};

export const handlePmsAdminRequest = async (
  req: Request,
  adminSupabase: SupabaseAdminLike,
  anonKey: string
): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: PMS_CORS_HEADERS });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return jsonErr("PMS_INVALID_INPUT", "Only GET and POST requests are supported.", 405);
  }

  let action = "get-pms-admin-data";
  let payload: Record<string, any> = {};

  if (req.method === "GET") {
    const url = new URL(req.url);
    action = url.searchParams.get("action") || "get-pms-admin-data";
    payload = {
      pricing_version_id: url.searchParams.get("pricing_version_id") || undefined,
      auto_seed: url.searchParams.get("auto_seed") === "true"
    };
  } else {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return jsonErr("PMS_INVALID_INPUT", "Request body must be valid JSON.", 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonErr("PMS_INVALID_INPUT", "Request body must be a JSON object.", 400);
    }
    action = String(body?.action || "get-pms-admin-data").trim();
    payload =
      body?.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
        ? body.payload
        : body;
  }

  const requiredPermission = resolveRequiredPermissionForAction(action, payload);
  const auth = await requireAuthenticatedPmsAdmin(
    req,
    adminSupabase,
    anonKey,
    requiredPermission,
    { actionType: `PMS_ACTION_${action.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}` }
  );

  if (!auth.ok) {
    return jsonErr(auth.code, auth.message, auth.status);
  }

  try {
    switch (action) {
      case "get-pms-admin-data":
        return toHttpResponse(await getPmsAdminOverview(adminSupabase, auth, payload));

      case "get-live-efme-uoams": {
        const [efme, uoams] = await Promise.all([
          readLiveEfmeAndCatalog(adminSupabase, {
            hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
          }),
          inspectUoamsCapabilities(adminSupabase, payload.pricing_version_id || null)
        ]);
        return jsonOk({ efme, uoams }, "Live EFME, Feature Catalog, and UOAMS data retrieved.");
      }

      case "seed-initial-draft":
        return toHttpResponse(await seedInitialDraftVersion(adminSupabase, auth, payload));

      case "create-pricing-version":
        return toHttpResponse(await createOrClonePricingVersion(adminSupabase, auth, payload));

      case "delete-draft-version":
        return toHttpResponse(await deleteDraftPricingVersion(adminSupabase, auth, payload));

      case "update-version-metadata":
        return toHttpResponse(await updateDraftVersionMetadata(adminSupabase, auth, payload));

      case "initialize-draft-scaffold":
        return toHttpResponse(await initializeDraftScaffold(adminSupabase, auth, payload));

      case "sync-missing-catalog-presentations":
        return toHttpResponse(await syncMissingCatalogPresentations(adminSupabase, auth, payload));

      case "update-pricing-configuration":
        return toHttpResponse(await mutateDraftConfiguration(adminSupabase, auth, payload));

      case "manage-pricing-content":
        return toHttpResponse(
          await mutateDraftConfiguration(adminSupabase, auth, {
            ...payload,
            entity_type: "PAGE_CONTENT"
          })
        );

      case "update-governance-settings": {
        const res = await updateGovernanceSettings(adminSupabase, auth, payload);
        if (res.ok) invalidatePublicPricingCache();
        return toHttpResponse(res);
      }

      case "get-pricing-version-history":
        return toHttpResponse(await getPricingVersionHistory(adminSupabase, payload));

      case "get-pricing-audit-logs":
        return toHttpResponse(await getPricingAuditLogs(adminSupabase, payload));

      case "reconcile-pms-source-data":
        return toHttpResponse(await reconcilePmsSourceData(adminSupabase, auth, payload));

      case "validate-pricing-version":
        return toHttpResponse(await validatePricingVersion(adminSupabase, auth, payload));

      case "approve-pricing-version":
        return toHttpResponse(await approvePricingVersion(adminSupabase, auth, payload));

      case "publish-pricing-version":
        return toHttpResponse(await publishPricingVersion(adminSupabase, auth, payload));

      case "withdraw-pricing-publication":
        return toHttpResponse(await withdrawPricingPublication(adminSupabase, auth, payload));

      case "revert-version-to-draft":
        return toHttpResponse(
          await transitionPricingVersionState(adminSupabase, auth, {
            ...payload,
            target_action: "REVERT_TO_DRAFT"
          })
        );

      case "archive-pricing-version":
        return toHttpResponse(
          await transitionPricingVersionState(adminSupabase, auth, {
            ...payload,
            target_action: "ARCHIVE"
          })
        );

      case "restore-version-as-draft":
        return toHttpResponse(
          await transitionPricingVersionState(adminSupabase, auth, {
            ...payload,
            target_action: "RESTORE_AS_DRAFT"
          })
        );

      case "invalidate-public-cache":
        invalidatePublicPricingCache();
        return jsonOk({ invalidated: true }, "Public pricing cache invalidated.");

      default:
        return jsonErr("PMS_INVALID_INPUT", `Unknown PMS admin action "${action}".`, 400);
    }
  } catch (err: any) {
    return jsonErr(
      "PMS_INTERNAL_ERROR",
      err?.message || "Unexpected internal PMS admin failure.",
      500
    );
  }
};
