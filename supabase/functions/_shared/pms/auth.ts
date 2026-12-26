import { recordPmsAuditEvent } from "./audit.ts";
import {
  PMS_PERMISSION_ALIASES,
  SUPER_ADMIN_PMS_PERMISSIONS,
  type PmsAuthContext,
  type PmsAuthFailure,
  type PmsGovernanceSettings,
  type PmsPermissionKey,
  type SupabaseAdminLike
} from "./types.ts";

export const DEFAULT_GOVERNANCE_SETTINGS: PmsGovernanceSettings = {
  setting_key: "global_pms_policy",
  require_maker_checker: false,
  default_currency_code: "USD",
  allow_live_efme_matrix_sync: true,
  hide_internal_rate_limits: true,
  public_cache_ttl_seconds: 60
};

export const extractBearerToken = (req: Request): string => {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
};

export const getPtTodayDateStr = (now: Date = new Date()): string => {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
};

export const normalizePmsPermission = (raw: string): PmsPermissionKey | null => {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  return PMS_PERMISSION_ALIASES[trimmed] ?? PMS_PERMISSION_ALIASES[trimmed.toUpperCase()] ?? null;
};

export const loadGovernanceSettings = async (
  adminSupabase: SupabaseAdminLike
): Promise<PmsGovernanceSettings> => {
  try {
    const { data, error } = await adminSupabase
      .from("pms_governance_settings")
      .select("*")
      .eq("setting_key", "global_pms_policy")
      .maybeSingle();

    if (error || !data) {
      return { ...DEFAULT_GOVERNANCE_SETTINGS };
    }

    return {
      setting_key: String(data.setting_key || "global_pms_policy"),
      require_maker_checker: Boolean(data.require_maker_checker),
      default_currency_code: String(data.default_currency_code || "USD").toUpperCase(),
      allow_live_efme_matrix_sync: data.allow_live_efme_matrix_sync !== false,
      hide_internal_rate_limits: data.hide_internal_rate_limits !== false,
      public_cache_ttl_seconds: Number(data.public_cache_ttl_seconds ?? 60),
      updated_by: data.updated_by ?? null,
      updated_at: data.updated_at ?? undefined
    };
  } catch {
    return { ...DEFAULT_GOVERNANCE_SETTINGS };
  }
};

const resolveGrantedPmsPermissions = async (
  adminSupabase: SupabaseAdminLike,
  userId: string,
  callerRole: string
): Promise<PmsPermissionKey[]> => {
  const granted = new Set<PmsPermissionKey>();

  const [{ data: rolePermRows }, { data: overrideRows }] = await Promise.all([
    adminSupabase
      .from("role_permissions")
      .select("permission_key")
      .eq("role", callerRole),
    adminSupabase
      .from("user_entitlements")
      .select("feature_key, is_enabled")
      .eq("user_id", userId)
  ]);

  if (Array.isArray(rolePermRows) && rolePermRows.length > 0) {
    for (const row of rolePermRows) {
      const normalized = normalizePmsPermission(String(row?.permission_key || ""));
      if (normalized) granted.add(normalized);
    }
  } else if (callerRole === "super_admin") {
    for (const perm of SUPER_ADMIN_PMS_PERMISSIONS) {
      granted.add(perm);
    }
  }

  // Ensure super_admin has full baseline PMS authority unless explicitly overridden below
  if (callerRole === "super_admin") {
    for (const perm of SUPER_ADMIN_PMS_PERMISSIONS) {
      granted.add(perm);
    }
  }

  if (Array.isArray(overrideRows)) {
    for (const row of overrideRows) {
      const normalized = normalizePmsPermission(String(row?.feature_key || ""));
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

export const requireAuthenticatedPmsAdmin = async (
  req: Request,
  adminSupabase: SupabaseAdminLike,
  anonKey: string,
  requiredPermission: PmsPermissionKey | string,
  options: { actionType?: string } = {}
): Promise<PmsAuthContext | PmsAuthFailure> => {
  const actionType = options.actionType || "PMS_ADMIN_REQUEST";
  const normalizedRequired = normalizePmsPermission(requiredPermission);
  if (!normalizedRequired) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: "Invalid internal PMS permission requirement."
    };
  }

  const token = extractBearerToken(req);
  if (!token || (anonKey && token === anonKey) || token.split(".").length !== 3) {
    await recordPmsAuditEvent(adminSupabase, {
      actionType,
      entityType: "pms_auth",
      result: "DENIED",
      reason: "Missing, malformed, or anonymous bearer token."
    });
    return {
      ok: false,
      status: 401,
      code: "PMS_UNAUTHORIZED",
      message: "Unauthorized: valid authenticated Supabase session JWT is required."
    };
  }

  const { data: userResult, error: userError } = await adminSupabase.auth.getUser(token);
  if (userError || !userResult?.user?.id) {
    await recordPmsAuditEvent(adminSupabase, {
      actionType,
      entityType: "pms_auth",
      result: "DENIED",
      reason: "Invalid or expired JWT session."
    });
    return {
      ok: false,
      status: 401,
      code: "PMS_UNAUTHORIZED",
      message: "Unauthorized: invalid or expired session token."
    };
  }

  const user = userResult.user;
  const userId = String(user.id);
  const email = String(user.email || "");

  const [{ data: profile }, { data: revosProfile }, governanceSettings] = await Promise.all([
    adminSupabase.from("profiles").select("role").eq("id", userId).maybeSingle(),
    adminSupabase
      .from("revos_profiles")
      .select("role, is_active, account_status, expiration_date, terminated_at, org_id")
      .eq("id", userId)
      .maybeSingle(),
    loadGovernanceSettings(adminSupabase)
  ]);

  const callerRole = String(revosProfile?.role || profile?.role || "").trim().toLowerCase();
  const orgId = revosProfile?.org_id ? String(revosProfile.org_id) : null;
  const accountStatus = String(revosProfile?.account_status || "active").toLowerCase();
  const isActive = revosProfile ? revosProfile.is_active !== false : true;
  const expStr = revosProfile?.expiration_date ? String(revosProfile.expiration_date).slice(0, 10) : null;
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
    await recordPmsAuditEvent(adminSupabase, {
      actorUserId: userId,
      actorRole: callerRole || null,
      actionType,
      entityType: "pms_auth",
      result: "DENIED",
      reason: `Account inactive, suspended, terminated, or expired (status=${accountStatus}).`
    });
    return {
      ok: false,
      status: 403,
      code: "PMS_PERMISSION_DENIED",
      message: "Forbidden: your administrative account or license is inactive, suspended, or expired."
    };
  }

  // Verify PA-002 RevOS Console entitlement via backend verify_revos_authorization chain
  let consoleAuthorized: boolean | null = null;
  if (typeof adminSupabase.rpc === "function") {
    try {
      const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc("verify_revos_authorization", {
        p_user_id: userId,
        p_feature_key: "PA-002",
        ...(orgId ? { p_organization_id: orgId } : {})
      });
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
      // Fallback check against PA-002 / role_feature_matrix + user_entitlements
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
        consoleAuthorized = callerRole === "super_admin";
      }
    }
  }

  if (!consoleAuthorized) {
    await recordPmsAuditEvent(adminSupabase, {
      actorUserId: userId,
      actorRole: callerRole || null,
      actionType,
      entityType: "pms_auth",
      result: "DENIED",
      reason: "Caller is not authorized for PA-002 (RevOS Console)."
    });
    return {
      ok: false,
      status: 403,
      code: "PMS_PERMISSION_DENIED",
      message: "Forbidden: RevOS Console (PA-002) super_admin authority is required to access Pricing Management."
    };
  }

  const grantedPermissions = await resolveGrantedPmsPermissions(adminSupabase, userId, callerRole);
  if (!grantedPermissions.includes(normalizedRequired)) {
    await recordPmsAuditEvent(adminSupabase, {
      actorUserId: userId,
      actorRole: callerRole || null,
      actionType,
      entityType: "pms_auth",
      result: "DENIED",
      reason: `Caller lacks required PMS permission "${normalizedRequired}".`
    });
    return {
      ok: false,
      status: 403,
      code: "PMS_PERMISSION_DENIED",
      message: `Forbidden: missing required PMS permission (${normalizedRequired}).`
    };
  }

  return {
    ok: true,
    userId,
    email,
    callerRole,
    orgId,
    grantedPermissions,
    governanceSettings
  };
};
