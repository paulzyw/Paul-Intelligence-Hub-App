import {
  CLIENT_ALLOWED_EVENT_TYPES,
  INTERNAL_FUIM_FEATURE_IDS,
  INTERNAL_FUIM_ROLES,
  type FuimEventType,
  type FuimHandlerResult,
  type FuimTrackerAuthContext,
  type SupabaseAdminLike
} from "./types.ts";
import { recordFuimAudit } from "./utils.ts";

const CLIENT_EVENT_ALLOWED_SET = new Set<string>(CLIENT_ALLOWED_EVENT_TYPES);

export const FUIM_CLIENT_MAX_BATCH_SIZE = 20;
export const FUIM_CLIENT_MAX_EVENTS_PER_MINUTE = 60;
export const FUIM_CLIENT_DEDUP_WINDOW_SECONDS = 30;

interface NormalizedClientEventInput {
  featureIdentifier: string;
  eventType: FuimEventType;
  actionName: string;
  resourceId: string | null;
  traceId: string | null;
  denialReason: string | null;
  durationMs: number | null;
  metadata: Record<string, unknown>;
}

const sanitizeShortText = (val: unknown, maxLen: number): string | null => {
  const s = String(val ?? "").trim();
  if (!s) return null;
  return s.slice(0, maxLen);
};

const detectIdentitySpoof = (
  auth: FuimTrackerAuthContext,
  candidate: Record<string, any> | null | undefined
): string | null => {
  if (!candidate || typeof candidate !== "object") return null;

  const suppliedUser = sanitizeShortText(
    candidate.user_id ?? candidate.actor_user_id ?? candidate.created_by,
    128
  );
  if (suppliedUser && suppliedUser !== auth.userId) {
    return `Forbidden: client telemetry attempted to spoof user_id (${suppliedUser}).`;
  }

  const suppliedRole = sanitizeShortText(candidate.user_role ?? candidate.role, 64);
  if (suppliedRole && suppliedRole.toLowerCase() !== auth.callerRole) {
    return `Forbidden: client telemetry attempted to spoof user_role (${suppliedRole}).`;
  }

  const suppliedOrg = sanitizeShortText(candidate.organization_id ?? candidate.org_id, 128);
  if (suppliedOrg && suppliedOrg !== (auth.orgId || "")) {
    return `Forbidden: client telemetry attempted to spoof organization_id (${suppliedOrg}).`;
  }

  return null;
};

const parseClientEventItem = (
  item: Record<string, any>
): { ok: true; value: NormalizedClientEventInput } | { ok: false; message: string } => {
  const featureIdentifier =
    sanitizeShortText(item?.feature_id ?? item?.feature_key ?? item?.feature, 120) || "";
  if (!featureIdentifier) {
    return { ok: false, message: "Each client telemetry event requires a feature_id or feature_key." };
  }

  const rawType = String(item?.event_type || "").trim().toUpperCase();
  if (!CLIENT_EVENT_ALLOWED_SET.has(rawType)) {
    return {
      ok: false,
      message: `Unsupported client telemetry event_type "${rawType || "(empty)"}". Allowed client events: ACCESS, VIEW, EXPORT, DENIED.`
    };
  }

  const actionName =
    sanitizeShortText(item?.action_name ?? item?.action, 120) || `client_${rawType.toLowerCase()}`;
  const resourceId = sanitizeShortText(item?.resource_id, 120);
  const traceId = sanitizeShortText(item?.trace_id, 120);
  const denialReason =
    rawType === "DENIED" ? sanitizeShortText(item?.denial_reason ?? item?.reason, 300) : null;

  let durationMs: number | null = null;
  if (item?.duration_ms !== undefined && item?.duration_ms !== null && item?.duration_ms !== "") {
    const parsed = Number(item.duration_ms);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 3_600_000) {
      return { ok: false, message: "duration_ms must be between 0 and 3,600,000 ms." };
    }
    durationMs = Math.round(parsed);
  }

  const rawMeta =
    item?.metadata && typeof item.metadata === "object" && !Array.isArray(item.metadata)
      ? (item.metadata as Record<string, unknown>)
      : {};
  const serializedMeta = JSON.stringify(rawMeta);
  const metadata: Record<string, unknown> =
    serializedMeta.length <= 2048 ? rawMeta : { truncated: true, route: sanitizeShortText(rawMeta.route, 160) };

  return {
    ok: true,
    value: {
      featureIdentifier,
      eventType: rawType as FuimEventType,
      actionName,
      resourceId,
      traceId,
      denialReason,
      durationMs,
      metadata
    }
  };
};

export const handleTrackClientEvent = async (
  adminSupabase: SupabaseAdminLike,
  auth: FuimTrackerAuthContext,
  payload: Record<string, any> = {},
  nowMs: number = Date.now()
): Promise<FuimHandlerResult> => {
  // 1. Reject forged client identity overrides
  const topLevelSpoof = detectIdentitySpoof(auth, payload);
  if (topLevelSpoof) {
    await recordFuimAudit(adminSupabase, {
      actorUserId: auth.userId,
      action: "fuim_tracking_spoof_denied",
      details: { reason: topLevelSpoof }
    });
    return { ok: false, status: 403, code: "FUIM_FORBIDDEN", message: topLevelSpoof };
  }

  const rawItems: Array<Record<string, any>> = Array.isArray(payload?.events)
    ? payload.events
    : [payload];

  if (rawItems.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_INVALID_INPUT",
      message: "At least one telemetry event is required."
    };
  }
  if (rawItems.length > FUIM_CLIENT_MAX_BATCH_SIZE) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_INVALID_INPUT",
      message: `Client telemetry batch cannot exceed ${FUIM_CLIENT_MAX_BATCH_SIZE} events per request.`
    };
  }

  const normalizedItems: NormalizedClientEventInput[] = [];
  for (const item of rawItems) {
    const itemSpoof = detectIdentitySpoof(auth, item);
    if (itemSpoof) {
      await recordFuimAudit(adminSupabase, {
        actorUserId: auth.userId,
        action: "fuim_tracking_spoof_denied",
        details: { reason: itemSpoof }
      });
      return { ok: false, status: 403, code: "FUIM_FORBIDDEN", message: itemSpoof };
    }
    const parsed = parseClientEventItem(item);
    if (!parsed.ok) {
      return { ok: false, status: 400, code: "FUIM_INVALID_INPUT", message: parsed.message };
    }
    normalizedItems.push(parsed.value);
  }

  // 2. Dynamically validate all feature identifiers against public.feature_catalog (all 31+ features)
  const { data: catalogRows, error: catalogErr } = await adminSupabase
    .from("feature_catalog")
    .select("id, feature_key, feature_name, category");

  if (catalogErr || !Array.isArray(catalogRows)) {
    return {
      ok: false,
      status: 500,
      code: "FUIM_INTERNAL_ERROR",
      message: catalogErr?.message || "Failed to load feature catalog for telemetry validation."
    };
  }

  const catalogLookup = new Map<string, { id: string; feature_key: string; feature_name: string }>();
  for (const fc of catalogRows) {
    const id = String(fc?.id || "").trim();
    const key = String(fc?.feature_key || "").trim();
    const name = String(fc?.feature_name || id);
    if (!id) continue;
    const entry = { id, feature_key: key || id, feature_name: name };
    catalogLookup.set(id.toLowerCase(), entry);
    if (key) {
      catalogLookup.set(key.toLowerCase(), entry);
      catalogLookup.set(`feature.${key.toLowerCase()}`, entry);
    }
  }

  const resolvedEvents: Array<NormalizedClientEventInput & { featureId: string; featureKey: string }> = [];
  for (const ev of normalizedItems) {
    const found = catalogLookup.get(ev.featureIdentifier.toLowerCase());
    if (!found) {
      return {
        ok: false,
        status: 400,
        code: "FUIM_INVALID_INPUT",
        message: `Unknown feature identifier "${ev.featureIdentifier}" in feature_catalog.`
      };
    }
    resolvedEvents.push({ ...ev, featureId: found.id, featureKey: found.feature_key });
  }

  // 3. Anti-flood rate limit + deduplication guard (server-side 60s sliding window)
  const oneMinuteAgoIso = new Date(nowMs - 60_000).toISOString();
  const dedupCutoffMs = nowMs - FUIM_CLIENT_DEDUP_WINDOW_SECONDS * 1000;

  const { data: recentRows } = await adminSupabase
    .from("feature_usage_events")
    .select("feature_id, event_type, action_name, resource_id, event_ts")
    .eq("user_id", auth.userId)
    .gte("event_ts", oneMinuteAgoIso)
    .order("event_ts", { ascending: false })
    .limit(100);

  const recentEvents = Array.isArray(recentRows) ? recentRows : [];
  const recentKeys = new Set<string>();
  for (const row of recentEvents) {
    const rowTs = Date.parse(String(row?.event_ts || ""));
    if (Number.isFinite(rowTs) && rowTs >= dedupCutoffMs) {
      const k = `${String(row?.feature_id || "")}|${String(row?.event_type || "").toUpperCase()}|${String(row?.action_name || "")}|${String(row?.resource_id || "")}`;
      recentKeys.add(k);
    }
  }

  let recentMinuteCount = recentEvents.length;
  const recorded: Array<{ feature_id: string; event_type: FuimEventType; event_id?: string | null }> = [];
  let deduplicatedCount = 0;

  for (const ev of resolvedEvents) {
    const dedupKey = `${ev.featureId}|${ev.eventType}|${ev.actionName}|${ev.resourceId || ""}`;
    if (recentKeys.has(dedupKey)) {
      deduplicatedCount += 1;
      continue;
    }

    if (recentMinuteCount >= FUIM_CLIENT_MAX_EVENTS_PER_MINUTE) {
      return {
        ok: false,
        status: 429,
        code: "FUIM_RATE_LIMITED",
        message: `Client telemetry rate limit exceeded (max ${FUIM_CLIENT_MAX_EVENTS_PER_MINUTE} events per minute).`
      };
    }

    const enrichedMeta = {
      ...ev.metadata,
      verified_by: "feature-usage-monitoring",
      caller_role: auth.callerRole
    };

    let eventId: string | null = null;
    let recordedViaRpc = false;

    if (typeof adminSupabase.rpc === "function") {
      const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc(
        "record_fuim_feature_event",
        {
          p_user_id: auth.userId,
          p_feature_identifier: ev.featureId,
          p_event_type: ev.eventType,
          p_source_surface: "client_verified",
          p_execution_status: ev.eventType === "DENIED" ? "denied" : "success",
          p_denial_reason: ev.denialReason,
          p_action_name: ev.actionName,
          p_organization_id: auth.orgId,
          p_trace_id: ev.traceId,
          p_resource_id: ev.resourceId,
          p_duration_ms: ev.durationMs,
          p_ai_credits_used: 0,
          p_metadata: enrichedMeta
        }
      );

      if (!rpcErr && rpcRes && rpcRes.recorded === true) {
        recordedViaRpc = true;
        eventId = rpcRes.event_id ? String(rpcRes.event_id) : null;
      } else if (rpcErr && !/not\s+found|unimplemented/i.test(String(rpcErr.message || ""))) {
        return {
          ok: false,
          status: 500,
          code: "FUIM_RPC_ERROR",
          message: rpcErr.message || "Failed to record client telemetry event."
        };
      }
    }

    if (!recordedViaRpc) {
      const ptNow = new Date(nowMs);
      const isInternal =
        INTERNAL_FUIM_ROLES.has(auth.callerRole) || INTERNAL_FUIM_FEATURE_IDS.has(ev.featureId);

      const { data: insertedRow, error: insertErr } = await adminSupabase
        .from("feature_usage_events")
        .insert({
          event_ts: ptNow.toISOString(),
          user_id: auth.userId,
          organization_id: auth.orgId,
          organizational_unit_id: auth.organizationalUnitId,
          membership_id: auth.membershipId,
          user_role: auth.callerRole,
          org_type: auth.orgType,
          feature_id: ev.featureId,
          feature_key: ev.featureKey,
          event_type: ev.eventType,
          source_surface: "client_verified",
          execution_status: ev.eventType === "DENIED" ? "denied" : "success",
          denial_reason: ev.denialReason,
          action_name: ev.actionName,
          trace_id: ev.traceId,
          resource_id: ev.resourceId,
          duration_ms: ev.durationMs,
          ai_credits_used: 0,
          is_internal_actor: isInternal,
          metadata: enrichedMeta
        })
        .maybeSingle();

      if (insertErr) {
        return {
          ok: false,
          status: 500,
          code: "FUIM_INTERNAL_ERROR",
          message: insertErr.message || "Failed to store client telemetry event."
        };
      }
      eventId = insertedRow?.id ? String(insertedRow.id) : null;
    }

    recentKeys.add(dedupKey);
    recentMinuteCount += 1;
    recorded.push({
      feature_id: ev.featureId,
      event_type: ev.eventType,
      event_id: eventId
    });
  }

  return {
    ok: true,
    status: 200,
    message: `Recorded ${recorded.length} client telemetry event(s) (${deduplicatedCount} deduplicated).`,
    data: {
      recorded_count: recorded.length,
      deduplicated_count: deduplicatedCount,
      events: recorded
    }
  };
};
