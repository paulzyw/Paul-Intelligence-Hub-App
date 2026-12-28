/**
 * Shared Non-Blocking FUIM Telemetry Logger for RevOS Edge Functions.
 * Never throws or blocks primary commercial execution if telemetry storage fails.
 */

export type FuimServerEventType = "ACCESS" | "VIEW" | "EXECUTE" | "EXPORT" | "DENIED";

export interface FuimServerLogParams {
  userId?: string | null;
  featureIdentifier: string;
  eventType: FuimServerEventType;
  sourceSurface?: "backend_edge" | "client_verified" | "db_trigger";
  executionStatus?: "success" | "denied" | "failed";
  denialReason?: string | null;
  actionName?: string | null;
  organizationId?: string | null;
  traceId?: string | null;
  resourceId?: string | null;
  durationMs?: number | null;
  aiCreditsUsed?: number | null;
  metadata?: Record<string, unknown>;
}

export const logFuimEvent = async (
  adminSupabase: any,
  params: FuimServerLogParams
): Promise<void> => {
  try {
    if (!adminSupabase || !params?.featureIdentifier) return;
    const cleanUid = String(params.userId || "").trim();
    if (!cleanUid || cleanUid === "workspace_default") return;

    const cleanOrgId = String(params.organizationId || "").trim() || null;
    const cleanFeature = String(params.featureIdentifier || "").trim();
    const cleanType = params.eventType || "EXECUTE";
    const cleanStatus =
      params.executionStatus || (cleanType === "DENIED" ? "denied" : "success");
    const cleanDuration =
      typeof params.durationMs === "number" && Number.isFinite(params.durationMs)
        ? Math.max(0, Math.round(params.durationMs))
        : null;
    const cleanCredits =
      typeof params.aiCreditsUsed === "number" && Number.isFinite(params.aiCreditsUsed)
        ? Math.max(0, params.aiCreditsUsed)
        : 0;

    if (typeof adminSupabase.rpc === "function") {
      const { data, error } = await adminSupabase.rpc("record_fuim_feature_event", {
        p_user_id: cleanUid,
        p_feature_identifier: cleanFeature,
        p_event_type: cleanType,
        p_source_surface: params.sourceSurface || "backend_edge",
        p_execution_status: cleanStatus,
        p_denial_reason: params.denialReason ? String(params.denialReason).slice(0, 500) : null,
        p_action_name: String(params.actionName || "unknown").slice(0, 120),
        p_organization_id: cleanOrgId,
        p_trace_id: params.traceId ? String(params.traceId).slice(0, 120) : null,
        p_resource_id: params.resourceId ? String(params.resourceId).slice(0, 120) : null,
        p_duration_ms: cleanDuration,
        p_ai_credits_used: cleanCredits,
        p_metadata: params.metadata ?? {}
      });
      if (!error && data?.recorded === true) return;
    }

    // Fallback direct insert when RPC is mocked or unavailable
    await adminSupabase.from("feature_usage_events").insert({
      user_id: cleanUid,
      organization_id: cleanOrgId,
      feature_id: cleanFeature,
      feature_key: cleanFeature,
      event_type: cleanType,
      source_surface: params.sourceSurface || "backend_edge",
      execution_status: cleanStatus,
      denial_reason: params.denialReason ? String(params.denialReason).slice(0, 500) : null,
      action_name: String(params.actionName || "unknown").slice(0, 120),
      trace_id: params.traceId ? String(params.traceId).slice(0, 120) : null,
      resource_id: params.resourceId ? String(params.resourceId).slice(0, 120) : null,
      duration_ms: cleanDuration,
      ai_credits_used: cleanCredits,
      metadata: params.metadata ?? {}
    });
  } catch {
    // Strictly non-blocking: telemetry failure must never interrupt RevOS engine responses
  }
};
