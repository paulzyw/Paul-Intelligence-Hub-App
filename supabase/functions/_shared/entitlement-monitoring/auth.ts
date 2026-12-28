import {
  MONITORING_PERMISSION_ALIASES,
  SUPER_ADMIN_MONITORING_PERMISSIONS,
  type MonitoringAuthContext,
  type MonitoringAuthFailure,
  type MonitoringPermissionKey,
  type SupabaseAdminLike
} from "./types.ts";
import { getPtTodayDateStr, recordMonitoringAudit } from "./utils.ts";

export const extractBearerToken = (req: Request): string => {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
};

const decodeBase64Url = (segment: string): string => {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  if (typeof globalThis.atob === "function") {
    return globalThis.atob(padded);
  }
  const buf = (globalThis as any).Buffer;
  if (buf && typeof buf.from === "function") {
    return buf.from(padded, "base64").toString("utf8");
  }
  throw new Error("Base64 decoder unavailable.");
};

export const decodeJwtPayloadSafe = (token: string): Record<string, any> | null => {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    const rawJson = decodeBase64Url(parts[1]);
    const parsed = JSON.parse(rawJson);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, any>) : null;
  } catch {
    return null;
  }
};

/**
 * Verifies that the already-signature-validated Bearer JWT was freshly minted
 * via password authentication (iat and amr[].method === 'password' within maxAgeSeconds).
 */
export const verifyFreshPasswordReauth = (
  req: Request,
  maxAgeSeconds = 180,
  nowMs: number = Date.now()
): { ok: true; issuedAt: number } | { ok: false; message: string } => {
  const token = extractBearerToken(req);
  const claims = decodeJwtPayloadSafe(token);
  if (!claims) {
    return { ok: false, message: "Password re-authentication token could not be verified." };
  }

  const nowSec = Math.floor(nowMs / 1000);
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

  const hasFreshPasswordEntry = amr.some((entry: any) => {
    const method = String(entry?.method || "").trim().toLowerCase();
    if (method !== "password") return false;
    if (entry?.timestamp === undefined || entry?.timestamp === null) return true;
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

export const normalizeMonitoringPermission = (raw: string): MonitoringPermissionKey | null => {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  return (
    MONITORING_PERMISSION_ALIASES[trimmed] ??
    MONITORING_PERMISSION_ALIASES[trimmed.toUpperCase()] ??
    null
  );
};

const resolveGrantedMonitoringPermissions = async (
  adminSupabase: SupabaseAdminLike,
  userId: string,
  callerRole: string
): Promise<MonitoringPermissionKey[]> => {
  const granted = new Set<MonitoringPermissionKey>();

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

  // Baseline super_admin monitoring permissions unless explicitly disabled in user_entitlements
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

export const requireAuthenticatedMonitoringAdmin = async (
  req: Request,
  adminSupabase: SupabaseAdminLike,
  anonKey: string,
  requiredPermission: MonitoringPermissionKey | string,
  options: { actionType?: string } = {}
): Promise<MonitoringAuthContext | MonitoringAuthFailure> => {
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
  if (!token || (anonKey && token === anonKey) || token.split(".").length !== 3) {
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
    adminSupabase
      .from("revos_profiles")
      .select("role, is_active, account_status, expiration_date, terminated_at, org_id")
      .eq("id", userId)
      .maybeSingle()
  ]);

  const callerRole = String(revosProfile?.role || profile?.role || "").trim().toLowerCase();
  const orgId = revosProfile?.org_id ? String(revosProfile.org_id) : null;
  const accountStatus = String(revosProfile?.account_status || "active").toLowerCase();
  const isActive = revosProfile ? revosProfile.is_active !== false : true;
  const expStr = revosProfile?.expiration_date
    ? String(revosProfile.expiration_date).slice(0, 10)
    : null;
  const ptToday = getPtTodayDateStr();
  const isExpired = accountStatus === "expired" || Boolean(expStr && ptToday > expStr);

  if (
    revosProfile &&
    (revosProfile.terminated_at ||
      accountStatus === "terminated" ||
      accountStatus === "suspended" ||
      !isActive ||
      isExpired)
  ) {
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

  // Strictly RevOS Console (PA-002, super_admin-only)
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

  // Execute 5-step verify_revos_authorization chain for PA-002
  let consoleAuthorized: boolean | null = null;
  if (typeof adminSupabase.rpc === "function") {
    try {
      const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc(
        "verify_revos_authorization",
        {
          p_user_id: userId,
          p_feature_key: "PA-002",
          ...(orgId ? { p_organization_id: orgId } : {})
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
      const { data: orgRow } = await adminSupabase
        .from("organizations")
        .select("status")
        .eq("id", orgId)
        .maybeSingle();
      if (orgRow && String(orgRow.status || "").toLowerCase() !== "active") {
        orgActive = false;
      }
    }

    if (!orgActive) {
      consoleAuthorized = false;
    } else {
      const [{ data: paOverride }, { data: paMatrix }] = await Promise.all([
        adminSupabase
          .from("user_entitlements")
          .select("is_enabled")
          .eq("user_id", userId)
          .in("feature_key", ["PA-002", "platform.revos_console"])
          .maybeSingle(),
        adminSupabase
          .from("role_feature_matrix")
          .select("is_enabled")
          .eq("role", callerRole)
          .eq("feature_id", "PA-002")
          .maybeSingle()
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
