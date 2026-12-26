import type { SupabaseAdminLike } from "./types.ts";

const REDACTED_KEYS = new Set([
  "authorization",
  "token",
  "access_token",
  "refresh_token",
  "password",
  "secret",
  "service_role_key",
  "supabase_service_role_key",
  "api_key"
]);

export const sanitizeAuditPayload = (raw: unknown): unknown => {
  if (raw === null || raw === undefined) return null;
  if (Array.isArray(raw)) return raw.map(sanitizeAuditPayload);
  if (typeof raw === "object") {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        clean[key] = "[REDACTED]";
      } else {
        clean[key] = sanitizeAuditPayload(val);
      }
    }
    return clean;
  }
  return raw;
};

export interface RecordPmsAuditParams {
  pricingVersionId?: string | null;
  actorUserId?: string | null;
  actorRole?: string | null;
  actionType: string;
  entityType: string;
  entityId?: string | null;
  result?: "SUCCESS" | "DENIED" | "FAILED";
  reason?: string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
  /**
   * DOC-10 §19.4: critical commercial/governance operations must fail if audit
   * persistence fails; security probe logging should remain non-blocking.
   */
  strict?: boolean;
}

export const recordPmsAuditEvent = async (
  adminSupabase: SupabaseAdminLike,
  params: RecordPmsAuditParams
): Promise<{ ok: boolean; id?: string; error?: string }> => {
  try {
    const sanitizedOld = sanitizeAuditPayload(params.oldValues ?? null);
    const sanitizedNew = sanitizeAuditPayload(params.newValues ?? null);
    const sanitizedMeta = (sanitizeAuditPayload(params.metadata ?? {}) || {}) as Record<string, unknown>;

    const { data, error } = await adminSupabase
      .from("pms_audit_events")
      .insert({
        pricing_version_id: params.pricingVersionId ?? null,
        actor_user_id: params.actorUserId ?? null,
        actor_role: params.actorRole ?? null,
        action_type: params.actionType,
        entity_type: params.entityType,
        entity_id: params.entityId ?? null,
        result: params.result ?? "SUCCESS",
        reason: params.reason ?? null,
        old_values: sanitizedOld,
        new_values: sanitizedNew,
        metadata: sanitizedMeta
      })
      .select("id")
      .maybeSingle();

    if (error) {
      if (params.strict) {
        return { ok: false, error: error.message };
      }
      return { ok: false, error: error.message };
    }

    // Also mirror into platform revos_auth_audit_logs for unified audit traceability
    try {
      await adminSupabase.from("revos_auth_audit_logs").insert({
        actor_user_id: params.actorUserId ?? null,
        target_user_id: null,
        action: `PMS_${params.actionType}`,
        details: {
          pricing_version_id: params.pricingVersionId ?? null,
          entity_type: params.entityType,
          entity_id: params.entityId ?? null,
          result: params.result ?? "SUCCESS",
          reason: params.reason ?? null,
          ...sanitizedMeta
        }
      });
    } catch {
      // Non-blocking secondary mirror so primary pms_audit_events remains canonical
    }

    return { ok: true, id: data?.id ? String(data.id) : undefined };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Failed to record PMS audit event." };
  }
};
