import {
  FUIM_PERMISSION_ALIASES,
  SUPER_ADMIN_FUIM_PERMISSIONS,
  type FuimAdminAuthContext,
  type FuimAuthFailure,
  type FuimPermissionKey,
  type FuimTrackerAuthContext,
  type SupabaseAdminLike
} from "./types.ts";
import { getPtTodayDateStr, recordFuimAudit } from "./utils.ts";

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
 * Verifies that the signature-validated Bearer JWT was freshly minted via
 * password authentication (iat and amr[].method === 'password' within maxAgeSeconds).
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

export const normalizeFuimPermission = (raw: string): FuimPermissionKey | null => {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  return (
    FUIM_PERMISSION_ALIASES[trimmed] ??
    FUIM_PERMISSION_ALIASES[trimmed.toUpperCase()] ??
    null
  );
};

const resolveGrantedFuimPermissions = async (
  adminSupabase: SupabaseAdminLike,
  userId: string,
  callerRole: string
): Promise<FuimPermissionKey[]> => {
  const granted = new Set<FuimPermissionKey>();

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

  // Baseline super_admin FUIM permissions unless explicitly disabled in user_entitlements
  if (callerRole === "super_admin") {
    for (const perm of SUPER_ADMIN_FUIM_PERMISSIONS) {
      granted.add(perm);
    }
  } else {
    // Active non-super-admin users retain fuim.track_client by default unless explicitly revoked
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

const validateActiveAccountSession = async (
  req: Request,
  adminSupabase: SupabaseAdminLike,
  anonKey: string,
  actionType: string
): Promise<
  | {
      ok: true;
      userId: string;
      email: string;
      callerRole: string;
      orgId: string | null;
      orgType: "Enterprise" | "Personal";
    }
  | FuimAuthFailure
> => {
  const token = extractBearerToken(req);
  if (!token || (anonKey && token === anonKey) || token.split(".").length !== 3) {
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
    adminSupabase
      .from("revos_profiles")
      .select("role, is_active, account_status, expiration_date, terminated_at, org_id, organization_type")
      .eq("id", userId)
      .maybeSingle()
  ]);

  const callerRole = String(revosProfile?.role || profile?.role || "free_user").trim().toLowerCase();
  const orgId = revosProfile?.org_id ? String(revosProfile.org_id) : null;
  const rawOrgType = String(revosProfile?.organization_type || "Personal").trim().toLowerCase();
  const orgType: "Enterprise" | "Personal" = rawOrgType === "enterprise" ? "Enterprise" : "Personal";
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

/**
 * Strict Admin Auth Guard for FUIM Analytics, Export, Reconcile & Purge (PA-002 super_admin-only)
 */
export const requireAuthenticatedFuimAdmin = async (
  req: Request,
  adminSupabase: SupabaseAdminLike,
  anonKey: string,
  requiredPermission: FuimPermissionKey | string,
  options: { actionType?: string } = {}
): Promise<FuimAdminAuthContext | FuimAuthFailure> => {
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

  // Strictly RevOS Console (PA-002, super_admin-only)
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

/**
 * Authenticated Tracker Auth Guard for `track-client-event` (all 7 active roles)
 */
export const requireAuthenticatedFuimTracker = async (
  req: Request,
  adminSupabase: SupabaseAdminLike,
  anonKey: string,
  options: { actionType?: string } = {}
): Promise<FuimTrackerAuthContext | FuimAuthFailure> => {
  const actionType = options.actionType || "FUIM_TRACK_CLIENT_EVENT";
  const baseAuth = await validateActiveAccountSession(req, adminSupabase, anonKey, actionType);
  if (!baseAuth.ok) return baseAuth;

  const { userId, email, callerRole, orgId } = baseAuth;
  let orgType = baseAuth.orgType;
  let membershipId: string | null = null;
  let organizationalUnitId: string | null = null;

  if (orgId) {
    const [{ data: orgRow }, { data: membershipRow }] = await Promise.all([
      adminSupabase.from("organizations").select("org_type, status").eq("id", orgId).maybeSingle(),
      adminSupabase
        .from("organization_memberships")
        .select("id, organizational_unit_id, status")
        .eq("organization_id", orgId)
        .eq("user_id", userId)
        .maybeSingle()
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
      organizationalUnitId = membershipRow.organizational_unit_id
        ? String(membershipRow.organizational_unit_id)
        : null;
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
