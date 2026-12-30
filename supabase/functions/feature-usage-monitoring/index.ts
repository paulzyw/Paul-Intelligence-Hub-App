// Self-contained Supabase Edge Function bundle (generated from supabase/functions/_shared/fuim/).
// Zero relative imports so it deploys cleanly via Supabase Dashboard, Management API, or CLI.


// <stdin>
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// supabase/functions/_shared/fuim/types.ts
var SUPER_ADMIN_FUIM_PERMISSIONS = [
  "fuim.view",
  "fuim.export",
  "fuim.reconcile",
  "fuim.purge",
  "fuim.track_client"
];
var FUIM_PERMISSION_ALIASES = {
  "fuim.view": "fuim.view",
  "fuim.export": "fuim.export",
  "fuim.reconcile": "fuim.reconcile",
  "fuim.purge": "fuim.purge",
  "fuim.track_client": "fuim.track_client",
  FUIM_VIEW: "fuim.view",
  FUIM_EXPORT: "fuim.export",
  FUIM_RECONCILE: "fuim.reconcile",
  FUIM_PURGE: "fuim.purge",
  FUIM_TRACK_CLIENT: "fuim.track_client"
};
var ALL_FUIM_EVENT_TYPES = [
  "ACCESS",
  "VIEW",
  "EXECUTE",
  "EXPORT",
  "DENIED"
];
var CLIENT_ALLOWED_EVENT_TYPES = [
  "ACCESS",
  "VIEW",
  "EXPORT",
  "DENIED"
];
var INTERNAL_FUIM_ROLES = /* @__PURE__ */ new Set([
  "super_admin",
  "revos_admin",
  "strategic_partner"
]);
var INTERNAL_FUIM_FEATURE_IDS = /* @__PURE__ */ new Set(["PA-001", "PA-002"]);
var FUIM_CORS_HEADERS = {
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
      ...FUIM_CORS_HEADERS,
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
      ...FUIM_CORS_HEADERS,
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
  return jsonErr(res.code || "FUIM_ERROR", res.message, res.status, res.details || []);
};

// supabase/functions/_shared/fuim/utils.ts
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
var isValidIsoDateOnly = (raw) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
var isValidUuid = (raw) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
  String(raw || "").trim()
);
var resolveFuimDateWindow = (payload = {}, now = /* @__PURE__ */ new Date()) => {
  const currentPtMonth = getPtMonthStr(now);
  const todayPt = getPtTodayDateStr(now);
  const rawRange = String(payload?.date_range || "30d").trim().toLowerCase();
  const explicitStart = String(payload?.start_date || "").trim().slice(0, 10);
  const explicitEnd = String(payload?.end_date || "").trim().slice(0, 10);
  if (rawRange === "custom" || isValidIsoDateOnly(explicitStart)) {
    let startDatePt2 = isValidIsoDateOnly(explicitStart) ? explicitStart : todayPt;
    let endDatePt = isValidIsoDateOnly(explicitEnd) ? explicitEnd : todayPt;
    if (startDatePt2 > endDatePt) {
      const tmp = startDatePt2;
      startDatePt2 = endDatePt;
      endDatePt = tmp;
    }
    const startMs = Date.parse(`${startDatePt2}T00:00:00Z`);
    const endMs = Date.parse(`${endDatePt}T00:00:00Z`);
    const diffDays = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(1, Math.round((endMs - startMs) / 864e5) + 1) : 30;
    return {
      dateRange: "custom",
      startDatePt: startDatePt2,
      endDatePt,
      currentPtMonth,
      daysInWindow: diffDays
    };
  }
  if (rawRange === "all") {
    return {
      dateRange: "all",
      startDatePt: "2020-01-01",
      endDatePt: todayPt,
      currentPtMonth,
      daysInWindow: 365
    };
  }
  if (rawRange === "current_month") {
    const monthStartPt = `${currentPtMonth}-01`;
    const startMs = Date.parse(`${monthStartPt}T00:00:00Z`);
    const endMs = Date.parse(`${todayPt}T00:00:00Z`);
    const diffDays = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(1, Math.round((endMs - startMs) / 864e5) + 1) : 30;
    return {
      dateRange: "current_month",
      startDatePt: monthStartPt,
      endDatePt: todayPt,
      currentPtMonth,
      daysInWindow: Math.min(31, diffDays)
    };
  }
  if (rawRange === "today" || rawRange === "1d") {
    return {
      dateRange: "1d",
      startDatePt: todayPt,
      endDatePt: todayPt,
      currentPtMonth,
      daysInWindow: 1
    };
  }
  const days = rawRange === "7d" ? 7 : rawRange === "90d" ? 90 : 30;
  const startDt = new Date(now.getTime() - (days - 1) * 864e5);
  const startDatePt = getPtTodayDateStr(startDt);
  return {
    dateRange: rawRange === "7d" || rawRange === "90d" ? rawRange : "30d",
    startDatePt,
    endDatePt: todayPt,
    currentPtMonth,
    daysInWindow: days
  };
};
var cleanOptionalFilterText = (val) => {
  const s = String(val ?? "").trim();
  if (!s || s.toLowerCase() === "all") return null;
  return s;
};
var cleanOptionalUuid = (val) => {
  const s = String(val ?? "").trim();
  if (!s || s.toLowerCase() === "all") return null;
  return isValidUuid(s) ? s : null;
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
var recordFuimAudit = async (adminSupabase, params) => {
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

// supabase/functions/_shared/fuim/auth.ts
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
    return {
      ok: false,
      message: "Re-authentication token timestamp is invalid. Please re-enter your password."
    };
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
var normalizeFuimPermission = (raw) => {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  return FUIM_PERMISSION_ALIASES[trimmed] ?? FUIM_PERMISSION_ALIASES[trimmed.toUpperCase()] ?? null;
};
var resolveGrantedFuimPermissions = async (adminSupabase, userId, callerRole) => {
  const granted = /* @__PURE__ */ new Set();
  const [{ data: rolePermRows }, { data: overrideRows }] = await Promise.all([
    adminSupabase.from("role_permissions").select("permission_key").eq("role", callerRole),
    adminSupabase.from("user_entitlements").select("feature_key, is_enabled").eq("user_id", userId)
  ]);
  if (Array.isArray(rolePermRows)) {
    for (const row of rolePermRows) {
      const normalized = normalizeFuimPermission(String(row?.permission_key || ""));
      if (normalized) granted.add(normalized);
    }
  }
  if (callerRole === "super_admin") {
    for (const perm of SUPER_ADMIN_FUIM_PERMISSIONS) {
      granted.add(perm);
    }
  } else {
    granted.add("fuim.track_client");
  }
  if (Array.isArray(overrideRows)) {
    for (const row of overrideRows) {
      const normalized = normalizeFuimPermission(String(row?.feature_key || ""));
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
var validateActiveAccountSession = async (req, adminSupabase, anonKey, actionType) => {
  const token = extractBearerToken(req);
  if (!token || anonKey && token === anonKey || token.split(".").length !== 3) {
    await recordFuimAudit(adminSupabase, {
      actorUserId: null,
      action: "fuim_auth_denied",
      details: { actionType, reason: "Missing, malformed, or anonymous bearer token." }
    });
    return {
      ok: false,
      status: 401,
      code: "FUIM_UNAUTHORIZED",
      message: "Unauthorized: valid authenticated Supabase session JWT is required."
    };
  }
  const { data: userResult, error: userError } = await adminSupabase.auth.getUser(token);
  if (userError || !userResult?.user?.id) {
    await recordFuimAudit(adminSupabase, {
      actorUserId: null,
      action: "fuim_auth_denied",
      details: { actionType, reason: "Invalid or expired JWT session." }
    });
    return {
      ok: false,
      status: 401,
      code: "FUIM_UNAUTHORIZED",
      message: "Unauthorized: invalid or expired session token."
    };
  }
  const user = userResult.user;
  const userId = String(user.id);
  const email = String(user.email || "");
  const [{ data: profile }, { data: revosProfile }] = await Promise.all([
    adminSupabase.from("profiles").select("role").eq("id", userId).maybeSingle(),
    adminSupabase.from("revos_profiles").select("role, is_active, account_status, expiration_date, terminated_at, org_id, organization_type").eq("id", userId).maybeSingle()
  ]);
  const callerRole = String(revosProfile?.role || profile?.role || "free_user").trim().toLowerCase();
  const orgId = revosProfile?.org_id ? String(revosProfile.org_id) : null;
  const rawOrgType = String(revosProfile?.organization_type || "Personal").trim().toLowerCase();
  const orgType = rawOrgType === "enterprise" ? "Enterprise" : "Personal";
  const accountStatus = String(revosProfile?.account_status || "active").toLowerCase();
  const isActive = revosProfile ? revosProfile.is_active !== false : true;
  const expStr = revosProfile?.expiration_date ? String(revosProfile.expiration_date).slice(0, 10) : null;
  const ptToday = getPtTodayDateStr();
  const isExpired = accountStatus === "expired" || Boolean(expStr && ptToday > expStr);
  if (revosProfile && (revosProfile.terminated_at || accountStatus === "terminated" || accountStatus === "suspended" || !isActive || isExpired)) {
    await recordFuimAudit(adminSupabase, {
      actorUserId: userId,
      action: "fuim_auth_denied",
      details: {
        actionType,
        role: callerRole || null,
        reason: `Account inactive, suspended, terminated, or expired (status=${accountStatus}).`
      }
    });
    return {
      ok: false,
      status: 403,
      code: "FUIM_FORBIDDEN",
      message: "Forbidden: your account or license is inactive, suspended, or expired."
    };
  }
  return { ok: true, userId, email, callerRole, orgId, orgType };
};
var requireAuthenticatedFuimAdmin = async (req, adminSupabase, anonKey, requiredPermission, options = {}) => {
  const actionType = options.actionType || "FUIM_ADMIN_REQUEST";
  const normalizedRequired = normalizeFuimPermission(requiredPermission);
  if (!normalizedRequired) {
    return {
      ok: false,
      status: 500,
      code: "FUIM_INTERNAL_ERROR",
      message: "Invalid internal FUIM permission requirement."
    };
  }
  const baseAuth = await validateActiveAccountSession(req, adminSupabase, anonKey, actionType);
  if (!baseAuth.ok) return baseAuth;
  const { userId, email, callerRole, orgId } = baseAuth;
  if (callerRole !== "super_admin") {
    await recordFuimAudit(adminSupabase, {
      actorUserId: userId,
      action: "fuim_auth_denied",
      details: {
        actionType,
        role: callerRole || null,
        reason: "Feature Monitoring (PA-002) is strictly restricted to super_admin."
      }
    });
    return {
      ok: false,
      status: 403,
      code: "FUIM_FORBIDDEN",
      message: "Forbidden: RevOS Console (PA-002) super_admin authority is required for Feature Monitoring."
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
    await recordFuimAudit(adminSupabase, {
      actorUserId: userId,
      action: "fuim_auth_denied",
      details: {
        actionType,
        role: callerRole,
        reason: "Caller failed PA-002 backend authorization verification."
      }
    });
    return {
      ok: false,
      status: 403,
      code: "FUIM_FORBIDDEN",
      message: "Forbidden: caller is not authorized for PA-002 (RevOS Console)."
    };
  }
  const grantedPermissions = await resolveGrantedFuimPermissions(
    adminSupabase,
    userId,
    callerRole
  );
  if (!grantedPermissions.includes(normalizedRequired)) {
    await recordFuimAudit(adminSupabase, {
      actorUserId: userId,
      action: "fuim_auth_denied",
      details: {
        actionType,
        role: callerRole,
        missing_permission: normalizedRequired
      }
    });
    return {
      ok: false,
      status: 403,
      code: "FUIM_FORBIDDEN",
      message: `Forbidden: missing required FUIM permission (${normalizedRequired}).`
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
var requireAuthenticatedFuimTracker = async (req, adminSupabase, anonKey, options = {}) => {
  const actionType = options.actionType || "FUIM_TRACK_CLIENT_EVENT";
  const baseAuth = await validateActiveAccountSession(req, adminSupabase, anonKey, actionType);
  if (!baseAuth.ok) return baseAuth;
  const { userId, email, callerRole, orgId } = baseAuth;
  let orgType = baseAuth.orgType;
  let membershipId = null;
  let organizationalUnitId = null;
  if (orgId) {
    const [{ data: orgRow }, { data: membershipRow }] = await Promise.all([
      adminSupabase.from("organizations").select("org_type, status").eq("id", orgId).maybeSingle(),
      adminSupabase.from("organization_memberships").select("id, organizational_unit_id, status").eq("organization_id", orgId).eq("user_id", userId).maybeSingle()
    ]);
    if (orgRow) {
      if (String(orgRow.org_type || "").trim().toLowerCase() === "enterprise") {
        orgType = "Enterprise";
      }
      if (String(orgRow.status || "active").toLowerCase() === "suspended") {
        return {
          ok: false,
          status: 403,
          code: "FUIM_FORBIDDEN",
          message: "Forbidden: organization is suspended."
        };
      }
    }
    if (membershipRow) {
      if (String(membershipRow.status || "active").toLowerCase() === "suspended") {
        return {
          ok: false,
          status: 403,
          code: "FUIM_FORBIDDEN",
          message: "Forbidden: organization membership is suspended."
        };
      }
      membershipId = membershipRow.id ? String(membershipRow.id) : null;
      organizationalUnitId = membershipRow.organizational_unit_id ? String(membershipRow.organizational_unit_id) : null;
    }
  }
  const grantedPermissions = await resolveGrantedFuimPermissions(
    adminSupabase,
    userId,
    callerRole
  );
  if (!grantedPermissions.includes("fuim.track_client")) {
    return {
      ok: false,
      status: 403,
      code: "FUIM_FORBIDDEN",
      message: "Forbidden: client telemetry permission (fuim.track_client) is disabled for this account."
    };
  }
  return {
    ok: true,
    userId,
    email,
    callerRole,
    orgId,
    orgType,
    membershipId,
    organizationalUnitId
  };
};

// supabase/functions/_shared/fuim/handlersAnalytics.ts
var CANONICAL_ROLES = [
  { role: "free_user", label: "Free User", is_internal: false },
  { role: "paid_user", label: "Paid User", is_internal: false },
  { role: "super_paid_user", label: "Super Paid User", is_internal: false },
  { role: "enterprise_user", label: "Enterprise User", is_internal: false },
  { role: "strategic_partner", label: "Strategic Partner", is_internal: true },
  { role: "revos_admin", label: "RevOS Admin", is_internal: true },
  { role: "super_admin", label: "Super Admin", is_internal: true }
];
var parseIncludeInternal = (payload = {}) => {
  return payload?.include_internal === true || String(payload?.include_internal || "").toLowerCase() === "true";
};
var validateOptionalUuidParam = (payload, key, label) => {
  const raw = String(payload?.[key] ?? "").trim();
  if (!raw || raw.toLowerCase() === "all") {
    return { ok: true, value: null };
  }
  if (!isValidUuid(raw)) {
    return {
      ok: false,
      result: {
        ok: false,
        status: 400,
        code: "FUIM_INVALID_INPUT",
        message: `Invalid ${label} UUID "${raw}".`
      }
    };
  }
  return { ok: true, value: raw };
};
var handleGetFilterMetadata = async (adminSupabase, _auth, payload = {}) => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;
  const [{ data: featureRows, error: featErr }, { data: orgRows, error: orgErr }] = await Promise.all([
    adminSupabase.from("feature_catalog").select("id, feature_key, feature_name, category, display_order").order("display_order", { ascending: true }),
    adminSupabase.from("organizations").select("id, name, org_type, status").order("name", { ascending: true })
  ]);
  if (featErr) {
    return {
      ok: false,
      status: 500,
      code: "FUIM_INTERNAL_ERROR",
      message: featErr.message || "Failed to fetch FUIM feature catalog metadata."
    };
  }
  if (orgErr) {
    return {
      ok: false,
      status: 500,
      code: "FUIM_INTERNAL_ERROR",
      message: orgErr.message || "Failed to fetch FUIM organization metadata."
    };
  }
  let organizationalUnits = [];
  if (orgCheck.value) {
    const { data: unitRows } = await adminSupabase.from("organization_units").select("id, organization_id, parent_unit_id, name, unit_type, status").eq("organization_id", orgCheck.value).order("name", { ascending: true });
    organizationalUnits = Array.isArray(unitRows) ? unitRows : [];
  }
  const features = (Array.isArray(featureRows) ? featureRows : []).map((f) => ({
    id: String(f.id),
    feature_key: String(f.feature_key || f.id),
    feature_name: String(f.feature_name || f.id),
    category: String(f.category || "Uncategorized"),
    display_order: Number(f.display_order || 0),
    is_internal_feature: INTERNAL_FUIM_FEATURE_IDS.has(String(f.id))
  }));
  const categories = Array.from(new Set(features.map((f) => f.category))).sort();
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM filter metadata.",
    data: {
      timezone: "America/Los_Angeles",
      pt_today: getPtTodayDateStr(),
      features_count: features.length,
      features,
      categories,
      roles: CANONICAL_ROLES,
      internal_roles: Array.from(INTERNAL_FUIM_ROLES),
      organizations: Array.isArray(orgRows) ? orgRows : [],
      organizational_units: organizationalUnits
    }
  };
};
var isMissingOverviewFeatureParamError = (error) => {
  const code = String(error?.code || "");
  const msg = String(error?.message || "");
  return (
    code === "PGRST202" ||
    /could not find the function.*get_fuim_overview/i.test(msg) ||
    /p_feature_id/i.test(msg)
  );
};
var addIsoDays = (isoDate, deltaDays) => {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ms)) return isoDate;
  return new Date(ms + deltaDays * 864e5).toISOString().slice(0, 10);
};
var buildFilteredOverviewFallback = async (adminSupabase, opts) => {
  const startMs = Date.parse(`${opts.startDatePt}T00:00:00Z`);
  const endMs = Date.parse(`${opts.endDatePt}T00:00:00Z`);
  const spanDays = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(1, Math.round((endMs - startMs) / 864e5) + 1) : 30;
  const prevEndPt = addIsoDays(opts.startDatePt, -1);
  const prevStartPt = addIsoDays(opts.startDatePt, -spanDays);
  let catalogQuery = adminSupabase.from("feature_catalog").select("id, feature_key, feature_name, category, display_order").eq("id", opts.featureId);
  if (opts.category) catalogQuery = catalogQuery.eq("category", opts.category);
  const { data: catalogRows, error: catalogErr } = await catalogQuery;
  if (catalogErr) throw catalogErr;
  const eligibleFeatures = (Array.isArray(catalogRows) ? catalogRows : []).filter((f) => opts.includeInternal || !INTERNAL_FUIM_FEATURE_IDS.has(String(f.id)));
  const eligibleIds = new Set(eligibleFeatures.map((f) => String(f.id)));
  const featureMeta = eligibleFeatures[0] || null;
  let entitledUsersCount = 0;
  if (featureMeta && typeof adminSupabase.rpc === "function") {
    const { data: entitledRows, error: entitledErr } = await adminSupabase.rpc("get_fuim_entitled_users_map", {
      p_end_date: opts.endDatePt,
      p_org_id: opts.orgId,
      p_role: opts.role,
      p_include_internal: opts.includeInternal
    });
    if (!entitledErr && Array.isArray(entitledRows)) {
      const match = entitledRows.find((r) => String(r?.feature_id || "") === opts.featureId);
      entitledUsersCount = Number(match?.entitled_users_count || 0);
    }
  }
  const allEvents = [];
  if (eligibleIds.size > 0) {
    const pageSize = 1e3;
    let offset = 0;
    while (offset < 2e4) {
      let evQuery = adminSupabase.from("feature_usage_events").select("id, event_ts, pt_date, feature_id, event_type, execution_status, denial_reason, action_name, user_id, user_role, organization_id, organizational_unit_id, is_internal_actor, ai_credits_used").eq("feature_id", opts.featureId).gte("pt_date", prevStartPt).lte("pt_date", opts.endDatePt).order("event_ts", { ascending: false }).range(offset, offset + pageSize - 1);
      if (opts.orgId) evQuery = evQuery.eq("organization_id", opts.orgId);
      if (opts.unitId) evQuery = evQuery.eq("organizational_unit_id", opts.unitId);
      if (opts.role) evQuery = evQuery.eq("user_role", opts.role.toLowerCase());
      if (!opts.includeInternal) evQuery = evQuery.eq("is_internal_actor", false);
      const { data: pageRows, error: evErr } = await evQuery;
      if (evErr) throw evErr;
      const chunk = Array.isArray(pageRows) ? pageRows : [];
      allEvents.push(...chunk);
      if (chunk.length < pageSize) break;
      offset += pageSize;
    }
  }
  const currentEvents = allEvents.filter((e) => e.pt_date >= opts.startDatePt && e.pt_date <= opts.endDatePt);
  const prevEvents = allEvents.filter((e) => e.pt_date >= prevStartPt && e.pt_date <= prevEndPt);
  let executeEvents = 0;
  let deniedEvents = 0;
  let failedEvents = 0;
  let totalAiCredits = 0;
  const activeUserSet = /* @__PURE__ */ new Set();
  const nonDeniedUserSet = /* @__PURE__ */ new Set();
  const activeOrgSet = /* @__PURE__ */ new Set();
  const usedFeatureSet = /* @__PURE__ */ new Set();
  const dayMap = /* @__PURE__ */ new Map();
  for (const e of currentEvents) {
    const et = String(e.event_type || "");
    if (et === "EXECUTE") executeEvents += 1;
    if (et === "DENIED") deniedEvents += 1;
    if (String(e.execution_status || "") === "failed") failedEvents += 1;
    totalAiCredits += Number(e.ai_credits_used || 0);
    if (e.user_id) {
      activeUserSet.add(String(e.user_id));
      if (et !== "DENIED") nonDeniedUserSet.add(String(e.user_id));
    }
    if (e.organization_id) activeOrgSet.add(String(e.organization_id));
    if (e.feature_id) usedFeatureSet.add(String(e.feature_id));
    const ptDate = String(e.pt_date || "");
    if (ptDate) {
      let bucket = dayMap.get(ptDate);
      if (!bucket) {
        bucket = {
          total_events: 0,
          execute_events: 0,
          view_access_events: 0,
          export_events: 0,
          denied_events: 0,
          users: /* @__PURE__ */ new Set()
        };
        dayMap.set(ptDate, bucket);
      }
      bucket.total_events += 1;
      if (et === "EXECUTE") bucket.execute_events += 1;
      if (et === "ACCESS" || et === "VIEW") bucket.view_access_events += 1;
      if (et === "EXPORT") bucket.export_events += 1;
      if (et === "DENIED") bucket.denied_events += 1;
      if (e.user_id) bucket.users.add(String(e.user_id));
    }
  }
  const prevUserSet = /* @__PURE__ */ new Set();
  for (const e of prevEvents) {
    if (e.user_id) prevUserSet.add(String(e.user_id));
  }
  const dailyTrend = [];
  const totalTrendDays = Math.min(spanDays, 366);
  for (let i = 0; i < totalTrendDays; i += 1) {
    const ptDate = addIsoDays(opts.startDatePt, i);
    const bucket = dayMap.get(ptDate);
    dailyTrend.push({
      pt_date: ptDate,
      total_events: bucket?.total_events || 0,
      execute_events: bucket?.execute_events || 0,
      view_access_events: bucket?.view_access_events || 0,
      export_events: bucket?.export_events || 0,
      denied_events: bucket?.denied_events || 0,
      unique_users: bucket?.users.size || 0
    });
  }
  const totalEvents = currentEvents.length;
  const adoptionRatePct = entitledUsersCount > 0 ? Number(Math.min(100, nonDeniedUserSet.size / entitledUsersCount * 100).toFixed(2)) : 0;
  const featureSummaryRows = featureMeta ? [
    {
      feature_id: String(featureMeta.id),
      feature_key: String(featureMeta.feature_key || featureMeta.id),
      feature_name: String(featureMeta.feature_name || featureMeta.id),
      category: String(featureMeta.category || "Uncategorized"),
      display_order: Number(featureMeta.display_order || 0),
      total_events: totalEvents,
      execute_events: executeEvents,
      denied_events: deniedEvents,
      active_users: nonDeniedUserSet.size,
      entitled_users: entitledUsersCount,
      adoption_rate_pct: adoptionRatePct
    }
  ] : [];
  const categoryBreakdown = featureMeta ? [
    {
      category: String(featureMeta.category || "Uncategorized"),
      catalog_features: 1,
      total_events: totalEvents,
      unique_users: activeUserSet.size
    }
  ] : [];
  const anomalyRaw = currentEvents.filter((e) => String(e.event_type || "") === "DENIED" || String(e.execution_status || "") === "failed").slice(0, 15);
  const anomalyUserIds = Array.from(new Set(anomalyRaw.map((e) => e.user_id).filter(Boolean)));
  const anomalyOrgIds = Array.from(new Set(anomalyRaw.map((e) => e.organization_id).filter(Boolean)));
  const userEmailMap = /* @__PURE__ */ new Map();
  const orgNameMap = /* @__PURE__ */ new Map();
  if (anomalyUserIds.length > 0) {
    const { data: profRows } = await adminSupabase.from("profiles").select("id, email").in("id", anomalyUserIds);
    for (const p of Array.isArray(profRows) ? profRows : []) {
      if (p?.id && p?.email) userEmailMap.set(String(p.id), String(p.email));
    }
  }
  if (anomalyOrgIds.length > 0) {
    const { data: orgRows } = await adminSupabase.from("organizations").select("id, name").in("id", anomalyOrgIds);
    for (const o of Array.isArray(orgRows) ? orgRows : []) {
      if (o?.id && o?.name) orgNameMap.set(String(o.id), String(o.name));
    }
  }
  const recentAnomalies = anomalyRaw.map((e) => ({
    id: String(e.id),
    event_ts: e.event_ts,
    pt_date: e.pt_date,
    feature_id: String(e.feature_id),
    feature_name: String(featureMeta?.feature_name || e.feature_id),
    event_type: e.event_type,
    execution_status: e.execution_status,
    denial_reason: e.denial_reason ?? null,
    action_name: e.action_name,
    user_id: e.user_id ?? null,
    user_email: e.user_id && userEmailMap.get(String(e.user_id)) || (e.user_id ? String(e.user_id) : "Unknown"),
    user_role: e.user_role,
    organization_id: e.organization_id ?? null,
    organization_name: e.organization_id && orgNameMap.get(String(e.organization_id)) || "Personal"
  }));
  return {
    window: {
      start_date_pt: opts.startDatePt,
      end_date_pt: opts.endDatePt,
      prev_start_date_pt: prevStartPt,
      prev_end_date_pt: prevEndPt,
      timezone: "America/Los_Angeles",
      include_internal: opts.includeInternal
    },
    kpis: {
      total_events: totalEvents,
      prev_total_events: prevEvents.length,
      execute_events: executeEvents,
      denied_events: deniedEvents,
      failed_events: failedEvents,
      denial_rate_pct: totalEvents > 0 ? Number((deniedEvents / totalEvents * 100).toFixed(2)) : 0,
      active_users: activeUserSet.size,
      prev_active_users: prevUserSet.size,
      active_organizations: activeOrgSet.size,
      features_used: usedFeatureSet.size,
      catalog_features_count: eligibleFeatures.length,
      avg_adoption_rate_pct: entitledUsersCount > 0 ? adoptionRatePct : 0,
      total_ai_credits: Number(totalAiCredits.toFixed(4))
    },
    daily_trend: dailyTrend,
    top_features: featureSummaryRows,
    least_used_features: featureSummaryRows,
    category_breakdown: categoryBreakdown,
    recent_anomalies: recentAnomalies
  };
};
var handleGetOverview = async (adminSupabase, _auth, payload = {}) => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;
  const unitCheck = validateOptionalUuidParam(payload, "organizational_unit_id", "organizational_unit_id");
  if (!unitCheck.ok) return unitCheck.result;
  if (typeof adminSupabase.rpc !== "function") {
    return { ok: false, status: 500, code: "FUIM_INTERNAL_ERROR", message: "RPC client unavailable." };
  }
  const win = resolveFuimDateWindow(payload);
  const includeInternal = parseIncludeInternal(payload);
  const role = cleanOptionalFilterText(payload?.role ?? payload?.user_role);
  const category = cleanOptionalFilterText(payload?.category);
  const featureId = cleanOptionalFilterText(payload?.feature_id);
  const rpcArgs = {
    p_start_date: win.startDatePt,
    p_end_date: win.endDatePt,
    p_org_id: orgCheck.value,
    p_unit_id: unitCheck.value,
    p_role: role,
    p_category: category,
    p_include_internal: includeInternal
  };
  if (featureId) {
    rpcArgs.p_feature_id = featureId;
  }
  const { data, error } = await adminSupabase.rpc("get_fuim_overview", rpcArgs);
  if (error) {
    if (featureId && isMissingOverviewFeatureParamError(error)) {
      try {
        const fallbackData = await buildFilteredOverviewFallback(adminSupabase, {
          startDatePt: win.startDatePt,
          endDatePt: win.endDatePt,
          orgId: orgCheck.value,
          unitId: unitCheck.value,
          role,
          category,
          featureId,
          includeInternal
        });
        return {
          ok: true,
          status: 200,
          message: "Loaded FUIM executive overview.",
          data: {
            ...fallbackData,
            date_range: win.dateRange
          }
        };
      } catch (fallbackErr) {
        return {
          ok: false,
          status: 400,
          code: "FUIM_RPC_ERROR",
          message: fallbackErr?.message || error.message || "Failed to filter FUIM overview by feature."
        };
      }
    }
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: error.message || "Failed to execute get_fuim_overview RPC."
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM executive overview.",
    data: {
      ...data && typeof data === "object" ? data : {},
      date_range: win.dateRange
    }
  };
};
var handleGetFeatureAnalytics = async (adminSupabase, _auth, payload = {}) => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;
  const unitCheck = validateOptionalUuidParam(payload, "organizational_unit_id", "organizational_unit_id");
  if (!unitCheck.ok) return unitCheck.result;
  if (typeof adminSupabase.rpc !== "function") {
    return { ok: false, status: 500, code: "FUIM_INTERNAL_ERROR", message: "RPC client unavailable." };
  }
  const win = resolveFuimDateWindow(payload);
  const includeInternal = parseIncludeInternal(payload);
  const role = cleanOptionalFilterText(payload?.role ?? payload?.user_role);
  const category = cleanOptionalFilterText(payload?.category);
  const { data, error } = await adminSupabase.rpc("get_fuim_feature_analytics", {
    p_start_date: win.startDatePt,
    p_end_date: win.endDatePt,
    p_org_id: orgCheck.value,
    p_unit_id: unitCheck.value,
    p_role: role,
    p_category: category,
    p_include_internal: includeInternal
  });
  if (error) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: error.message || "Failed to execute get_fuim_feature_analytics RPC."
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM catalog feature analytics.",
    data: {
      ...data && typeof data === "object" ? data : {},
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};
var handleGetHeatmapMatrix = async (adminSupabase, _auth, payload = {}) => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;
  const unitCheck = validateOptionalUuidParam(payload, "organizational_unit_id", "organizational_unit_id");
  if (!unitCheck.ok) return unitCheck.result;
  if (typeof adminSupabase.rpc !== "function") {
    return { ok: false, status: 500, code: "FUIM_INTERNAL_ERROR", message: "RPC client unavailable." };
  }
  const win = resolveFuimDateWindow(payload);
  const includeInternal = parseIncludeInternal(payload);
  const role = cleanOptionalFilterText(payload?.role ?? payload?.user_role);
  const category = cleanOptionalFilterText(payload?.category);
  const { data, error } = await adminSupabase.rpc("get_fuim_heatmap_matrix", {
    p_start_date: win.startDatePt,
    p_end_date: win.endDatePt,
    p_org_id: orgCheck.value,
    p_unit_id: unitCheck.value,
    p_role: role,
    p_category: category,
    p_include_internal: includeInternal
  });
  if (error) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: error.message || "Failed to execute get_fuim_heatmap_matrix RPC."
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM time-series and PT hour/day heatmap matrix.",
    data: {
      ...data && typeof data === "object" ? data : {},
      date_range: win.dateRange,
      timezone: "America/Los_Angeles",
      include_internal: includeInternal
    }
  };
};
var handleGetAccountTierAnalytics = async (adminSupabase, _auth, payload = {}) => {
  if (typeof adminSupabase.rpc !== "function") {
    return { ok: false, status: 500, code: "FUIM_INTERNAL_ERROR", message: "RPC client unavailable." };
  }
  const win = resolveFuimDateWindow(payload);
  const includeInternal = parseIncludeInternal(payload);
  const { data, error } = await adminSupabase.rpc("get_fuim_account_tier_comparison", {
    p_start_date: win.startDatePt,
    p_end_date: win.endDatePt,
    p_include_internal: includeInternal
  });
  if (error) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: error.message || "Failed to execute get_fuim_account_tier_comparison RPC."
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM 7-tier account & role feature comparison.",
    data: {
      ...data && typeof data === "object" ? data : {},
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};
var handleGetOrganizationAnalytics = async (adminSupabase, _auth, payload = {}) => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;
  if (typeof adminSupabase.rpc !== "function") {
    return { ok: false, status: 500, code: "FUIM_INTERNAL_ERROR", message: "RPC client unavailable." };
  }
  const win = resolveFuimDateWindow(payload);
  const includeInternal = parseIncludeInternal(payload);
  const orgType = cleanOptionalFilterText(payload?.org_type);
  const { data, error } = await adminSupabase.rpc("get_fuim_org_usage_tree", {
    p_start_date: win.startDatePt,
    p_end_date: win.endDatePt,
    p_org_id: orgCheck.value,
    p_org_type: orgType,
    p_include_internal: includeInternal
  });
  if (error) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: error.message || "Failed to execute get_fuim_org_usage_tree RPC."
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM organization and UOAMS organizational-unit analytics.",
    data: {
      ...data && typeof data === "object" ? data : {},
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};
var handleGetUserAnalytics = async (adminSupabase, _auth, payload = {}) => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;
  if (typeof adminSupabase.rpc !== "function") {
    return { ok: false, status: 500, code: "FUIM_INTERNAL_ERROR", message: "RPC client unavailable." };
  }
  const win = resolveFuimDateWindow(payload);
  const includeInternal = parseIncludeInternal(payload);
  const role = cleanOptionalFilterText(payload?.role ?? payload?.user_role);
  const search = cleanOptionalFilterText(payload?.search);
  const limitRaw = Number(payload?.limit ?? 50);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.round(limitRaw))) : 50;
  const { data, error } = await adminSupabase.rpc("get_fuim_user_leaderboard", {
    p_start_date: win.startDatePt,
    p_end_date: win.endDatePt,
    p_org_id: orgCheck.value,
    p_role: role,
    p_search: search,
    p_include_internal: includeInternal,
    p_limit: limit
  });
  if (error) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: error.message || "Failed to execute get_fuim_user_leaderboard RPC."
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM user activity leaderboard.",
    data: {
      ...data && typeof data === "object" ? data : {},
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};
var handleGetUserDetail = async (adminSupabase, _auth, payload = {}) => {
  const targetUserId = cleanOptionalUuid(payload?.user_id);
  if (!targetUserId) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_INVALID_INPUT",
      message: "Valid user_id UUID is required to inspect user feature usage details."
    };
  }
  if (typeof adminSupabase.rpc !== "function") {
    return { ok: false, status: 500, code: "FUIM_INTERNAL_ERROR", message: "RPC client unavailable." };
  }
  const win = resolveFuimDateWindow(payload);
  const { data, error } = await adminSupabase.rpc("get_fuim_user_detail", {
    p_user_id: targetUserId,
    p_start_date: win.startDatePt,
    p_end_date: win.endDatePt
  });
  if (error) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: error.message || "Failed to execute get_fuim_user_detail RPC."
    };
  }
  if (!data || data.found === false) {
    return {
      ok: false,
      status: 404,
      code: "FUIM_NOT_FOUND",
      message: `No RevOS user profile found for user_id "${targetUserId}".`
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM user 31-feature profile detail.",
    data: {
      ...data,
      date_range: win.dateRange
    }
  };
};
var handleListAuditEvents = async (adminSupabase, _auth, payload = {}) => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;
  const userCheck = validateOptionalUuidParam(payload, "user_id", "user_id");
  if (!userCheck.ok) return userCheck.result;
  const eventType = cleanOptionalFilterText(payload?.event_type);
  if (eventType && !ALL_FUIM_EVENT_TYPES.includes(eventType.toUpperCase())) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_INVALID_INPUT",
      message: `Invalid event_type filter "${eventType}".`
    };
  }
  const execStatus = cleanOptionalFilterText(payload?.execution_status);
  if (execStatus && !["success", "denied", "failed"].includes(execStatus.toLowerCase())) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_INVALID_INPUT",
      message: `Invalid execution_status filter "${execStatus}".`
    };
  }
  if (typeof adminSupabase.rpc !== "function") {
    return { ok: false, status: 500, code: "FUIM_INTERNAL_ERROR", message: "RPC client unavailable." };
  }
  const win = resolveFuimDateWindow(payload);
  const includeInternal = parseIncludeInternal(payload);
  const pageRaw = Number(payload?.page ?? 1);
  const sizeRaw = Number(payload?.page_size ?? 25);
  const page = Number.isFinite(pageRaw) ? Math.max(1, Math.round(pageRaw)) : 1;
  const pageSize = Number.isFinite(sizeRaw) ? Math.max(1, Math.min(500, Math.round(sizeRaw))) : 25;
  const { data, error } = await adminSupabase.rpc("get_fuim_event_ledger", {
    p_start_date: win.startDatePt,
    p_end_date: win.endDatePt,
    p_org_id: orgCheck.value,
    p_user_id: userCheck.value,
    p_feature_id: cleanOptionalFilterText(payload?.feature_id),
    p_event_type: eventType ? eventType.toUpperCase() : null,
    p_user_role: cleanOptionalFilterText(payload?.role ?? payload?.user_role),
    p_execution_status: execStatus ? execStatus.toLowerCase() : null,
    p_search: cleanOptionalFilterText(payload?.search),
    p_include_internal: includeInternal,
    p_page: page,
    p_page_size: pageSize
  });
  if (error) {
    return {
      ok: false,
      status: 400,
      code: "FUIM_RPC_ERROR",
      message: error.message || "Failed to execute get_fuim_event_ledger RPC."
    };
  }
  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM feature usage audit event ledger.",
    data: {
      ...data && typeof data === "object" ? data : {},
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};

// supabase/functions/_shared/fuim/handlersOps.ts
var handleExportFuimReport = async (adminSupabase, auth, payload = {}) => {
  const dataset = String(payload?.dataset || "feature_analytics").trim().toLowerCase();
  const format = String(payload?.format || "csv").trim().toLowerCase() === "json" ? "json" : "csv";
  const stamp = getPtTodayDateStr();
  let headers = [];
  let rows = [];
  if (dataset === "overview_features") {
    const res = await handleGetOverview(adminSupabase, auth, payload);
    if (!res.ok) return res;
    const d = res.data;
    const combined = [...d?.top_features || [], ...d?.least_used_features || []];
    const seen = /* @__PURE__ */ new Set();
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
    const d = res.data;
    headers = ["feature_id", "pt_date", "events_count", "unique_users"];
    rows = Array.isArray(d?.cells) ? d.cells : [];
  } else if (dataset === "account_tiers") {
    const res = await handleGetAccountTierAnalytics(adminSupabase, auth, payload);
    if (!res.ok) return res;
    const d = res.data;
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
    const d = res.data;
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
    const d = res.data;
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
    const d = res.data;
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
    const d = res.data;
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
var handleReconcileRollups = async (adminSupabase, auth, payload = {}) => {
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
  const snapshotDate = isValidIsoDateOnly(String(payload?.snapshot_date || "").trim()) ? String(payload.snapshot_date).trim() : getPtTodayDateStr();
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
  let snapshotRes = null;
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
var ALLOWED_FUIM_PURGE_DATASETS = [
  "feature_usage_events",
  "fuim_daily_feature_rollups",
  "fuim_entitlement_daily_snapshots",
  "fuim_entitlement_change_history"
];
var ALLOWED_FUIM_PURGE_DATASET_SET = new Set(ALLOWED_FUIM_PURGE_DATASETS);
var parseFuimPurgeParams = (payload = {}) => {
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
  const unique = [];
  for (const item of rawDatasets) {
    const key = String(item || "").trim();
    if (!ALLOWED_FUIM_PURGE_DATASET_SET.has(key)) {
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
var handlePreviewPurgeFuimData = async (adminSupabase, _auth, payload = {}) => {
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
var handlePurgeFuimData = async (adminSupabase, auth, payload = {}, reauthResult) => {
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
      message: "This date range includes the current Pacific Time month. Please check the acknowledgment box confirming today's live entitlement denominator snapshot and protected tables remain unchanged."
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

// supabase/functions/_shared/fuim/handlersTracking.ts
var CLIENT_EVENT_ALLOWED_SET = new Set(CLIENT_ALLOWED_EVENT_TYPES);
var FUIM_CLIENT_MAX_BATCH_SIZE = 20;
var FUIM_CLIENT_MAX_EVENTS_PER_MINUTE = 60;
var FUIM_CLIENT_DEDUP_WINDOW_SECONDS = 30;
var sanitizeShortText = (val, maxLen) => {
  const s = String(val ?? "").trim();
  if (!s) return null;
  return s.slice(0, maxLen);
};
var detectIdentitySpoof = (auth, candidate) => {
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
var parseClientEventItem = (item) => {
  const featureIdentifier = sanitizeShortText(item?.feature_id ?? item?.feature_key ?? item?.feature, 120) || "";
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
  const actionName = sanitizeShortText(item?.action_name ?? item?.action, 120) || `client_${rawType.toLowerCase()}`;
  const resourceId = sanitizeShortText(item?.resource_id, 120);
  const traceId = sanitizeShortText(item?.trace_id, 120);
  const denialReason = rawType === "DENIED" ? sanitizeShortText(item?.denial_reason ?? item?.reason, 300) : null;
  let durationMs = null;
  if (item?.duration_ms !== void 0 && item?.duration_ms !== null && item?.duration_ms !== "") {
    const parsed = Number(item.duration_ms);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 36e5) {
      return { ok: false, message: "duration_ms must be between 0 and 3,600,000 ms." };
    }
    durationMs = Math.round(parsed);
  }
  const rawMeta = item?.metadata && typeof item.metadata === "object" && !Array.isArray(item.metadata) ? item.metadata : {};
  const serializedMeta = JSON.stringify(rawMeta);
  const metadata = serializedMeta.length <= 2048 ? rawMeta : { truncated: true, route: sanitizeShortText(rawMeta.route, 160) };
  return {
    ok: true,
    value: {
      featureIdentifier,
      eventType: rawType,
      actionName,
      resourceId,
      traceId,
      denialReason,
      durationMs,
      metadata
    }
  };
};
var handleTrackClientEvent = async (adminSupabase, auth, payload = {}, nowMs = Date.now()) => {
  const topLevelSpoof = detectIdentitySpoof(auth, payload);
  if (topLevelSpoof) {
    await recordFuimAudit(adminSupabase, {
      actorUserId: auth.userId,
      action: "fuim_tracking_spoof_denied",
      details: { reason: topLevelSpoof }
    });
    return { ok: false, status: 403, code: "FUIM_FORBIDDEN", message: topLevelSpoof };
  }
  const rawItems = Array.isArray(payload?.events) ? payload.events : [payload];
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
  const normalizedItems = [];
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
  const { data: catalogRows, error: catalogErr } = await adminSupabase.from("feature_catalog").select("id, feature_key, feature_name, category");
  if (catalogErr || !Array.isArray(catalogRows)) {
    return {
      ok: false,
      status: 500,
      code: "FUIM_INTERNAL_ERROR",
      message: catalogErr?.message || "Failed to load feature catalog for telemetry validation."
    };
  }
  const catalogLookup = /* @__PURE__ */ new Map();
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
  const resolvedEvents = [];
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
  const oneMinuteAgoIso = new Date(nowMs - 6e4).toISOString();
  const dedupCutoffMs = nowMs - FUIM_CLIENT_DEDUP_WINDOW_SECONDS * 1e3;
  const { data: recentRows } = await adminSupabase.from("feature_usage_events").select("feature_id, event_type, action_name, resource_id, event_ts").eq("user_id", auth.userId).gte("event_ts", oneMinuteAgoIso).order("event_ts", { ascending: false }).limit(100);
  const recentEvents = Array.isArray(recentRows) ? recentRows : [];
  const recentKeys = /* @__PURE__ */ new Set();
  for (const row of recentEvents) {
    const rowTs = Date.parse(String(row?.event_ts || ""));
    if (Number.isFinite(rowTs) && rowTs >= dedupCutoffMs) {
      const k = `${String(row?.feature_id || "")}|${String(row?.event_type || "").toUpperCase()}|${String(row?.action_name || "")}|${String(row?.resource_id || "")}`;
      recentKeys.add(k);
    }
  }
  let recentMinuteCount = recentEvents.length;
  const recorded = [];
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
    let eventId = null;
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
      const isInternal = INTERNAL_FUIM_ROLES.has(auth.callerRole) || INTERNAL_FUIM_FEATURE_IDS.has(ev.featureId);
      const { data: insertedRow, error: insertErr } = await adminSupabase.from("feature_usage_events").insert({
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
      }).maybeSingle();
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

// supabase/functions/_shared/fuim/index.ts
var ADMIN_ACTION_PERMISSION_MAP = {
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
var handleFeatureUsageMonitoringRequest = async (req, adminSupabase, anonKey) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: FUIM_CORS_HEADERS });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "").trim();
    const payload = body?.payload && typeof body.payload === "object" ? body.payload : body;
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
    if (payload?.scope_mode && String(payload.scope_mode).trim().toLowerCase() !== "platform") {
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
  } catch (err) {
    return jsonErr(
      "FUIM_INTERNAL_ERROR",
      err?.message || "Unexpected internal failure in feature-usage-monitoring.",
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
    return jsonErr("FUIM_INTERNAL_ERROR", "Server configuration incomplete for Feature Usage Monitoring service.", 500);
  }
  const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return await handleFeatureUsageMonitoringRequest(req, adminSupabase, anonKey);
});
