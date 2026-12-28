// Self-contained Supabase Edge Function bundle (generated from supabase/functions/_shared/entitlement-monitoring/).
// Zero relative imports so it deploys cleanly via Supabase Dashboard, Management API, or CLI.


// <stdin>
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// supabase/functions/_shared/entitlement-monitoring/types.ts
var SUPER_ADMIN_MONITORING_PERMISSIONS = [
  "monitoring.view",
  "monitoring.export",
  "monitoring.reconcile",
  "monitoring.capture_storage",
  "monitoring.purge"
];
var MONITORING_PERMISSION_ALIASES = {
  "monitoring.view": "monitoring.view",
  "monitoring.export": "monitoring.export",
  "monitoring.reconcile": "monitoring.reconcile",
  "monitoring.capture_storage": "monitoring.capture_storage",
  "monitoring.purge": "monitoring.purge",
  MONITORING_VIEW: "monitoring.view",
  MONITORING_EXPORT: "monitoring.export",
  MONITORING_RECONCILE: "monitoring.reconcile",
  MONITORING_CAPTURE_STORAGE: "monitoring.capture_storage",
  MONITORING_PURGE: "monitoring.purge"
};
var MONITORING_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
var jsonOk = (data, message = "Operation completed successfully", status = 200, extraHeaders = {}) => new Response(
  JSON.stringify({
    success: true,
    data,
    message
  }),
  {
    status,
    headers: {
      ...MONITORING_CORS_HEADERS,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  }
);
var jsonErr = (code, message, status = 400, details = [], extraHeaders = {}) => new Response(
  JSON.stringify({
    success: false,
    error: {
      code,
      message,
      details
    }
  }),
  {
    status,
    headers: {
      ...MONITORING_CORS_HEADERS,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  }
);
var toHttpResponse = (res) => {
  if (res.ok) {
    return jsonOk(res.data ?? {}, res.message, res.status);
  }
  return jsonErr(res.code || "MONITORING_ERROR", res.message, res.status, res.details || []);
};

// supabase/functions/_shared/entitlement-monitoring/utils.ts
var PT_TIMEZONE = "America/Los_Angeles";
var getPtTodayDateStr = (now = /* @__PURE__ */ new Date()) => {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: PT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
};
var getPtMonthStr = (now = /* @__PURE__ */ new Date()) => {
  return getPtTodayDateStr(now).slice(0, 7);
};
var toPtDateStr = (isoOrDate) => {
  if (!isoOrDate) return "";
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(String(isoOrDate));
  if (Number.isNaN(dt.getTime())) return "";
  return getPtTodayDateStr(dt);
};
var toPtMonthStr = (isoOrDate) => {
  const dateStr = toPtDateStr(isoOrDate);
  return dateStr ? dateStr.slice(0, 7) : "";
};
var getRecentPtMonths = (count = 6, now = /* @__PURE__ */ new Date()) => {
  const currentMonth = getPtMonthStr(now);
  const [yrStr, moStr] = currentMonth.split("-");
  const baseYear = Number(yrStr);
  const baseMonthIdx = Number(moStr) - 1;
  const result = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(baseYear, baseMonthIdx - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    result.push(`${y}-${m}`);
  }
  return result;
};
var getRecentPtDays = (days = 14, now = /* @__PURE__ */ new Date()) => {
  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 864e5);
    result.push(getPtTodayDateStr(d));
  }
  return result;
};
var resolveDateWindow = (payload = {}, now = /* @__PURE__ */ new Date()) => {
  const currentPtMonth = getPtMonthStr(now);
  const todayPt = getPtTodayDateStr(now);
  const rawRange = String(payload?.date_range || "30d").trim().toLowerCase();
  const explicitStart = String(payload?.start_date || "").trim().slice(0, 10);
  const explicitEnd = String(payload?.end_date || "").trim().slice(0, 10);
  if (rawRange === "custom" || /^\d{4}-\d{2}-\d{2}$/.test(explicitStart)) {
    let startDatePt2 = /^\d{4}-\d{2}-\d{2}$/.test(explicitStart) ? explicitStart : todayPt;
    let endDatePt = /^\d{4}-\d{2}-\d{2}$/.test(explicitEnd) ? explicitEnd : todayPt;
    if (startDatePt2 > endDatePt) {
      const tmp = startDatePt2;
      startDatePt2 = endDatePt;
      endDatePt = tmp;
    }
    const startMs = Date.parse(`${startDatePt2}T00:00:00-08:00`);
    const endMs = Date.parse(`${endDatePt}T23:59:59.999-08:00`);
    const diffDays = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(1, Math.min(365, Math.ceil((endMs - startMs) / 864e5))) : 30;
    return {
      dateRange: "custom",
      startDatePt: startDatePt2,
      endDatePt,
      startIso: new Date(Number.isFinite(startMs) ? startMs : now.getTime() - 30 * 864e5).toISOString(),
      endIso: new Date(Number.isFinite(endMs) ? endMs : now.getTime()).toISOString(),
      currentPtMonth,
      daysInWindow: diffDays
    };
  }
  if (rawRange === "all") {
    return {
      dateRange: "all",
      startDatePt: null,
      endDatePt: todayPt,
      startIso: null,
      endIso: now.toISOString(),
      currentPtMonth,
      daysInWindow: 90
    };
  }
  if (rawRange === "current_month") {
    const monthStartPt = `${currentPtMonth}-01`;
    const startMs = Date.parse(`${monthStartPt}T00:00:00-08:00`);
    const diffDays = Math.max(1, Math.ceil((now.getTime() - startMs) / 864e5));
    return {
      dateRange: "current_month",
      startDatePt: monthStartPt,
      endDatePt: todayPt,
      startIso: new Date(startMs).toISOString(),
      endIso: now.toISOString(),
      currentPtMonth,
      daysInWindow: Math.min(31, diffDays)
    };
  }
  const days = rawRange === "7d" ? 7 : rawRange === "90d" ? 90 : 30;
  const startDt = new Date(now.getTime() - (days - 1) * 864e5);
  const startDatePt = getPtTodayDateStr(startDt);
  return {
    dateRange: rawRange === "7d" || rawRange === "90d" ? rawRange : "30d",
    startDatePt,
    endDatePt: todayPt,
    startIso: new Date(startDt.getTime() - 8 * 36e5).toISOString(),
    endIso: now.toISOString(),
    currentPtMonth,
    daysInWindow: days
  };
};
var sortCreditDefinitionsAdminPriority = (creditDefs, revosProfiles) => {
  const roleByUserId = /* @__PURE__ */ new Map();
  for (const rp of revosProfiles || []) {
    if (rp?.id && rp?.role) {
      roleByUserId.set(String(rp.id), String(rp.role).toLowerCase());
    }
  }
  return [...creditDefs || []].sort((a, b) => {
    const aRole = roleByUserId.get(String(a?.created_by || "")) || "";
    const bRole = roleByUserId.get(String(b?.created_by || "")) || "";
    const aAdmin = aRole === "super_admin" || aRole === "revos_admin" ? 0 : 1;
    const bAdmin = bRole === "super_admin" || bRole === "revos_admin" ? 0 : 1;
    if (aAdmin !== bAdmin) return aAdmin - bAdmin;
    return new Date(b?.updated_at || 0).getTime() - new Date(a?.updated_at || 0).getTime();
  });
};
var calculateOrgMonthlyAiCreditConsumption = (sub, sortedCreditDefs, currentPtMonth) => {
  const isStaleMonth = Boolean(
    sub?.ai_credit_reset_month && String(sub.ai_credit_reset_month) !== currentPtMonth
  );
  const inputTokens = isStaleMonth ? 0 : Math.max(0, Number(sub?.input_token_per_month || 0));
  const outputTokens = isStaleMonth ? 0 : Math.max(0, Number(sub?.output_token_per_month || 0));
  const activeDef = (sortedCreditDefs || []).find(
    (d) => Number(d?.one_unit_credit_equivalent || 0) > 0
  );
  if (activeDef && (inputTokens > 0 || outputTokens > 0)) {
    const inPrice = Math.max(0, Number(activeDef.input_token_price_per_million || 0));
    const outPrice = Math.max(0, Number(activeDef.output_token_price_per_million || 0));
    const oneUnitEq = Number(activeDef.one_unit_credit_equivalent);
    const totalCost = inPrice * inputTokens / 1e6 + outPrice * outputTokens / 1e6;
    const creditsConsumed = Number((totalCost / oneUnitEq).toFixed(4));
    return {
      input_token_per_month: inputTokens,
      output_token_per_month: outputTokens,
      ai_credits_consumed: creditsConsumed,
      estimated_cost_usd: Number(totalCost.toFixed(6)),
      is_stale_month: isStaleMonth
    };
  }
  const fallbackCredits = isStaleMonth ? 0 : Number(Number(sub?.org_ai_credits_used || 0).toFixed(4));
  const activeUnitEq = Number(activeDef?.one_unit_credit_equivalent || 0);
  return {
    input_token_per_month: inputTokens,
    output_token_per_month: outputTokens,
    ai_credits_consumed: fallbackCredits,
    estimated_cost_usd: Number((fallbackCredits * activeUnitEq).toFixed(6)),
    is_stale_month: isStaleMonth
  };
};
var matchCreditDefForModel = (sortedDefs, model) => {
  const normalized = String(model || "").trim().toLowerCase();
  if (!sortedDefs || sortedDefs.length === 0) return null;
  if (normalized) {
    const exact = sortedDefs.find((d) => String(d?.ai_model || "").trim().toLowerCase() === normalized);
    if (exact) return exact;
  }
  return sortedDefs[0] || null;
};
var resolveLogPricingMetrics = (log, sortedDefs) => {
  const status = String(log?.request_status || "success");
  const countsTowardQuota = log?.counts_toward_quota !== false;
  const reservationStatus = String(
    log?.reservation_status || (status === "blocked_by_quota" ? "blocked_no_charge" : !countsTowardQuota ? "error_unbilled" : "post_settled")
  );
  if (status === "blocked_by_quota" || !countsTowardQuota) {
    return {
      credits_consumed: 0,
      input_cost_usd: 0,
      output_cost_usd: 0,
      total_cost_usd: 0,
      reservation_status: reservationStatus
    };
  }
  const storedCredits = Number(log?.credits_consumed ?? 0);
  const storedTotalCost = Number(log?.total_cost_usd ?? 0);
  const storedInCost = Number(log?.input_cost_usd ?? 0);
  const storedOutCost = Number(log?.output_cost_usd ?? 0);
  if (storedCredits > 0 || storedTotalCost > 0 || log?.pricing_model_matched) {
    return {
      credits_consumed: Number(storedCredits.toFixed(6)),
      input_cost_usd: Number(storedInCost.toFixed(8)),
      output_cost_usd: Number(storedOutCost.toFixed(8)),
      total_cost_usd: Number(storedTotalCost.toFixed(8)),
      reservation_status: reservationStatus
    };
  }
  const inTok = Math.max(0, Number(log?.input_tokens || 0));
  const outTok = Math.max(0, Number(log?.output_tokens || 0));
  if (inTok === 0 && outTok === 0) {
    return {
      credits_consumed: 0,
      input_cost_usd: 0,
      output_cost_usd: 0,
      total_cost_usd: 0,
      reservation_status: reservationStatus
    };
  }
  const def = matchCreditDefForModel(sortedDefs, String(log?.model || ""));
  if (!def) {
    return {
      credits_consumed: 0,
      input_cost_usd: 0,
      output_cost_usd: 0,
      total_cost_usd: 0,
      reservation_status: reservationStatus
    };
  }
  const inPrice = Math.max(0, Number(def.input_token_price_per_million || 0));
  const outPrice = Math.max(0, Number(def.output_token_price_per_million || 0));
  const inCost = inTok * inPrice / 1e6;
  const outCost = outTok * outPrice / 1e6;
  const totalCost = inCost + outCost;
  const unitEq = Number(def.one_unit_credit_equivalent || 0);
  const credits = unitEq > 0 ? totalCost / unitEq : 0;
  return {
    credits_consumed: Number(credits.toFixed(6)),
    input_cost_usd: Number(inCost.toFixed(8)),
    output_cost_usd: Number(outCost.toFixed(8)),
    total_cost_usd: Number(totalCost.toFixed(8)),
    reservation_status: reservationStatus
  };
};
var computeUtilization = (used, limit) => {
  const safeUsed = Math.max(0, Number(used || 0));
  const safeLimit = Math.max(0, Number(limit || 0));
  if (safeLimit <= 0) {
    return {
      used: safeUsed,
      limit: safeLimit,
      pct: safeUsed > 0 ? 100 : 0,
      band: safeUsed > 0 ? "exhausted" : "unlimited"
    };
  }
  const pct = Number((safeUsed / safeLimit * 100).toFixed(2));
  const band = pct >= 100 ? "exhausted" : pct >= 90 ? "critical" : pct >= 80 ? "warning" : "healthy";
  return { used: safeUsed, limit: safeLimit, pct, band };
};
var BAND_RANK = {
  unlimited: 0,
  healthy: 1,
  warning: 2,
  critical: 3,
  exhausted: 4
};
var maxRiskBand = (bands) => {
  let worst = "healthy";
  for (const b of bands) {
    if (BAND_RANK[b] > BAND_RANK[worst]) worst = b;
  }
  return worst;
};
var escapeCsvCell = (raw) => {
  if (raw === null || raw === void 0) return "";
  let str = typeof raw === "object" ? JSON.stringify(raw) : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};
var toCsvString = (headers, rows) => {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(",");
  const dataLines = rows.map(
    (row) => headers.map((h) => escapeCsvCell(row[h])).join(",")
  );
  return [headerLine, ...dataLines].join("\n");
};
var recordMonitoringAudit = async (adminSupabase, params) => {
  try {
    await adminSupabase.from("revos_auth_audit_logs").insert({
      actor_user_id: params.actorUserId,
      target_user_id: params.targetUserId ?? null,
      action: params.action,
      details: params.details ?? {}
    });
  } catch {
  }
};

// supabase/functions/_shared/entitlement-monitoring/auth.ts
var extractBearerToken = (req) => {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
};
var decodeBase64Url = (segment) => {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  if (typeof globalThis.atob === "function") {
    return globalThis.atob(padded);
  }
  const buf = globalThis.Buffer;
  if (buf && typeof buf.from === "function") {
    return buf.from(padded, "base64").toString("utf8");
  }
  throw new Error("Base64 decoder unavailable.");
};
var decodeJwtPayloadSafe = (token) => {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    const rawJson = decodeBase64Url(parts[1]);
    const parsed = JSON.parse(rawJson);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};
var verifyFreshPasswordReauth = (req, maxAgeSeconds = 180, nowMs = Date.now()) => {
  const token = extractBearerToken(req);
  const claims = decodeJwtPayloadSafe(token);
  if (!claims) {
    return { ok: false, message: "Password re-authentication token could not be verified." };
  }
  const nowSec = Math.floor(nowMs / 1e3);
  const iat = Number(claims.iat);
  if (!Number.isFinite(iat) || iat <= 0 || iat > nowSec + 30) {
    return { ok: false, message: "Re-authentication token timestamp is invalid. Please re-enter your password." };
  }
  if (nowSec - iat > maxAgeSeconds) {
    return {
      ok: false,
      message: "Password verification expired. Please re-enter your account password to authorize deletion."
    };
  }
  const amr = claims.amr;
  if (!Array.isArray(amr) || amr.length === 0) {
    return {
      ok: false,
      message: "Fresh password authentication proof (amr) is missing. Please re-enter your account password."
    };
  }
  const hasFreshPasswordEntry = amr.some((entry) => {
    const method = String(entry?.method || "").trim().toLowerCase();
    if (method !== "password") return false;
    if (entry?.timestamp === void 0 || entry?.timestamp === null) return true;
    const ts = Number(entry.timestamp);
    return Number.isFinite(ts) && ts > 0 && ts <= nowSec + 30 && nowSec - ts <= maxAgeSeconds;
  });
  if (!hasFreshPasswordEntry) {
    return {
      ok: false,
      message: "Deletion requires fresh password verification. Please confirm with your account password."
    };
  }
  return { ok: true, issuedAt: iat };
};
var normalizeMonitoringPermission = (raw) => {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  return MONITORING_PERMISSION_ALIASES[trimmed] ?? MONITORING_PERMISSION_ALIASES[trimmed.toUpperCase()] ?? null;
};
var resolveGrantedMonitoringPermissions = async (adminSupabase, userId, callerRole) => {
  const granted = /* @__PURE__ */ new Set();
  const [{ data: rolePermRows }, { data: overrideRows }] = await Promise.all([
    adminSupabase.from("role_permissions").select("permission_key").eq("role", callerRole),
    adminSupabase.from("user_entitlements").select("feature_key, is_enabled").eq("user_id", userId)
  ]);
  if (Array.isArray(rolePermRows)) {
    for (const row of rolePermRows) {
      const normalized = normalizeMonitoringPermission(String(row?.permission_key || ""));
      if (normalized) granted.add(normalized);
    }
  }
  if (callerRole === "super_admin") {
    for (const perm of SUPER_ADMIN_MONITORING_PERMISSIONS) {
      granted.add(perm);
    }
  }
  if (Array.isArray(overrideRows)) {
    for (const row of overrideRows) {
      const normalized = normalizeMonitoringPermission(String(row?.feature_key || ""));
      if (!normalized) continue;
      if (row.is_enabled === true) {
        granted.add(normalized);
      } else if (row.is_enabled === false) {
        granted.delete(normalized);
      }
    }
  }
  return Array.from(granted);
};
var requireAuthenticatedMonitoringAdmin = async (req, adminSupabase, anonKey, requiredPermission, options = {}) => {
  const actionType = options.actionType || "ENTITLEMENT_MONITORING_REQUEST";
  const normalizedRequired = normalizeMonitoringPermission(requiredPermission);
  if (!normalizedRequired) {
    return {
      ok: false,
      status: 500,
      code: "MONITORING_INTERNAL_ERROR",
      message: "Invalid internal monitoring permission requirement."
    };
  }
  const token = extractBearerToken(req);
  if (!token || anonKey && token === anonKey || token.split(".").length !== 3) {
    await recordMonitoringAudit(adminSupabase, {
      actorUserId: null,
      action: "monitoring_auth_denied",
      details: { actionType, reason: "Missing, malformed, or anonymous bearer token." }
    });
    return {
      ok: false,
      status: 401,
      code: "MONITORING_UNAUTHORIZED",
      message: "Unauthorized: valid authenticated Supabase session JWT is required."
    };
  }
  const { data: userResult, error: userError } = await adminSupabase.auth.getUser(token);
  if (userError || !userResult?.user?.id) {
    await recordMonitoringAudit(adminSupabase, {
      actorUserId: null,
      action: "monitoring_auth_denied",
      details: { actionType, reason: "Invalid or expired JWT session." }
    });
    return {
      ok: false,
      status: 401,
      code: "MONITORING_UNAUTHORIZED",
      message: "Unauthorized: invalid or expired session token."
    };
  }
  const user = userResult.user;
  const userId = String(user.id);
  const email = String(user.email || "");
  const [{ data: profile }, { data: revosProfile }] = await Promise.all([
    adminSupabase.from("profiles").select("role").eq("id", userId).maybeSingle(),
    adminSupabase.from("revos_profiles").select("role, is_active, account_status, expiration_date, terminated_at, org_id").eq("id", userId).maybeSingle()
  ]);
  const callerRole = String(revosProfile?.role || profile?.role || "").trim().toLowerCase();
  const orgId = revosProfile?.org_id ? String(revosProfile.org_id) : null;
  const accountStatus = String(revosProfile?.account_status || "active").toLowerCase();
  const isActive = revosProfile ? revosProfile.is_active !== false : true;
  const expStr = revosProfile?.expiration_date ? String(revosProfile.expiration_date).slice(0, 10) : null;
  const ptToday = getPtTodayDateStr();
  const isExpired = accountStatus === "expired" || Boolean(expStr && ptToday > expStr);
  if (revosProfile && (revosProfile.terminated_at || accountStatus === "terminated" || accountStatus === "suspended" || !isActive || isExpired)) {
    await recordMonitoringAudit(adminSupabase, {
      actorUserId: userId,
      action: "monitoring_auth_denied",
      details: {
        actionType,
        role: callerRole || null,
        reason: `Account inactive, suspended, terminated, or expired (status=${accountStatus}).`
      }
    });
    return {
      ok: false,
      status: 403,
      code: "MONITORING_FORBIDDEN",
      message: "Forbidden: your account or license is inactive, suspended, or expired."
    };
  }
  if (callerRole !== "super_admin") {
    await recordMonitoringAudit(adminSupabase, {
      actorUserId: userId,
      action: "monitoring_auth_denied",
      details: {
        actionType,
        role: callerRole || null,
        reason: "Entitlement Monitoring (PA-002) is strictly restricted to super_admin."
      }
    });
    return {
      ok: false,
      status: 403,
      code: "MONITORING_FORBIDDEN",
      message: "Forbidden: RevOS Console (PA-002) super_admin authority is required for Entitlement Monitoring."
    };
  }
  let consoleAuthorized = null;
  if (typeof adminSupabase.rpc === "function") {
    try {
      const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc(
        "verify_revos_authorization",
        {
          p_user_id: userId,
          p_feature_key: "PA-002",
          ...orgId ? { p_organization_id: orgId } : {}
        }
      );
      if (!rpcErr && rpcRes && typeof rpcRes === "object" && "authorized" in rpcRes) {
        consoleAuthorized = Boolean(rpcRes.authorized);
      }
    } catch {
      consoleAuthorized = null;
    }
  }
  if (consoleAuthorized === null) {
    let orgActive = true;
    if (orgId) {
      const { data: orgRow } = await adminSupabase.from("organizations").select("status").eq("id", orgId).maybeSingle();
      if (orgRow && String(orgRow.status || "").toLowerCase() !== "active") {
        orgActive = false;
      }
    }
    if (!orgActive) {
      consoleAuthorized = false;
    } else {
      const [{ data: paOverride }, { data: paMatrix }] = await Promise.all([
        adminSupabase.from("user_entitlements").select("is_enabled").eq("user_id", userId).in("feature_key", ["PA-002", "platform.revos_console"]).maybeSingle(),
        adminSupabase.from("role_feature_matrix").select("is_enabled").eq("role", callerRole).eq("feature_id", "PA-002").maybeSingle()
      ]);
      if (paOverride && typeof paOverride.is_enabled === "boolean") {
        consoleAuthorized = paOverride.is_enabled;
      } else if (paMatrix && typeof paMatrix.is_enabled === "boolean") {
        consoleAuthorized = paMatrix.is_enabled;
      } else {
        consoleAuthorized = true;
      }
    }
  }
  if (!consoleAuthorized) {
    await recordMonitoringAudit(adminSupabase, {
      actorUserId: userId,
      action: "monitoring_auth_denied",
      details: {
        actionType,
        role: callerRole,
        reason: "Caller failed PA-002 backend authorization verification."
      }
    });
    return {
      ok: false,
      status: 403,
      code: "MONITORING_FORBIDDEN",
      message: "Forbidden: caller is not authorized for PA-002 (RevOS Console)."
    };
  }
  const grantedPermissions = await resolveGrantedMonitoringPermissions(
    adminSupabase,
    userId,
    callerRole
  );
  if (!grantedPermissions.includes(normalizedRequired)) {
    await recordMonitoringAudit(adminSupabase, {
      actorUserId: userId,
      action: "monitoring_auth_denied",
      details: {
        actionType,
        role: callerRole,
        missing_permission: normalizedRequired
      }
    });
    return {
      ok: false,
      status: 403,
      code: "MONITORING_FORBIDDEN",
      message: `Forbidden: missing required monitoring permission (${normalizedRequired}).`
    };
  }
  return {
    ok: true,
    userId,
    email,
    callerRole,
    orgId,
    scopeMode: "platform",
    grantedPermissions
  };
};

// supabase/functions/_shared/entitlement-monitoring/handlersCore.ts
var buildUserLookup = (profiles = [], revosProfiles = []) => {
  const byId = /* @__PURE__ */ new Map();
  for (const p of profiles || []) {
    if (!p?.id) continue;
    const id = String(p.id);
    byId.set(id, {
      id,
      email: String(p.email || ""),
      full_name: String(p.full_name || p.email || ""),
      role: String(p.role || ""),
      org_id: null,
      account_status: "active",
      expiration_date: null
    });
  }
  for (const rp of revosProfiles || []) {
    if (!rp?.id) continue;
    const id = String(rp.id);
    const prev = byId.get(id);
    byId.set(id, {
      id,
      email: prev?.email || "",
      full_name: prev?.full_name || prev?.email || id.slice(0, 8),
      role: String(rp.role || prev?.role || "free_user"),
      org_id: rp.org_id ? String(rp.org_id) : prev?.org_id || null,
      account_status: String(rp.account_status || (rp.is_active === false ? "suspended" : "active")),
      expiration_date: rp.expiration_date ? String(rp.expiration_date).slice(0, 10) : null
    });
  }
  return byId;
};
var PERSONAL_ROLE_PLAN_FALLBACK = {
  free_user: { plan_code: "personal_free", plan_name: "Personal Free" },
  paid_user: { plan_code: "personal_paid", plan_name: "Personal Paid" },
  super_paid_user: { plan_code: "personal_super_paid", plan_name: "Personal Super Paid" },
  strategic_partner: { plan_code: "personal_strategic_partner", plan_name: "Personal Strategic Partner" },
  revos_admin: { plan_code: "personal_revos_admin", plan_name: "Personal RevOS Admin" },
  super_admin: { plan_code: "personal_super_admin", plan_name: "Personal Super Admin" }
};
var resolveAuthoritativeOrgPlan = (params) => {
  const rawCode = String(params.subPlanCode || "").trim();
  const rawName = String(params.subPlanName || "").trim();
  const normRole = String(params.ownerRole || "").trim().toLowerCase();
  if (params.orgType === "Personal") {
    const isStaleEnterprise = /enterprise/i.test(rawName) || /enterprise/i.test(rawCode);
    const isGenericPersonal = !rawName || ["personal workspace", "personal free", "personal"].includes(rawName.toLowerCase());
    if (isStaleEnterprise || isGenericPersonal) {
      const pmsMatch = (params.pmsPlans || []).find(
        (p) => String(p?.efme_role_key || "").trim().toLowerCase() === normRole && String(p?.account_category || "").trim().toLowerCase() !== "enterprise"
      );
      if (pmsMatch?.internal_plan_name) {
        const cleanLabel = String(pmsMatch.internal_plan_name).trim();
        const prefixed = /^personal/i.test(cleanLabel) ? cleanLabel : `Personal \xB7 ${cleanLabel}`;
        const codeSuffix = String(pmsMatch.plan_code || normRole || "free").toLowerCase();
        return {
          plan_code: `personal_${codeSuffix}`,
          plan_name: prefixed
        };
      }
      if (normRole && PERSONAL_ROLE_PLAN_FALLBACK[normRole]) {
        return PERSONAL_ROLE_PLAN_FALLBACK[normRole];
      }
      return { plan_code: "personal_workspace", plan_name: "Personal Workspace" };
    }
    return {
      plan_code: rawCode || "personal_workspace",
      plan_name: rawName
    };
  }
  const isStalePersonal = !rawName || /personal/i.test(rawName) || /personal/i.test(rawCode);
  if (isStalePersonal) {
    return { plan_code: "enterprise_standard", plan_name: "Enterprise Standard" };
  }
  return {
    plan_code: rawCode || "enterprise_standard",
    plan_name: rawName
  };
};
var buildOrgDirectoryRows = async (adminSupabase, now = /* @__PURE__ */ new Date()) => {
  const currentPtMonth = getPtMonthStr(now);
  const todayPt = getPtTodayDateStr(now);
  const safePmsPlansQuery = Promise.resolve(
    adminSupabase.from("pms_account_plans").select("plan_code, internal_plan_name, efme_role_key, account_category")
  ).catch(() => ({ data: [] }));
  const [
    { data: orgs },
    { data: subs },
    { data: revosProfiles },
    { data: profiles },
    { data: memberships },
    { data: allocations },
    { data: creditDefs },
    { data: latestStorageHeader },
    pmsPlansRes
  ] = await Promise.all([
    adminSupabase.from("organizations").select("*").order("created_at", { ascending: false }),
    adminSupabase.from("organization_subscriptions").select("*"),
    adminSupabase.from("revos_profiles").select("*"),
    adminSupabase.from("profiles").select("id, email, full_name, role"),
    adminSupabase.from("organization_memberships").select("*"),
    adminSupabase.from("membership_license_allocations").select("*"),
    adminSupabase.from("ai_credit_definitions").select("*").order("updated_at", { ascending: false }),
    adminSupabase.from("storage_usage_snapshots").select("id, snapshot_date").order("snapshot_date", { ascending: false }).limit(1),
    safePmsPlansQuery
  ]);
  const pmsPlans = Array.isArray(pmsPlansRes?.data) ? pmsPlansRes.data : [];
  const latestSnapId = Array.isArray(latestStorageHeader) && latestStorageHeader[0]?.id ? String(latestStorageHeader[0].id) : null;
  let orgStorageRows = [];
  if (latestSnapId) {
    const { data: oss } = await adminSupabase.from("org_storage_snapshots").select("*").eq("snapshot_id", latestSnapId);
    orgStorageRows = oss || [];
  }
  const userMap = buildUserLookup(profiles || [], revosProfiles || []);
  const sortedDefs = sortCreditDefinitionsAdminPriority(creditDefs || [], revosProfiles || []);
  const subByOrg = /* @__PURE__ */ new Map();
  for (const s of subs || []) {
    if (s?.organization_id) subByOrg.set(String(s.organization_id), s);
  }
  const activeMembersByOrg = /* @__PURE__ */ new Map();
  for (const m of memberships || []) {
    if (m?.organization_id && m?.status === "active") {
      const k = String(m.organization_id);
      activeMembersByOrg.set(k, (activeMembersByOrg.get(k) || 0) + 1);
    }
  }
  const activeSeatsByOrg = /* @__PURE__ */ new Map();
  for (const a of allocations || []) {
    if (a?.organization_id && a?.status === "active") {
      const k = String(a.organization_id);
      activeSeatsByOrg.set(k, (activeSeatsByOrg.get(k) || 0) + 1);
    }
  }
  const storageByOrg = /* @__PURE__ */ new Map();
  for (const st of orgStorageRows || []) {
    if (st?.organization_id) storageByOrg.set(String(st.organization_id), st);
  }
  const todayMs = Date.parse(`${todayPt}T00:00:00Z`);
  const rows = (orgs || []).map((org) => {
    const orgId = String(org.id);
    const orgType = org.org_type === "Enterprise" ? "Enterprise" : "Personal";
    const sub = subByOrg.get(orgId) || {};
    const ownerId = org.owner_user_id ? String(org.owner_user_id) : null;
    const owner = ownerId ? userMap.get(ownerId) : void 0;
    const aiStats = calculateOrgMonthlyAiCreditConsumption(sub, sortedDefs, currentPtMonth);
    const aiPool = Math.max(0, Number(sub.org_ai_credit_pool ?? 0));
    const aiUtil = computeUtilization(aiStats.ai_credits_consumed, aiPool);
    const gtmos = computeUtilization(Number(sub.gtmos_campaigns_quantity_used ?? 0), Number(sub.gtmos_campaigns_quantity ?? 0));
    const leads = computeUtilization(Number(sub.leads_quantity_used ?? 0), Number(sub.leads_quantity ?? 0));
    const pipeline = computeUtilization(
      Number(sub.pipeline_opportunities_quantity_used ?? 0),
      Number(sub.pipeline_opportunities_quantity ?? 0)
    );
    const ve = computeUtilization(
      Number(sub.ve_business_case_quantity_used ?? 0),
      Number(sub.ve_business_case_quantity ?? 0)
    );
    const purchasedLicenses = orgType === "Personal" ? 1 : Math.max(1, Number(sub.purchased_licenses ?? 1));
    const activeMembers = activeMembersByOrg.get(orgId) || 0;
    const activeSeats = orgType === "Enterprise" ? activeSeatsByOrg.get(orgId) || 0 : Math.min(1, Math.max(1, activeSeatsByOrg.get(orgId) || activeMembers || 1));
    const seats = computeUtilization(activeSeats, purchasedLicenses);
    const resolvedPlan = resolveAuthoritativeOrgPlan({
      orgType,
      ownerRole: owner?.role || null,
      subPlanCode: sub.plan_code,
      subPlanName: sub.plan_name,
      pmsPlans
    });
    const expiresAt = sub.expires_at ? String(sub.expires_at).slice(0, 10) : owner?.expiration_date || null;
    let daysUntilExpiry = null;
    if (expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(expiresAt) && Number.isFinite(todayMs)) {
      const expMs = Date.parse(`${expiresAt}T00:00:00Z`);
      if (Number.isFinite(expMs)) {
        daysUntilExpiry = Math.ceil((expMs - todayMs) / 864e5);
      }
    }
    const st = storageByOrg.get(orgId);
    const highestBand = maxRiskBand([aiUtil.band, gtmos.band, leads.band, pipeline.band, ve.band, seats.band]);
    return {
      organization_id: orgId,
      name: String(org.name || "Untitled Workspace"),
      org_type: orgType,
      status: String(org.status || "active"),
      plan_code: resolvedPlan.plan_code,
      plan_name: resolvedPlan.plan_name,
      subscription_status: String(sub.status || "active"),
      owner_user_id: ownerId,
      owner_email: owner?.email || "",
      owner_name: owner?.full_name || owner?.email || "\u2014",
      owner_role: owner?.role || (orgType === "Enterprise" ? "enterprise_user" : "free_user"),
      purchased_licenses: purchasedLicenses,
      active_seats_allocated: activeSeats,
      active_members_count: activeMembers,
      ai_credit_pool: aiPool,
      ai_credits_used: aiStats.ai_credits_consumed,
      ai_credit_pct: aiUtil.pct,
      ai_credit_band: aiUtil.band,
      input_token_per_month: aiStats.input_token_per_month,
      output_token_per_month: aiStats.output_token_per_month,
      estimated_ai_cost_usd_month: aiStats.estimated_cost_usd,
      ai_credit_reset_month: String(sub.ai_credit_reset_month || currentPtMonth),
      is_stale_month: aiStats.is_stale_month,
      gtmos,
      leads,
      pipeline,
      ve,
      seats,
      retention_days: Number(sub.retention_days ?? 7),
      expires_at: expiresAt,
      days_until_expiry: daysUntilExpiry,
      storage_estimated_db_bytes: Number(st?.estimated_db_bytes ?? 0),
      storage_object_bytes: Number(st?.storage_object_bytes ?? 0),
      storage_total_bytes: Number(st?.total_footprint_bytes ?? 0),
      storage_records_count: Number(st?.total_records_count ?? 0),
      highest_risk_band: highestBand,
      created_at: String(org.created_at || "")
    };
  });
  return {
    rows,
    sortedDefs,
    currentPtMonth,
    userMap,
    rawOrgs: orgs || [],
    rawSubs: subs || [],
    rawMemberships: memberships || [],
    rawAllocations: allocations || [],
    rawRevosProfiles: revosProfiles || []
  };
};
var handleGetOverview = async (adminSupabase, _auth, payload = {}) => {
  const now = /* @__PURE__ */ new Date();
  const win = resolveDateWindow({ date_range: payload?.date_range || "30d", ...payload }, now);
  const orgFilter = String(payload?.organization_id || "").trim();
  const directory = await buildOrgDirectoryRows(adminSupabase, now);
  const orgRows = orgFilter ? directory.rows.filter((r) => r.organization_id === orgFilter) : directory.rows;
  const orgNameMap = new Map(directory.rows.map((r) => [r.organization_id, r.name]));
  let logsQuery = adminSupabase.from("gemini_usage_logs").select("*").order("created_at", { ascending: false }).limit(5e3);
  if (win.startIso) logsQuery = logsQuery.gte("created_at", win.startIso);
  if (win.endIso) logsQuery = logsQuery.lte("created_at", win.endIso);
  if (orgFilter) logsQuery = logsQuery.eq("org_id", orgFilter);
  let summariesQuery = adminSupabase.from("ai_credit_period_summaries").select("*").order("period_month", { ascending: true });
  if (orgFilter) summariesQuery = summariesQuery.eq("organization_id", orgFilter);
  let allTimeLogsPromise;
  if (win.dateRange === "all") {
    allTimeLogsPromise = Promise.resolve({ data: null });
  } else {
    let allTimeLogsQuery = adminSupabase.from("gemini_usage_logs").select("*").order("created_at", { ascending: false }).limit(1e4);
    if (orgFilter) allTimeLogsQuery = allTimeLogsQuery.eq("org_id", orgFilter);
    allTimeLogsPromise = allTimeLogsQuery;
  }
  const [
    { data: usageLogs },
    { data: allTimeUsageLogsRaw },
    { data: periodSummaries },
    { data: storageSnapshots },
    { data: reconLogs }
  ] = await Promise.all([
    logsQuery,
    allTimeLogsPromise,
    summariesQuery,
    adminSupabase.from("storage_usage_snapshots").select("*").order("snapshot_date", { ascending: false }).limit(2),
    adminSupabase.from("entitlement_reconciliation_logs").select("*").order("detected_at", { ascending: false }).limit(25)
  ]);
  const activeOrgs = orgRows.filter((r) => r.status === "active");
  const totalAiEntitled = activeOrgs.reduce((acc, r) => acc + r.ai_credit_pool, 0);
  const totalAiConsumed = Number(activeOrgs.reduce((acc, r) => acc + r.ai_credits_used, 0).toFixed(4));
  const totalInputTokensMonth = activeOrgs.reduce((acc, r) => acc + r.input_token_per_month, 0);
  const totalOutputTokensMonth = activeOrgs.reduce((acc, r) => acc + r.output_token_per_month, 0);
  const totalCostUsdMonth = Number(
    activeOrgs.reduce((acc, r) => acc + r.estimated_ai_cost_usd_month, 0).toFixed(4)
  );
  const aiUtil = computeUtilization(totalAiConsumed, totalAiEntitled);
  const activeUsers = (directory.rawRevosProfiles || []).filter(
    (p) => p?.is_active !== false && String(p?.account_status || "active").toLowerCase() === "active" && (!orgFilter || String(p?.org_id || "") === orgFilter)
  ).length;
  const totalUsers = (directory.rawRevosProfiles || []).filter(
    (p) => !orgFilter || String(p?.org_id || "") === orgFilter
  ).length;
  let requestsInWindow = 0;
  let blockedInWindow = 0;
  let errorInWindow = 0;
  let costInWindow = 0;
  let creditsInWindow = 0;
  const dailyBuckets = /* @__PURE__ */ new Map();
  const overviewDaysAnchor = win.dateRange === "custom" ? /* @__PURE__ */ new Date(`${win.endDatePt}T12:00:00-08:00`) : now;
  for (const d of getRecentPtDays(Math.min(win.daysInWindow, 30), overviewDaysAnchor)) {
    dailyBuckets.set(d, {
      date_pt: d,
      requests: 0,
      blocked_requests: 0,
      input_tokens: 0,
      output_tokens: 0,
      credits_consumed: 0,
      cost_usd: 0
    });
  }
  for (const log of usageLogs || []) {
    requestsInWindow += 1;
    const status = String(log?.request_status || "success");
    if (status === "blocked_by_quota" || status === "rate_limited_429") blockedInWindow += 1;
    else if (status === "timeout" || status === "upstream_error") errorInWindow += 1;
    const metrics = resolveLogPricingMetrics(log, directory.sortedDefs);
    costInWindow += metrics.total_cost_usd;
    creditsInWindow += metrics.credits_consumed;
    const dPt = toPtDateStr(log?.created_at);
    if (dPt) {
      const bucket = dailyBuckets.get(dPt) || {
        date_pt: dPt,
        requests: 0,
        blocked_requests: 0,
        input_tokens: 0,
        output_tokens: 0,
        credits_consumed: 0,
        cost_usd: 0
      };
      bucket.requests += 1;
      if (status === "blocked_by_quota" || status === "rate_limited_429") bucket.blocked_requests += 1;
      bucket.input_tokens += Math.max(0, Number(log?.input_tokens || 0));
      bucket.output_tokens += Math.max(0, Number(log?.output_tokens || 0));
      bucket.credits_consumed = Number((bucket.credits_consumed + metrics.credits_consumed).toFixed(4));
      bucket.cost_usd = Number((bucket.cost_usd + metrics.total_cost_usd).toFixed(6));
      dailyBuckets.set(dPt, bucket);
    }
  }
  const allTimeSourceLogs = win.dateRange === "all" ? usageLogs || [] : allTimeUsageLogsRaw || [];
  const allTimeDailyBuckets = /* @__PURE__ */ new Map();
  for (const log of allTimeSourceLogs) {
    const status = String(log?.request_status || "success");
    const metrics = resolveLogPricingMetrics(log, directory.sortedDefs);
    const dPt = toPtDateStr(log?.created_at);
    if (!dPt) continue;
    const bucket = allTimeDailyBuckets.get(dPt) || {
      date_pt: dPt,
      requests: 0,
      blocked_requests: 0,
      input_tokens: 0,
      output_tokens: 0,
      credits_consumed: 0,
      cost_usd: 0
    };
    bucket.requests += 1;
    if (status === "blocked_by_quota" || status === "rate_limited_429") bucket.blocked_requests += 1;
    bucket.input_tokens += Math.max(0, Number(log?.input_tokens || 0));
    bucket.output_tokens += Math.max(0, Number(log?.output_tokens || 0));
    bucket.credits_consumed = Number((bucket.credits_consumed + metrics.credits_consumed).toFixed(4));
    bucket.cost_usd = Number((bucket.cost_usd + metrics.total_cost_usd).toFixed(6));
    allTimeDailyBuckets.set(dPt, bucket);
  }
  const recordedDatesSorted = Array.from(allTimeDailyBuckets.keys()).sort((a, b) => a.localeCompare(b));
  let dailyAiTrendAllTime = recordedDatesSorted.map((d) => allTimeDailyBuckets.get(d));
  if (recordedDatesSorted.length >= 2) {
    const firstMs = Date.parse(`${recordedDatesSorted[0]}T12:00:00Z`);
    const lastMs = Date.parse(`${recordedDatesSorted[recordedDatesSorted.length - 1]}T12:00:00Z`);
    const spanDays = Number.isFinite(firstMs) && Number.isFinite(lastMs) ? Math.round((lastMs - firstMs) / 864e5) + 1 : 0;
    if (spanDays >= 2 && spanDays <= 730) {
      const filled = [];
      for (let i = 0; i < spanDays; i++) {
        const dt = new Date(firstMs + i * 864e5).toISOString().slice(0, 10);
        filled.push(
          allTimeDailyBuckets.get(dt) || {
            date_pt: dt,
            requests: 0,
            blocked_requests: 0,
            input_tokens: 0,
            output_tokens: 0,
            credits_consumed: 0,
            cost_usd: 0
          }
        );
      }
      dailyAiTrendAllTime = filled;
    }
  }
  const recentMonths = getRecentPtMonths(6, now);
  const monthlyMap = /* @__PURE__ */ new Map();
  for (const m of recentMonths) {
    monthlyMap.set(m, {
      period_month: m,
      credits_consumed: 0,
      ai_credit_limit: 0,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
      requests: 0,
      is_live_current_month: m === win.currentPtMonth
    });
  }
  for (const s of periodSummaries || []) {
    const pm = String(s?.period_month || "");
    if (!monthlyMap.has(pm) || pm === win.currentPtMonth) continue;
    const entry = monthlyMap.get(pm);
    entry.credits_consumed = Number((entry.credits_consumed + Number(s.ai_credits_consumed_snapshot || 0)).toFixed(4));
    entry.ai_credit_limit = Number((entry.ai_credit_limit + Number(s.ai_credit_limit_snapshot || 0)).toFixed(4));
    entry.input_tokens += Number(s.input_tokens_snapshot || 0);
    entry.output_tokens += Number(s.output_tokens_snapshot || 0);
    entry.cost_usd = Number((entry.cost_usd + Number(s.total_cost_usd_snapshot || 0)).toFixed(6));
    entry.requests += Number(s.total_requests_snapshot || 0);
  }
  const liveMonthEntry = monthlyMap.get(win.currentPtMonth);
  if (liveMonthEntry) {
    const currentMonthLogs = (usageLogs || []).filter((l) => toPtMonthStr(l?.created_at) === win.currentPtMonth);
    liveMonthEntry.credits_consumed = totalAiConsumed;
    liveMonthEntry.ai_credit_limit = totalAiEntitled;
    liveMonthEntry.input_tokens = totalInputTokensMonth;
    liveMonthEntry.output_tokens = totalOutputTokensMonth;
    liveMonthEntry.cost_usd = totalCostUsdMonth;
    liveMonthEntry.requests = currentMonthLogs.length;
  }
  const allTimeMonthlyMap = /* @__PURE__ */ new Map();
  const ensureMonthEntry = (pm) => {
    let existing = allTimeMonthlyMap.get(pm);
    if (!existing) {
      existing = {
        period_month: pm,
        credits_consumed: 0,
        ai_credit_limit: 0,
        input_tokens: 0,
        output_tokens: 0,
        cost_usd: 0,
        requests: 0,
        is_live_current_month: pm === win.currentPtMonth
      };
      allTimeMonthlyMap.set(pm, existing);
    }
    return existing;
  };
  const archivedMonthsSet = /* @__PURE__ */ new Set();
  for (const s of periodSummaries || []) {
    const pm = String(s?.period_month || "");
    if (!/^\d{4}-\d{2}$/.test(pm) || pm === win.currentPtMonth) continue;
    archivedMonthsSet.add(pm);
    const entry = ensureMonthEntry(pm);
    entry.credits_consumed = Number((entry.credits_consumed + Number(s.ai_credits_consumed_snapshot || 0)).toFixed(4));
    entry.ai_credit_limit = Number((entry.ai_credit_limit + Number(s.ai_credit_limit_snapshot || 0)).toFixed(4));
    entry.input_tokens += Number(s.input_tokens_snapshot || 0);
    entry.output_tokens += Number(s.output_tokens_snapshot || 0);
    entry.cost_usd = Number((entry.cost_usd + Number(s.total_cost_usd_snapshot || 0)).toFixed(6));
    entry.requests += Number(s.total_requests_snapshot || 0);
  }
  for (const dayBucket of allTimeDailyBuckets.values()) {
    const pm = dayBucket.date_pt.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(pm) || pm === win.currentPtMonth || archivedMonthsSet.has(pm)) continue;
    const entry = ensureMonthEntry(pm);
    entry.credits_consumed = Number((entry.credits_consumed + dayBucket.credits_consumed).toFixed(4));
    entry.input_tokens += dayBucket.input_tokens;
    entry.output_tokens += dayBucket.output_tokens;
    entry.cost_usd = Number((entry.cost_usd + dayBucket.cost_usd).toFixed(6));
    entry.requests += dayBucket.requests;
  }
  const liveAllTimeMonth = ensureMonthEntry(win.currentPtMonth);
  const currentMonthAllTimeLogsCount = allTimeSourceLogs.filter(
    (l) => toPtMonthStr(l?.created_at) === win.currentPtMonth
  ).length;
  liveAllTimeMonth.credits_consumed = totalAiConsumed;
  liveAllTimeMonth.ai_credit_limit = totalAiEntitled;
  liveAllTimeMonth.input_tokens = totalInputTokensMonth;
  liveAllTimeMonth.output_tokens = totalOutputTokensMonth;
  liveAllTimeMonth.cost_usd = totalCostUsdMonth;
  liveAllTimeMonth.requests = currentMonthAllTimeLogsCount;
  const sortedRecordedMonths = Array.from(allTimeMonthlyMap.keys()).sort((a, b) => a.localeCompare(b));
  let monthlyAiTrendAllTime = sortedRecordedMonths.map((m) => allTimeMonthlyMap.get(m));
  if (sortedRecordedMonths.length >= 2) {
    const [sYr, sMo] = sortedRecordedMonths[0].split("-").map(Number);
    const [eYr, eMo] = sortedRecordedMonths[sortedRecordedMonths.length - 1].split("-").map(Number);
    const spanMonths = (eYr - sYr) * 12 + (eMo - sMo) + 1;
    if (spanMonths >= 2 && spanMonths <= 120) {
      const filledMonths = [];
      for (let i = 0; i < spanMonths; i++) {
        const d = new Date(Date.UTC(sYr, sMo - 1 + i, 1));
        const pm = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
        filledMonths.push(
          allTimeMonthlyMap.get(pm) || {
            period_month: pm,
            credits_consumed: 0,
            ai_credit_limit: 0,
            input_tokens: 0,
            output_tokens: 0,
            cost_usd: 0,
            requests: 0,
            is_live_current_month: pm === win.currentPtMonth
          }
        );
      }
      monthlyAiTrendAllTime = filledMonths;
    }
  }
  const resourceTotals = {
    gtmos: computeUtilization(
      activeOrgs.reduce((a, r) => a + r.gtmos.used, 0),
      activeOrgs.reduce((a, r) => a + r.gtmos.limit, 0)
    ),
    leads: computeUtilization(
      activeOrgs.reduce((a, r) => a + r.leads.used, 0),
      activeOrgs.reduce((a, r) => a + r.leads.limit, 0)
    ),
    pipeline: computeUtilization(
      activeOrgs.reduce((a, r) => a + r.pipeline.used, 0),
      activeOrgs.reduce((a, r) => a + r.pipeline.limit, 0)
    ),
    ve: computeUtilization(
      activeOrgs.reduce((a, r) => a + r.ve.used, 0),
      activeOrgs.reduce((a, r) => a + r.ve.limit, 0)
    ),
    enterprise_seats: computeUtilization(
      activeOrgs.filter((r) => r.org_type === "Enterprise").reduce((a, r) => a + r.active_seats_allocated, 0),
      activeOrgs.filter((r) => r.org_type === "Enterprise").reduce((a, r) => a + r.purchased_licenses, 0)
    )
  };
  const highRiskOrgs = orgRows.filter(
    (r) => r.highest_risk_band === "warning" || r.highest_risk_band === "critical" || r.highest_risk_band === "exhausted" || r.days_until_expiry !== null && r.days_until_expiry <= 14
  );
  const exhaustedOrgs = orgRows.filter((r) => r.highest_risk_band === "exhausted");
  const unresolvedAlerts = (reconLogs || []).filter((l) => !l?.resolved_at && l?.severity !== "info");
  const latestSnap = Array.isArray(storageSnapshots) && storageSnapshots[0] ? storageSnapshots[0] : null;
  const dbBytes = Number(latestSnap?.total_database_bytes || 0);
  const dbQuota = Number(latestSnap?.configured_db_quota_bytes || 536870912);
  const storageBytes = Number(latestSnap?.total_storage_bucket_bytes || 0);
  const storageQuota = Number(latestSnap?.configured_storage_quota_bytes || 1073741824);
  return {
    ok: true,
    status: 200,
    message: "Loaded Entitlement Monitoring overview.",
    data: {
      current_pt_month: win.currentPtMonth,
      date_window: { date_range: win.dateRange, start_date_pt: win.startDatePt, end_date_pt: win.endDatePt },
      kpis: {
        total_organizations: orgRows.length,
        enterprise_organizations: orgRows.filter((r) => r.org_type === "Enterprise").length,
        personal_organizations: orgRows.filter((r) => r.org_type === "Personal").length,
        active_organizations: activeOrgs.length,
        suspended_organizations: orgRows.filter((r) => r.status === "suspended").length,
        total_users: totalUsers,
        active_licensed_users: activeUsers,
        total_ai_credits_entitled: totalAiEntitled,
        total_ai_credits_consumed: totalAiConsumed,
        ai_credit_utilization_pct: aiUtil.pct,
        ai_credit_band: aiUtil.band,
        total_input_tokens_month: totalInputTokensMonth,
        total_output_tokens_month: totalOutputTokensMonth,
        total_tokens_month: totalInputTokensMonth + totalOutputTokensMonth,
        total_ai_cost_usd_month: totalCostUsdMonth,
        requests_in_window: requestsInWindow,
        blocked_requests_in_window: blockedInWindow,
        error_requests_in_window: errorInWindow,
        credits_logged_in_window: Number(creditsInWindow.toFixed(4)),
        cost_logged_in_window_usd: Number(costInWindow.toFixed(6)),
        high_risk_org_count: highRiskOrgs.length,
        exhausted_org_count: exhaustedOrgs.length,
        active_alert_count: unresolvedAlerts.length + highRiskOrgs.length,
        database_bytes: dbBytes,
        database_quota_bytes: dbQuota,
        database_pct: computeUtilization(dbBytes, dbQuota).pct,
        storage_bucket_bytes: storageBytes,
        storage_quota_bytes: storageQuota,
        storage_pct: computeUtilization(storageBytes, storageQuota).pct,
        latest_storage_snapshot_date: latestSnap?.snapshot_date || null
      },
      resource_totals: resourceTotals,
      monthly_ai_trend: Array.from(monthlyMap.values()).sort((a, b) => a.period_month.localeCompare(b.period_month)),
      monthly_ai_trend_all_time: monthlyAiTrendAllTime,
      daily_ai_trend: Array.from(dailyBuckets.values()).sort((a, b) => a.date_pt.localeCompare(b.date_pt)),
      daily_ai_trend_all_time: dailyAiTrendAllTime,
      top_ai_orgs: [...orgRows].sort((a, b) => b.ai_credits_used - a.ai_credits_used || b.ai_credit_pct - a.ai_credit_pct).slice(0, 10),
      watchlist: highRiskOrgs.sort((a, b) => b.ai_credit_pct - a.ai_credit_pct).slice(0, 12),
      recent_alerts: (reconLogs || []).slice(0, 10).map((row) => ({
        ...row,
        org_name: row?.organization_id ? orgNameMap.get(String(row.organization_id)) || "Workspace" : "Platform"
      }))
    }
  };
};
var handleGetAiCreditAnalytics = async (adminSupabase, _auth, payload = {}) => {
  const now = /* @__PURE__ */ new Date();
  const win = resolveDateWindow({ date_range: payload?.date_range || "30d", ...payload }, now);
  const orgFilter = String(payload?.organization_id || "").trim();
  const modelFilter = String(payload?.model || "").trim().toLowerCase();
  const engineFilter = String(payload?.engine || "").trim().toLowerCase();
  const statusFilter = String(payload?.request_status || "").trim().toLowerCase();
  const directory = await buildOrgDirectoryRows(adminSupabase, now);
  const orgNameMap = new Map(directory.rows.map((r) => [r.organization_id, r.name]));
  let logsQuery = adminSupabase.from("gemini_usage_logs").select("*").order("created_at", { ascending: false }).limit(1e4);
  if (win.startIso) logsQuery = logsQuery.gte("created_at", win.startIso);
  if (win.endIso) logsQuery = logsQuery.lte("created_at", win.endIso);
  if (orgFilter) logsQuery = logsQuery.eq("org_id", orgFilter);
  let summariesQuery = adminSupabase.from("ai_credit_period_summaries").select("*").order("period_month", { ascending: true });
  if (orgFilter) summariesQuery = summariesQuery.eq("organization_id", orgFilter);
  let allTimeAiLogsPromise;
  if (win.dateRange === "all") {
    allTimeAiLogsPromise = Promise.resolve({ data: null });
  } else {
    let allTimeAiLogsQuery = adminSupabase.from("gemini_usage_logs").select("*").order("created_at", { ascending: false }).limit(1e4);
    if (orgFilter) allTimeAiLogsQuery = allTimeAiLogsQuery.eq("org_id", orgFilter);
    allTimeAiLogsPromise = allTimeAiLogsQuery;
  }
  const [{ data: rawLogs }, { data: allTimeRawLogs }, { data: periodSummaries }] = await Promise.all([
    logsQuery,
    allTimeAiLogsPromise,
    summariesQuery
  ]);
  const filteredLogs = (rawLogs || []).filter((l) => {
    if (modelFilter && String(l?.model || "").toLowerCase() !== modelFilter) return false;
    if (engineFilter && String(l?.engine || "").toLowerCase() !== engineFilter) return false;
    if (statusFilter && String(l?.request_status || "").toLowerCase() !== statusFilter) return false;
    return true;
  });
  const dailyMap = /* @__PURE__ */ new Map();
  const aiDaysAnchor = win.dateRange === "custom" ? /* @__PURE__ */ new Date(`${win.endDatePt}T12:00:00-08:00`) : now;
  for (const d of getRecentPtDays(Math.min(win.daysInWindow, 90), aiDaysAnchor)) {
    dailyMap.set(d, {
      date_pt: d,
      requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      input_tokens: 0,
      output_tokens: 0,
      credits_consumed: 0,
      cost_usd: 0
    });
  }
  const byModelMap = /* @__PURE__ */ new Map();
  const byEngineMap = /* @__PURE__ */ new Map();
  const byStatusMap = /* @__PURE__ */ new Map();
  const byOrgMap = /* @__PURE__ */ new Map();
  const byUserMap = /* @__PURE__ */ new Map();
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCachedTokens = 0;
  let totalCredits = 0;
  let totalCostUsd = 0;
  let latencySum = 0;
  let latencyCount = 0;
  let successfulCalls = 0;
  let blockedCalls = 0;
  let rateLimitedCalls = 0;
  let errorCalls = 0;
  for (const log of filteredLogs) {
    const reqStatus = String(log?.request_status || "success");
    const inTok = Math.max(0, Number(log?.input_tokens || 0));
    const outTok = Math.max(0, Number(log?.output_tokens || 0));
    const cachedTok = Math.max(0, Number(log?.cached_tokens || 0));
    const metrics = resolveLogPricingMetrics(log, directory.sortedDefs);
    if (reqStatus === "success") successfulCalls += 1;
    else if (reqStatus === "blocked_by_quota") blockedCalls += 1;
    else if (reqStatus === "rate_limited_429") rateLimitedCalls += 1;
    else errorCalls += 1;
    totalInputTokens += inTok;
    totalOutputTokens += outTok;
    totalCachedTokens += cachedTok;
    totalCredits += metrics.credits_consumed;
    totalCostUsd += metrics.total_cost_usd;
    if (Number.isFinite(Number(log?.latency_ms)) && Number(log?.latency_ms) > 0) {
      latencySum += Number(log.latency_ms);
      latencyCount += 1;
    }
    const dPt = toPtDateStr(log?.created_at);
    if (dPt) {
      const b = dailyMap.get(dPt) || {
        date_pt: dPt,
        requests: 0,
        successful_requests: 0,
        failed_requests: 0,
        input_tokens: 0,
        output_tokens: 0,
        credits_consumed: 0,
        cost_usd: 0
      };
      b.requests += 1;
      if (reqStatus === "success") b.successful_requests += 1;
      else b.failed_requests += 1;
      b.input_tokens += inTok;
      b.output_tokens += outTok;
      b.credits_consumed = Number((b.credits_consumed + metrics.credits_consumed).toFixed(4));
      b.cost_usd = Number((b.cost_usd + metrics.total_cost_usd).toFixed(6));
      dailyMap.set(dPt, b);
    }
    const modelKey = String(log?.model || "unknown");
    const mEntry = byModelMap.get(modelKey) || { model: modelKey, calls: 0, input_tokens: 0, output_tokens: 0, total_tokens: 0, credits_consumed: 0, cost_usd: 0, latency_sum: 0, latency_cnt: 0 };
    mEntry.calls += 1;
    mEntry.input_tokens += inTok;
    mEntry.output_tokens += outTok;
    mEntry.total_tokens += inTok + outTok;
    mEntry.credits_consumed = Number((mEntry.credits_consumed + metrics.credits_consumed).toFixed(4));
    mEntry.cost_usd = Number((mEntry.cost_usd + metrics.total_cost_usd).toFixed(6));
    if (Number(log?.latency_ms) > 0) {
      mEntry.latency_sum += Number(log.latency_ms);
      mEntry.latency_cnt += 1;
    }
    byModelMap.set(modelKey, mEntry);
    const engKey = String(log?.engine || "unknown");
    const eEntry = byEngineMap.get(engKey) || { engine: engKey, calls: 0, error_calls: 0, input_tokens: 0, output_tokens: 0, credits_consumed: 0, cost_usd: 0 };
    eEntry.calls += 1;
    if (reqStatus !== "success") eEntry.error_calls += 1;
    eEntry.input_tokens += inTok;
    eEntry.output_tokens += outTok;
    eEntry.credits_consumed = Number((eEntry.credits_consumed + metrics.credits_consumed).toFixed(4));
    eEntry.cost_usd = Number((eEntry.cost_usd + metrics.total_cost_usd).toFixed(6));
    byEngineMap.set(engKey, eEntry);
    const sEntry = byStatusMap.get(reqStatus) || { request_status: reqStatus, calls: 0, credits_consumed: 0 };
    sEntry.calls += 1;
    sEntry.credits_consumed = Number((sEntry.credits_consumed + metrics.credits_consumed).toFixed(4));
    byStatusMap.set(reqStatus, sEntry);
    const oid = String(log?.org_id || "unassigned");
    const oEntry = byOrgMap.get(oid) || {
      organization_id: oid,
      org_name: orgNameMap.get(oid) || "Personal / Unassigned",
      calls: 0,
      input_tokens: 0,
      output_tokens: 0,
      credits_consumed: 0,
      cost_usd: 0
    };
    oEntry.calls += 1;
    oEntry.input_tokens += inTok;
    oEntry.output_tokens += outTok;
    oEntry.credits_consumed = Number((oEntry.credits_consumed + metrics.credits_consumed).toFixed(4));
    oEntry.cost_usd = Number((oEntry.cost_usd + metrics.total_cost_usd).toFixed(6));
    byOrgMap.set(oid, oEntry);
    const uid = String(log?.user_id || "");
    if (uid) {
      const u = directory.userMap.get(uid);
      const uEntry = byUserMap.get(uid) || {
        user_id: uid,
        email: u?.email || "",
        full_name: u?.full_name || u?.email || uid.slice(0, 8),
        role: u?.role || "free_user",
        org_name: (log?.org_id ? orgNameMap.get(String(log.org_id)) : void 0) || "Personal",
        calls: 0,
        input_tokens: 0,
        output_tokens: 0,
        credits_consumed: 0,
        cost_usd: 0
      };
      uEntry.calls += 1;
      uEntry.input_tokens += inTok;
      uEntry.output_tokens += outTok;
      uEntry.credits_consumed = Number((uEntry.credits_consumed + metrics.credits_consumed).toFixed(4));
      uEntry.cost_usd = Number((uEntry.cost_usd + metrics.total_cost_usd).toFixed(6));
      byUserMap.set(uid, uEntry);
    }
  }
  const allTimeSourceAiLogs = win.dateRange === "all" ? rawLogs || [] : allTimeRawLogs || [];
  const allTimeFilteredAiLogs = allTimeSourceAiLogs.filter((l) => {
    if (modelFilter && String(l?.model || "").toLowerCase() !== modelFilter) return false;
    if (engineFilter && String(l?.engine || "").toLowerCase() !== engineFilter) return false;
    if (statusFilter && String(l?.request_status || "").toLowerCase() !== statusFilter) return false;
    return true;
  });
  const allTimeDailyMap = /* @__PURE__ */ new Map();
  for (const log of allTimeFilteredAiLogs) {
    const reqStatus = String(log?.request_status || "success");
    const inTok = Math.max(0, Number(log?.input_tokens || 0));
    const outTok = Math.max(0, Number(log?.output_tokens || 0));
    const metrics = resolveLogPricingMetrics(log, directory.sortedDefs);
    const dPt = toPtDateStr(log?.created_at);
    if (!dPt) continue;
    const b = allTimeDailyMap.get(dPt) || {
      date_pt: dPt,
      requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      input_tokens: 0,
      output_tokens: 0,
      credits_consumed: 0,
      cost_usd: 0
    };
    b.requests += 1;
    if (reqStatus === "success") b.successful_requests += 1;
    else b.failed_requests += 1;
    b.input_tokens += inTok;
    b.output_tokens += outTok;
    b.credits_consumed = Number((b.credits_consumed + metrics.credits_consumed).toFixed(4));
    b.cost_usd = Number((b.cost_usd + metrics.total_cost_usd).toFixed(6));
    allTimeDailyMap.set(dPt, b);
  }
  const allTimeDatesSorted = Array.from(allTimeDailyMap.keys()).sort((a, b) => a.localeCompare(b));
  let dailySeriesAllTime = allTimeDatesSorted.map((d) => allTimeDailyMap.get(d));
  if (allTimeDatesSorted.length >= 2) {
    const firstMs = Date.parse(`${allTimeDatesSorted[0]}T12:00:00Z`);
    const lastMs = Date.parse(`${allTimeDatesSorted[allTimeDatesSorted.length - 1]}T12:00:00Z`);
    const spanDays = Number.isFinite(firstMs) && Number.isFinite(lastMs) ? Math.round((lastMs - firstMs) / 864e5) + 1 : 0;
    if (spanDays >= 2 && spanDays <= 730) {
      const filled = [];
      for (let i = 0; i < spanDays; i++) {
        const dt = new Date(firstMs + i * 864e5).toISOString().slice(0, 10);
        filled.push(
          allTimeDailyMap.get(dt) || {
            date_pt: dt,
            requests: 0,
            successful_requests: 0,
            failed_requests: 0,
            input_tokens: 0,
            output_tokens: 0,
            credits_consumed: 0,
            cost_usd: 0
          }
        );
      }
      dailySeriesAllTime = filled;
    }
  }
  const monthlyMap = /* @__PURE__ */ new Map();
  for (const m of getRecentPtMonths(6, now)) {
    monthlyMap.set(m, {
      period_month: m,
      credits_consumed: 0,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
      requests: 0,
      is_live_current_month: m === win.currentPtMonth
    });
  }
  for (const ps of periodSummaries || []) {
    const pm = String(ps?.period_month || "");
    if (!monthlyMap.has(pm) || pm === win.currentPtMonth) continue;
    const item = monthlyMap.get(pm);
    item.credits_consumed = Number((item.credits_consumed + Number(ps.ai_credits_consumed_snapshot || 0)).toFixed(4));
    item.input_tokens += Number(ps.input_tokens_snapshot || 0);
    item.output_tokens += Number(ps.output_tokens_snapshot || 0);
    item.cost_usd = Number((item.cost_usd + Number(ps.total_cost_usd_snapshot || 0)).toFixed(6));
    item.requests += Number(ps.total_requests_snapshot || 0);
  }
  const curMonth = monthlyMap.get(win.currentPtMonth);
  if (curMonth) {
    const scopeOrgs = orgFilter ? directory.rows.filter((r) => r.organization_id === orgFilter) : directory.rows;
    curMonth.credits_consumed = Number(scopeOrgs.reduce((a, r) => a + r.ai_credits_used, 0).toFixed(4));
    curMonth.input_tokens = scopeOrgs.reduce((a, r) => a + r.input_token_per_month, 0);
    curMonth.output_tokens = scopeOrgs.reduce((a, r) => a + r.output_token_per_month, 0);
    curMonth.cost_usd = Number(scopeOrgs.reduce((a, r) => a + r.estimated_ai_cost_usd_month, 0).toFixed(6));
    curMonth.requests = (rawLogs || []).filter((l) => toPtMonthStr(l?.created_at) === win.currentPtMonth).length;
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded AI Credit Analytics.",
    data: {
      current_pt_month: win.currentPtMonth,
      filters: {
        organization_id: orgFilter || null,
        model: modelFilter || null,
        engine: engineFilter || null,
        request_status: statusFilter || null,
        date_range: win.dateRange,
        start_date_pt: win.startDatePt,
        end_date_pt: win.endDatePt
      },
      summary: {
        total_calls: filteredLogs.length,
        successful_calls: successfulCalls,
        blocked_calls: blockedCalls,
        rate_limited_calls: rateLimitedCalls,
        error_calls: errorCalls,
        total_input_tokens: totalInputTokens,
        total_output_tokens: totalOutputTokens,
        total_cached_tokens: totalCachedTokens,
        total_tokens: totalInputTokens + totalOutputTokens,
        total_credits_consumed: Number(totalCredits.toFixed(4)),
        total_cost_usd: Number(totalCostUsd.toFixed(6)),
        avg_latency_ms: latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0
      },
      daily_series: Array.from(dailyMap.values()).sort((a, b) => a.date_pt.localeCompare(b.date_pt)),
      daily_series_all_time: dailySeriesAllTime,
      monthly_history: Array.from(monthlyMap.values()).sort((a, b) => a.period_month.localeCompare(b.period_month)),
      by_model: Array.from(byModelMap.values()).map((m) => ({
        model: m.model,
        calls: m.calls,
        input_tokens: m.input_tokens,
        output_tokens: m.output_tokens,
        total_tokens: m.total_tokens,
        credits_consumed: m.credits_consumed,
        cost_usd: m.cost_usd,
        avg_latency_ms: m.latency_cnt > 0 ? Math.round(m.latency_sum / m.latency_cnt) : 0
      })).sort((a, b) => b.credits_consumed - a.credits_consumed || b.calls - a.calls),
      by_engine: Array.from(byEngineMap.values()).sort((a, b) => b.credits_consumed - a.credits_consumed || b.calls - a.calls),
      by_status: Array.from(byStatusMap.values()).sort((a, b) => b.calls - a.calls),
      top_organizations: Array.from(byOrgMap.values()).sort((a, b) => b.credits_consumed - a.credits_consumed).slice(0, 12),
      top_users: Array.from(byUserMap.values()).sort((a, b) => b.credits_consumed - a.credits_consumed).slice(0, 15),
      active_rate_cards: directory.sortedDefs.map((d) => ({
        id: d.id,
        ai_model: d.ai_model,
        input_token_price_per_million: Number(d.input_token_price_per_million || 0),
        output_token_price_per_million: Number(d.output_token_price_per_million || 0),
        credit_input_tokens: Number(d.credit_input_tokens || 0),
        credit_output_tokens: Number(d.credit_output_tokens || 0),
        one_unit_credit_equivalent: Number(d.one_unit_credit_equivalent || 0),
        equivalent_currency: String(d.equivalent_currency || "USD"),
        updated_at: d.updated_at
      }))
    }
  };
};
var handleGetResourceConsumption = async (adminSupabase, _auth, payload = {}) => {
  const now = /* @__PURE__ */ new Date();
  const win = resolveDateWindow({ date_range: payload?.date_range || "30d", ...payload }, now);
  const orgFilter = String(payload?.organization_id || "").trim();
  const resourceFilter = String(payload?.resource_type || "").trim();
  const eventFilter = String(payload?.event_type || "").trim();
  const directory = await buildOrgDirectoryRows(adminSupabase, now);
  const orgRows = orgFilter ? directory.rows.filter((r) => r.organization_id === orgFilter) : directory.rows;
  const orgNameMap = new Map(directory.rows.map((r) => [r.organization_id, r.name]));
  let eventsQuery = adminSupabase.from("resource_consumption_events").select("*").order("occurred_at", { ascending: false }).limit(5e3);
  if (win.startIso) eventsQuery = eventsQuery.gte("occurred_at", win.startIso);
  if (win.endIso) eventsQuery = eventsQuery.lte("occurred_at", win.endIso);
  if (orgFilter) eventsQuery = eventsQuery.eq("org_id", orgFilter);
  if (resourceFilter) eventsQuery = eventsQuery.eq("resource_type", resourceFilter);
  if (eventFilter) eventsQuery = eventsQuery.eq("event_type", eventFilter);
  let allTimeEventsPromise;
  if (win.dateRange === "all") {
    allTimeEventsPromise = Promise.resolve({ data: null });
  } else {
    let allTimeEventsQuery = adminSupabase.from("resource_consumption_events").select("*").order("occurred_at", { ascending: false }).limit(1e4);
    if (orgFilter) allTimeEventsQuery = allTimeEventsQuery.eq("org_id", orgFilter);
    if (resourceFilter) allTimeEventsQuery = allTimeEventsQuery.eq("resource_type", resourceFilter);
    if (eventFilter) allTimeEventsQuery = allTimeEventsQuery.eq("event_type", eventFilter);
    allTimeEventsPromise = allTimeEventsQuery;
  }
  const [{ data: events }, { data: allTimeEventsRaw }] = await Promise.all([
    eventsQuery,
    allTimeEventsPromise
  ]);
  const activeOrgs = orgRows.filter((r) => r.status === "active");
  const authoritativeQuotas = {
    gtmos_campaign: {
      label: "GTMOS Campaigns",
      entitlement_id: "ENT-002",
      ...computeUtilization(
        activeOrgs.reduce((a, r) => a + r.gtmos.used, 0),
        activeOrgs.reduce((a, r) => a + r.gtmos.limit, 0)
      )
    },
    lead_record: {
      label: "Leads (MAX Column)",
      entitlement_id: "ENT-003",
      ...computeUtilization(
        activeOrgs.reduce((a, r) => a + r.leads.used, 0),
        activeOrgs.reduce((a, r) => a + r.leads.limit, 0)
      )
    },
    pipeline_opportunity: {
      label: "Pipeline Opportunities",
      entitlement_id: "ENT-004",
      ...computeUtilization(
        activeOrgs.reduce((a, r) => a + r.pipeline.used, 0),
        activeOrgs.reduce((a, r) => a + r.pipeline.limit, 0)
      )
    },
    ve_business_case: {
      label: "VE Business Cases",
      entitlement_id: "ENT-005",
      ...computeUtilization(
        activeOrgs.reduce((a, r) => a + r.ve.used, 0),
        activeOrgs.reduce((a, r) => a + r.ve.limit, 0)
      )
    },
    enterprise_seat: {
      label: "Enterprise Seats",
      entitlement_id: "ENT-006",
      ...computeUtilization(
        activeOrgs.filter((r) => r.org_type === "Enterprise").reduce((a, r) => a + r.active_seats_allocated, 0),
        activeOrgs.filter((r) => r.org_type === "Enterprise").reduce((a, r) => a + r.purchased_licenses, 0)
      )
    }
  };
  const dailyTimelineMap = /* @__PURE__ */ new Map();
  const resourceDaysAnchor = win.dateRange === "custom" ? /* @__PURE__ */ new Date(`${win.endDatePt}T12:00:00-08:00`) : now;
  for (const d of getRecentPtDays(Math.min(win.daysInWindow, 90), resourceDaysAnchor)) {
    dailyTimelineMap.set(d, {
      date_pt: d,
      gtmos_created: 0,
      leads_created: 0,
      pipeline_created: 0,
      ve_created: 0,
      archived_or_deleted: 0,
      status_changed: 0,
      total_events: 0
    });
  }
  const byTypeMap = /* @__PURE__ */ new Map();
  for (const rt of ["gtmos_campaign", "lead_record", "pipeline_opportunity", "ve_business_case"]) {
    byTypeMap.set(rt, {
      resource_type: rt,
      created: 0,
      status_changed: 0,
      archived: 0,
      restored: 0,
      deleted: 0,
      net_delta: 0
    });
  }
  for (const ev of events || []) {
    const rt = String(ev?.resource_type || "");
    const et = String(ev?.event_type || "");
    const delta = Number(ev?.quantity_delta || 0);
    const tEntry = byTypeMap.get(rt);
    if (tEntry) {
      if (et === "created") tEntry.created += 1;
      else if (et === "status_changed") tEntry.status_changed += 1;
      else if (et === "archived") tEntry.archived += 1;
      else if (et === "restored") tEntry.restored += 1;
      else if (et === "deleted") tEntry.deleted += 1;
      tEntry.net_delta += delta;
    }
    const dPt = toPtDateStr(ev?.occurred_at);
    if (dPt) {
      const bucket = dailyTimelineMap.get(dPt) || {
        date_pt: dPt,
        gtmos_created: 0,
        leads_created: 0,
        pipeline_created: 0,
        ve_created: 0,
        archived_or_deleted: 0,
        status_changed: 0,
        total_events: 0
      };
      bucket.total_events += 1;
      if (et === "created") {
        if (rt === "gtmos_campaign") bucket.gtmos_created += 1;
        else if (rt === "lead_record") bucket.leads_created += 1;
        else if (rt === "pipeline_opportunity") bucket.pipeline_created += 1;
        else if (rt === "ve_business_case") bucket.ve_created += 1;
      } else if (et === "archived" || et === "deleted") {
        bucket.archived_or_deleted += 1;
      } else if (et === "status_changed" || et === "restored") {
        bucket.status_changed += 1;
      }
      dailyTimelineMap.set(dPt, bucket);
    }
  }
  const allTimeSourceEvents = win.dateRange === "all" ? events || [] : allTimeEventsRaw || [];
  const allTimeTimelineMap = /* @__PURE__ */ new Map();
  for (const ev of allTimeSourceEvents) {
    const rt = String(ev?.resource_type || "");
    const et = String(ev?.event_type || "");
    const dPt = toPtDateStr(ev?.occurred_at);
    if (!dPt) continue;
    const bucket = allTimeTimelineMap.get(dPt) || {
      date_pt: dPt,
      gtmos_created: 0,
      leads_created: 0,
      pipeline_created: 0,
      ve_created: 0,
      archived_or_deleted: 0,
      status_changed: 0,
      total_events: 0
    };
    bucket.total_events += 1;
    if (et === "created") {
      if (rt === "gtmos_campaign") bucket.gtmos_created += 1;
      else if (rt === "lead_record") bucket.leads_created += 1;
      else if (rt === "pipeline_opportunity") bucket.pipeline_created += 1;
      else if (rt === "ve_business_case") bucket.ve_created += 1;
    } else if (et === "archived" || et === "deleted") {
      bucket.archived_or_deleted += 1;
    } else if (et === "status_changed" || et === "restored") {
      bucket.status_changed += 1;
    }
    allTimeTimelineMap.set(dPt, bucket);
  }
  const allTimeEventDates = Array.from(allTimeTimelineMap.keys()).sort((a, b) => a.localeCompare(b));
  let timelineDailyAllTime = allTimeEventDates.map((d) => allTimeTimelineMap.get(d));
  if (allTimeEventDates.length >= 2) {
    const firstMs = Date.parse(`${allTimeEventDates[0]}T12:00:00Z`);
    const lastMs = Date.parse(`${allTimeEventDates[allTimeEventDates.length - 1]}T12:00:00Z`);
    const spanDays = Number.isFinite(firstMs) && Number.isFinite(lastMs) ? Math.round((lastMs - firstMs) / 864e5) + 1 : 0;
    if (spanDays >= 2 && spanDays <= 730) {
      const filled = [];
      for (let i = 0; i < spanDays; i++) {
        const dt = new Date(firstMs + i * 864e5).toISOString().slice(0, 10);
        filled.push(
          allTimeTimelineMap.get(dt) || {
            date_pt: dt,
            gtmos_created: 0,
            leads_created: 0,
            pipeline_created: 0,
            ve_created: 0,
            archived_or_deleted: 0,
            status_changed: 0,
            total_events: 0
          }
        );
      }
      timelineDailyAllTime = filled;
    }
  }
  const highUtilizationOrgs = orgRows.filter(
    (r) => r.gtmos.pct >= 80 || r.leads.pct >= 80 || r.pipeline.pct >= 80 || r.ve.pct >= 80 || r.org_type === "Enterprise" && r.seats.pct >= 80
  ).sort((a, b) => Math.max(b.gtmos.pct, b.leads.pct, b.pipeline.pct, b.ve.pct) - Math.max(a.gtmos.pct, a.leads.pct, a.pipeline.pct, a.ve.pct));
  return {
    ok: true,
    status: 200,
    message: "Loaded Resource Consumption & Lifecycle Telemetry.",
    data: {
      authoritative_quotas: authoritativeQuotas,
      by_resource_type: Array.from(byTypeMap.values()),
      timeline_daily: Array.from(dailyTimelineMap.values()).sort((a, b) => a.date_pt.localeCompare(b.date_pt)),
      timeline_daily_all_time: timelineDailyAllTime,
      high_utilization_orgs: highUtilizationOrgs.slice(0, 25),
      recent_events: (events || []).slice(0, 60).map((ev) => {
        const user = ev?.user_id ? directory.userMap.get(String(ev.user_id)) : void 0;
        return {
          ...ev,
          org_name: ev?.org_id ? orgNameMap.get(String(ev.org_id)) || "Workspace" : "Personal",
          user_email: user?.email || "",
          user_name: user?.full_name || user?.email || ""
        };
      })
    }
  };
};
var handleListOrgUsage = async (adminSupabase, _auth, payload = {}) => {
  const directory = await buildOrgDirectoryRows(adminSupabase);
  const search = String(payload?.search || "").trim().toLowerCase();
  const orgTypeFilter = String(payload?.org_type || "all").trim();
  const statusFilter = String(payload?.status || "all").trim().toLowerCase();
  const riskFilter = String(payload?.risk_level || "all").trim().toLowerCase();
  const sortBy = String(payload?.sort_by || "ai_pct").trim();
  const sortDir = String(payload?.sort_dir || "desc").trim().toLowerCase() === "asc" ? 1 : -1;
  const page = Math.max(1, Math.floor(Number(payload?.page || 1)));
  const pageSize = Math.max(1, Math.min(200, Math.floor(Number(payload?.page_size || 25))));
  let filtered = directory.rows.filter((r) => {
    if (orgTypeFilter && orgTypeFilter !== "all" && r.org_type !== orgTypeFilter) return false;
    if (statusFilter && statusFilter !== "all" && r.status.toLowerCase() !== statusFilter) return false;
    if (riskFilter && riskFilter !== "all" && r.highest_risk_band !== riskFilter) return false;
    if (search) {
      const hay = `${r.name} ${r.owner_email} ${r.owner_name} ${r.plan_name} ${r.plan_code} ${r.organization_id}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
  filtered = filtered.sort((a, b) => {
    if (sortBy === "name") return a.name.localeCompare(b.name) * sortDir;
    if (sortBy === "credits_used") return (a.ai_credits_used - b.ai_credits_used) * sortDir;
    if (sortBy === "storage_bytes") return (a.storage_total_bytes - b.storage_total_bytes) * sortDir;
    if (sortBy === "expires_at") {
      return String(a.expires_at || "9999-12-31").localeCompare(String(b.expires_at || "9999-12-31")) * sortDir;
    }
    return (a.ai_credit_pct - b.ai_credit_pct) * sortDir;
  });
  const total = filtered.length;
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);
  return {
    ok: true,
    status: 200,
    message: "Loaded Organization Usage directory.",
    data: {
      items,
      total,
      page,
      page_size: pageSize,
      summary: {
        total_orgs: directory.rows.length,
        enterprise_count: directory.rows.filter((r) => r.org_type === "Enterprise").length,
        personal_count: directory.rows.filter((r) => r.org_type === "Personal").length,
        warning_or_higher: directory.rows.filter((r) => ["warning", "critical", "exhausted"].includes(r.highest_risk_band)).length,
        exhausted_count: directory.rows.filter((r) => r.highest_risk_band === "exhausted").length
      }
    }
  };
};
var handleGetOrgUsageDetail = async (adminSupabase, _auth, payload = {}) => {
  const organizationId = String(payload?.organization_id || "").trim();
  if (!organizationId) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_INVALID_INPUT",
      message: "organization_id is required."
    };
  }
  const now = /* @__PURE__ */ new Date();
  const directory = await buildOrgDirectoryRows(adminSupabase, now);
  const orgSummary = directory.rows.find((r) => r.organization_id === organizationId);
  if (!orgSummary) {
    return {
      ok: false,
      status: 404,
      code: "MONITORING_NOT_FOUND",
      message: `Organization ${organizationId} was not found.`
    };
  }
  const win = resolveDateWindow({ date_range: payload?.date_range || "30d", ...payload }, now);
  const baselineRole = orgSummary.org_type === "Enterprise" ? "enterprise_user" : orgSummary.owner_role;
  const seatMultiplier = orgSummary.org_type === "Enterprise" ? orgSummary.purchased_licenses : 1;
  const [
    { data: orgLogs },
    { data: orgEvents },
    { data: orgPeriodSummaries },
    { data: orgStorageSnaps },
    { data: matrixRows },
    { data: entCatalog },
    { data: orgReconLogs }
  ] = await Promise.all([
    adminSupabase.from("gemini_usage_logs").select("*").eq("org_id", organizationId).order("created_at", { ascending: false }).limit(500),
    adminSupabase.from("resource_consumption_events").select("*").eq("org_id", organizationId).order("occurred_at", { ascending: false }).limit(200),
    adminSupabase.from("ai_credit_period_summaries").select("*").eq("organization_id", organizationId).order("period_month", { ascending: true }),
    adminSupabase.from("org_storage_snapshots").select("*").eq("organization_id", organizationId).order("snapshot_date", { ascending: false }).limit(30),
    adminSupabase.from("role_entitlement_matrix").select("*").eq("role", baselineRole),
    adminSupabase.from("entitlement_catalog").select("id, entitlement_key, seat_scalable"),
    adminSupabase.from("entitlement_reconciliation_logs").select("*").eq("organization_id", organizationId).order("detected_at", { ascending: false }).limit(25)
  ]);
  const catById = new Map((entCatalog || []).map((c) => [String(c.id), c]));
  const matrixBaseline = {};
  for (const row of matrixRows || []) {
    const cat = catById.get(String(row.entitlement_id));
    if (!cat?.entitlement_key) continue;
    const baseNum = row.numeric_value !== null && row.numeric_value !== void 0 ? Number(row.numeric_value) : null;
    matrixBaseline[String(cat.entitlement_key)] = baseNum !== null && cat.seat_scalable ? baseNum * seatMultiplier : baseNum;
  }
  const orgMemberships = directory.rawMemberships.filter((m) => String(m.organization_id) === organizationId);
  const orgAllocsByMem = /* @__PURE__ */ new Map();
  for (const a of directory.rawAllocations) {
    if (String(a.organization_id) === organizationId && a.membership_id) {
      orgAllocsByMem.set(String(a.membership_id), a);
    }
  }
  const userAiStats = /* @__PURE__ */ new Map();
  const dailyMap = /* @__PURE__ */ new Map();
  const detailDaysAnchor = win.dateRange === "custom" ? /* @__PURE__ */ new Date(`${win.endDatePt}T12:00:00-08:00`) : now;
  for (const d of getRecentPtDays(Math.min(win.daysInWindow, 30), detailDaysAnchor)) {
    dailyMap.set(d, { date_pt: d, calls: 0, input_tokens: 0, output_tokens: 0, credits_consumed: 0, cost_usd: 0 });
  }
  for (const log of orgLogs || []) {
    const metrics = resolveLogPricingMetrics(log, directory.sortedDefs);
    const uid = String(log?.user_id || "");
    if (uid) {
      const s = userAiStats.get(uid) || { calls: 0, input_tokens: 0, output_tokens: 0, credits_consumed: 0, cost_usd: 0 };
      s.calls += 1;
      s.input_tokens += Math.max(0, Number(log?.input_tokens || 0));
      s.output_tokens += Math.max(0, Number(log?.output_tokens || 0));
      s.credits_consumed = Number((s.credits_consumed + metrics.credits_consumed).toFixed(4));
      s.cost_usd = Number((s.cost_usd + metrics.total_cost_usd).toFixed(6));
      userAiStats.set(uid, s);
    }
    const dPt = toPtDateStr(log?.created_at);
    if (dPt && dailyMap.has(dPt)) {
      const b = dailyMap.get(dPt);
      b.calls += 1;
      b.input_tokens += Math.max(0, Number(log?.input_tokens || 0));
      b.output_tokens += Math.max(0, Number(log?.output_tokens || 0));
      b.credits_consumed = Number((b.credits_consumed + metrics.credits_consumed).toFixed(4));
      b.cost_usd = Number((b.cost_usd + metrics.total_cost_usd).toFixed(6));
    }
  }
  const userCreatedCounts = /* @__PURE__ */ new Map();
  for (const ev of orgEvents || []) {
    if (ev?.event_type === "created" && ev?.user_id) {
      const uid = String(ev.user_id);
      userCreatedCounts.set(uid, (userCreatedCounts.get(uid) || 0) + 1);
    }
  }
  const members = orgMemberships.map((m) => {
    const uid = String(m.user_id);
    const u = directory.userMap.get(uid);
    const alloc = orgAllocsByMem.get(String(m.id));
    const ai = userAiStats.get(uid) || { calls: 0, input_tokens: 0, output_tokens: 0, credits_consumed: 0, cost_usd: 0 };
    return {
      membership_id: m.id,
      user_id: uid,
      email: u?.email || "",
      full_name: u?.full_name || u?.email || uid.slice(0, 8),
      platform_role: u?.role || "free_user",
      membership_role: m.membership_role || "member",
      membership_status: m.status || "active",
      license_status: alloc?.status || "unlicensed",
      records_created: userCreatedCounts.get(uid) || 0,
      ...ai
    };
  });
  const latestOrgStorage = Array.isArray(orgStorageSnaps) && orgStorageSnaps[0] ? orgStorageSnaps[0] : null;
  return {
    ok: true,
    status: 200,
    message: `Loaded organization usage detail for ${orgSummary.name}.`,
    data: {
      organization: orgSummary,
      matrix_baseline: {
        compared_role: baselineRole,
        seat_multiplier: seatMultiplier,
        expected: matrixBaseline
      },
      members,
      daily_ai_trend: Array.from(dailyMap.values()).sort((a, b) => a.date_pt.localeCompare(b.date_pt)),
      monthly_history: orgPeriodSummaries || [],
      recent_ai_logs: (orgLogs || []).slice(0, 50).map((l) => ({
        ...l,
        ...resolveLogPricingMetrics(l, directory.sortedDefs),
        user_email: directory.userMap.get(String(l.user_id))?.email || ""
      })),
      recent_resource_events: (orgEvents || []).slice(0, 50).map((ev) => ({
        ...ev,
        user_email: ev?.user_id ? directory.userMap.get(String(ev.user_id))?.email || "" : ""
      })),
      storage_snapshot: latestOrgStorage,
      storage_history: [...orgStorageSnaps || []].reverse(),
      reconciliation_alerts: orgReconLogs || []
    }
  };
};

// supabase/functions/_shared/entitlement-monitoring/handlersOps.ts
var handleGetStorageMetrics = async (adminSupabase, _auth, _payload = {}) => {
  const [{ data: snapshots, error: snapErr }, { data: orgs }] = await Promise.all([
    adminSupabase.from("storage_usage_snapshots").select("*").order("snapshot_date", { ascending: false }).limit(90),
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
  let orgSnapshots = [];
  if (latest?.id) {
    const { data: oss } = await adminSupabase.from("org_storage_snapshots").select("*").eq("snapshot_id", latest.id).order("total_footprint_bytes", { ascending: false });
    orgSnapshots = oss || [];
  }
  const orgById = new Map((orgs || []).map((o) => [String(o.id), o]));
  const totalDb = Number(latest?.total_database_bytes || 0);
  const dbQuota = Number(latest?.configured_db_quota_bytes || 536870912);
  const totalBucket = Number(latest?.total_storage_bucket_bytes || 0);
  const storageQuota = Number(latest?.configured_storage_quota_bytes || 1073741824);
  const orgFootprints = orgSnapshots.map((row) => {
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
      share_of_platform_pct: Number((totalFootprint / totalPlatformCombined * 100).toFixed(2)),
      module_breakdown: row.module_breakdown || {}
    };
  });
  const topTables = Array.isArray(latest?.table_breakdown) ? [...latest.table_breakdown].sort(
    (a, b) => Number(b?.total_bytes || 0) - Number(a?.total_bytes || 0)
  ) : [];
  const buckets = Array.isArray(latest?.bucket_breakdown) ? [...latest.bucket_breakdown].sort(
    (a, b) => Number(b?.total_bytes || 0) - Number(a?.total_bytes || 0)
  ) : [];
  return {
    ok: true,
    status: 200,
    message: "Loaded Database & Storage Metrics.",
    data: {
      latest_snapshot: latest ? {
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
      } : null,
      history: [...snapshots || []].reverse().map((s) => ({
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
var MIN_STORAGE_QUOTA_BYTES = 1048576;
var MAX_STORAGE_QUOTA_BYTES = 10995116277760;
var parseValidatedQuotaBytes = (raw) => {
  if (raw === void 0 || raw === null || raw === "") {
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
var handleCaptureStorageSnapshot = async (adminSupabase, auth, payload = {}) => {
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
  if (dbQuota === null || storageQuota === null) {
    const { data: latestRows } = await adminSupabase.from("storage_usage_snapshots").select("configured_db_quota_bytes, configured_storage_quota_bytes").order("snapshot_date", { ascending: false }).limit(1);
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
var handleUpdateStorageQuotas = async (adminSupabase, auth, payload = {}) => {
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
  const { data: latestRows, error: latestErr } = await adminSupabase.from("storage_usage_snapshots").select("id, snapshot_date, configured_db_quota_bytes, configured_storage_quota_bytes").order("snapshot_date", { ascending: false }).limit(1);
  if (latestErr) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_QUERY_ERROR",
      message: latestErr.message || "Failed to read current storage quota configuration."
    };
  }
  const latest = Array.isArray(latestRows) && latestRows[0] ? latestRows[0] : null;
  const previousDbQuota = Number(latest?.configured_db_quota_bytes || 536870912);
  const previousStorageQuota = Number(latest?.configured_storage_quota_bytes || 1073741824);
  const nextDbQuota = parsedDb.value ?? previousDbQuota;
  const nextStorageQuota = parsedStorage.value ?? previousStorageQuota;
  if (latest?.id) {
    const updatePatch = {};
    if (parsedDb.value !== null) updatePatch.configured_db_quota_bytes = parsedDb.value;
    if (parsedStorage.value !== null) updatePatch.configured_storage_quota_bytes = parsedStorage.value;
    const { error: updateErr } = await adminSupabase.from("storage_usage_snapshots").update(updatePatch).eq("id", latest.id);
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
var handleListTransactions = async (adminSupabase, _auth, payload = {}) => {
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
    let q2 = adminSupabase.from("resource_consumption_events").select("*").order("occurred_at", { ascending: false }).limit(2e3);
    if (win.startIso) q2 = q2.gte("occurred_at", win.startIso);
    if (win.endIso) q2 = q2.lte("occurred_at", win.endIso);
    if (orgFilter) q2 = q2.eq("org_id", orgFilter);
    if (userFilter) q2 = q2.eq("user_id", userFilter);
    const { data: rows2 } = await q2;
    const enriched2 = (rows2 || []).map((r) => {
      const u = r?.user_id ? directory.userMap.get(String(r.user_id)) : void 0;
      return {
        ...r,
        org_name: r?.org_id ? orgNameMap.get(String(r.org_id)) || "Workspace" : "Personal",
        user_email: u?.email || "",
        user_name: u?.full_name || u?.email || ""
      };
    }).filter((r) => {
      if (resourceFilter && String(r.resource_type || "").toLowerCase() !== resourceFilter) return false;
      if (eventFilter && String(r.event_type || "").toLowerCase() !== eventFilter) return false;
      if (search) {
        const hay = `${r.record_label || ""} ${r.source_record_id || ""} ${r.org_name} ${r.user_email} ${r.resource_type}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
    const total2 = enriched2.length;
    const items2 = enriched2.slice((page - 1) * pageSize, page * pageSize);
    return {
      ok: true,
      status: 200,
      message: "Loaded resource consumption ledger.",
      data: { ledger_type: ledgerType, items: items2, total: total2, page, page_size: pageSize }
    };
  }
  if (ledgerType === "reconciliation") {
    let q2 = adminSupabase.from("entitlement_reconciliation_logs").select("*").order("detected_at", { ascending: false }).limit(1e3);
    if (orgFilter) q2 = q2.eq("organization_id", orgFilter);
    const { data: rows2 } = await q2;
    const enriched2 = (rows2 || []).map((r) => ({
      ...r,
      org_name: r?.organization_id ? orgNameMap.get(String(r.organization_id)) || "Workspace" : "Platform"
    })).filter((r) => {
      if (severityFilter && String(r.severity || "").toLowerCase() !== severityFilter) return false;
      if (search) {
        const hay = `${r.discrepancy_type || ""} ${r.check_category || ""} ${r.org_name} ${r.expected_value || ""} ${r.actual_value || ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
    const total2 = enriched2.length;
    const items2 = enriched2.slice((page - 1) * pageSize, page * pageSize);
    return {
      ok: true,
      status: 200,
      message: "Loaded EFME reconciliation logs.",
      data: { ledger_type: ledgerType, items: items2, total: total2, page, page_size: pageSize }
    };
  }
  if (ledgerType === "admin_audit") {
    const { data: rows2 } = await adminSupabase.from("revos_auth_audit_logs").select("*").order("created_at", { ascending: false }).limit(1e3);
    const enriched2 = (rows2 || []).map((r) => {
      const actor = r?.actor_user_id ? directory.userMap.get(String(r.actor_user_id)) : void 0;
      const target = r?.target_user_id ? directory.userMap.get(String(r.target_user_id)) : void 0;
      return {
        ...r,
        actor_email: actor?.email || "",
        target_email: target?.email || ""
      };
    }).filter((r) => {
      if (search) {
        const hay = `${r.action || ""} ${r.actor_email} ${r.target_email} ${JSON.stringify(r.details || {})}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
    const total2 = enriched2.length;
    const items2 = enriched2.slice((page - 1) * pageSize, page * pageSize);
    return {
      ok: true,
      status: 200,
      message: "Loaded governance audit trail.",
      data: { ledger_type: ledgerType, items: items2, total: total2, page, page_size: pageSize }
    };
  }
  let q = adminSupabase.from("gemini_usage_logs").select("*").order("created_at", { ascending: false }).limit(5e3);
  if (win.startIso) q = q.gte("created_at", win.startIso);
  if (win.endIso) q = q.lte("created_at", win.endIso);
  if (orgFilter) q = q.eq("org_id", orgFilter);
  if (userFilter) q = q.eq("user_id", userFilter);
  const { data: rows } = await q;
  const enriched = (rows || []).map((log) => {
    const u = log?.user_id ? directory.userMap.get(String(log.user_id)) : void 0;
    const metrics = resolveLogPricingMetrics(log, directory.sortedDefs);
    return {
      ...log,
      ...metrics,
      org_name: log?.org_id ? orgNameMap.get(String(log.org_id)) || "Workspace" : "Personal",
      user_email: u?.email || "",
      user_name: u?.full_name || u?.email || ""
    };
  }).filter((r) => {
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
        total_credits: Number(enriched.reduce((a, r) => a + Number(r.credits_consumed || 0), 0).toFixed(4)),
        total_cost_usd: Number(enriched.reduce((a, r) => a + Number(r.total_cost_usd || 0), 0).toFixed(6)),
        total_tokens: enriched.reduce((a, r) => a + Number(r.input_tokens || 0) + Number(r.output_tokens || 0), 0)
      }
    }
  };
};
var handleRunReconciliation = async (adminSupabase, auth, payload = {}) => {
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
  const orgNameMap = new Map((orgs || []).map((o) => [String(o.id), String(o.name || "Workspace")]));
  const enrichedLogs = (recentLogs || []).map((l) => ({
    ...l,
    org_name: l?.organization_id ? orgNameMap.get(String(l.organization_id)) || "Workspace" : "Platform"
  }));
  const runFindings = runId ? enrichedLogs.filter((l) => String(l.run_id) === runId) : [];
  return {
    ok: true,
    status: 200,
    message: autoRemediate ? "Executed EFME reconciliation audit with auto-remediation." : "Executed EFME reconciliation audit.",
    data: {
      audit_result: auditResult,
      run_findings: runFindings,
      recent_logs: enrichedLogs
    }
  };
};
var handleExportReport = async (adminSupabase, auth, payload = {}) => {
  const dataset = String(payload?.dataset || "transactions").trim().toLowerCase();
  const format = String(payload?.format || "csv").trim().toLowerCase() === "json" ? "json" : "csv";
  const stamp = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  let rows = [];
  let headers = [];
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
    const list = st.ok ? st.data?.organization_footprints || [] : [];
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
    const byOrg = analytics.ok ? analytics.data?.top_organizations || [] : [];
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
    const tx = await handleListTransactions(adminSupabase, auth, { ...payload, ledger_type: "reconciliation", page: 1, page_size: 2e3 });
    const list = tx.ok ? tx.data?.items || [] : [];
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
    const tx = await handleListTransactions(adminSupabase, auth, { ...payload, ledger_type: "resource_events", page: 1, page_size: 2e3 });
    const list = tx.ok ? tx.data?.items || [] : [];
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
    const tx = await handleListTransactions(adminSupabase, auth, { ...payload, ledger_type: "ai_calls", page: 1, page_size: 2e3 });
    const list = tx.ok ? tx.data?.items || [] : [];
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
var ALLOWED_PURGE_DATASETS = [
  "gemini_usage_logs",
  "resource_consumption_events",
  "storage_usage_snapshots",
  "entitlement_reconciliation_logs",
  "ai_credit_period_summaries"
];
var ALLOWED_PURGE_DATASET_SET = new Set(ALLOWED_PURGE_DATASETS);
var isValidIsoDateOnly = (raw) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
var parsePurgeParams = (payload = {}) => {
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
  const unique = [];
  for (const item of rawDatasets) {
    const key = String(item || "").trim();
    if (!ALLOWED_PURGE_DATASET_SET.has(key)) {
      return {
        ok: false,
        message: `Dataset "${key || "(empty)"}" is protected or invalid and cannot be purged.`
      };
    }
    if (!unique.includes(key)) {
      unique.push(key);
    }
  }
  return { ok: true, startDate, endDate, datasets: unique };
};
var handlePreviewPurgeMonitoringData = async (adminSupabase, _auth, payload = {}) => {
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
      message: rpcErr.message || "Failed to preview affected monitoring records. Ensure migration 20270103_monitoring_date_range_purge.sql has been applied."
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Previewed historical monitoring records eligible for deletion.",
    data: rpcRes
  };
};
var handlePurgeMonitoringData = async (adminSupabase, auth, payload = {}, reauthResult) => {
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
      message: previewErr.message || "Failed to validate monitoring purge scope. Ensure migration 20270103_monitoring_date_range_purge.sql has been applied."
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
      message: "This date range includes the current Pacific Time month. Please check the acknowledgment box confirming live quota buckets will remain unchanged."
    };
  }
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

// supabase/functions/_shared/entitlement-monitoring/index.ts
var ACTION_PERMISSION_MAP = {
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
var handleEntitlementMonitoringRequest = async (req, adminSupabase, anonKey) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: MONITORING_CORS_HEADERS });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();
    const payload = body?.payload && typeof body.payload === "object" ? body.payload : body;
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
    if (payload?.scope_mode && String(payload.scope_mode).trim().toLowerCase() !== "platform" && auth.callerRole !== "super_admin") {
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
  } catch (err) {
    return jsonErr(
      "MONITORING_INTERNAL_ERROR",
      err?.message || "Unexpected internal failure in entitlement-monitoring.",
      500
    );
  }
};

// <stdin>
var getEnv = (key) => {
  try {
    return globalThis.Deno?.env?.get(key) || "";
  } catch {
    return "";
  }
};
serve(async (req) => {
  const supabaseUrl = getEnv("SUPABASE_URL").trim();
  const anonKey = getEnv("SUPABASE_ANON_KEY").trim();
  const serviceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY").trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonErr("MONITORING_INTERNAL_ERROR", "Server configuration incomplete for Entitlement Monitoring service.", 500);
  }
  const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return await handleEntitlementMonitoringRequest(req, adminSupabase, anonKey);
});
