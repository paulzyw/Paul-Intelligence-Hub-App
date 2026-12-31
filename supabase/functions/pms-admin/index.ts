// Self-contained Supabase Edge Function bundle (generated from supabase/functions/_shared/pms/).
// Zero relative imports so it deploys cleanly via Supabase Dashboard, Management API, or CLI.

// .tmp-pms-admin-entry.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// supabase/functions/_shared/pms/audit.ts
var REDACTED_KEYS = /* @__PURE__ */ new Set([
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
var sanitizeAuditPayload = (raw) => {
  if (raw === null || raw === void 0) return null;
  if (Array.isArray(raw)) return raw.map(sanitizeAuditPayload);
  if (typeof raw === "object") {
    const clean = {};
    for (const [key, val] of Object.entries(raw)) {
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
var recordPmsAuditEvent = async (adminSupabase, params) => {
  try {
    const sanitizedOld = sanitizeAuditPayload(params.oldValues ?? null);
    const sanitizedNew = sanitizeAuditPayload(params.newValues ?? null);
    const sanitizedMeta = sanitizeAuditPayload(params.metadata ?? {}) || {};
    const { data, error } = await adminSupabase.from("pms_audit_events").insert({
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
    }).select("id").maybeSingle();
    if (error) {
      if (params.strict) {
        return { ok: false, error: error.message };
      }
      return { ok: false, error: error.message };
    }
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
    }
    return { ok: true, id: data?.id ? String(data.id) : void 0 };
  } catch (err) {
    return { ok: false, error: err?.message || "Failed to record PMS audit event." };
  }
};

// supabase/functions/_shared/pms/types.ts
var PMS_PERMISSION_ALIASES = {
  PMS_VIEW: "pms.view",
  PMS_CREATE_VERSION: "pms.create_version",
  PMS_EDIT_DRAFT: "pms.edit_draft",
  PMS_VALIDATE: "pms.validate",
  PMS_APPROVE: "pms.approve",
  PMS_PUBLISH: "pms.publish",
  PMS_WITHDRAW: "pms.withdraw",
  PMS_VIEW_HISTORY: "pms.view_history",
  PMS_VIEW_AUDIT: "pms.view_audit",
  PMS_MANAGE_CONTENT: "pms.manage_content",
  PMS_RECONCILE: "pms.reconcile",
  PMS_MANAGE_SETTINGS: "pms.manage_settings",
  "pms.view": "pms.view",
  "pms.create_version": "pms.create_version",
  "pms.edit_draft": "pms.edit_draft",
  "pms.validate": "pms.validate",
  "pms.approve": "pms.approve",
  "pms.publish": "pms.publish",
  "pms.withdraw": "pms.withdraw",
  "pms.view_history": "pms.view_history",
  "pms.view_audit": "pms.view_audit",
  "pms.manage_content": "pms.manage_content",
  "pms.reconcile": "pms.reconcile",
  "pms.manage_settings": "pms.manage_settings"
};
var SUPER_ADMIN_PMS_PERMISSIONS = [
  "pms.view",
  "pms.create_version",
  "pms.edit_draft",
  "pms.validate",
  "pms.approve",
  "pms.publish",
  "pms.withdraw",
  "pms.view_history",
  "pms.view_audit",
  "pms.manage_content",
  "pms.reconcile",
  "pms.manage_settings"
];
var PMS_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, if-none-match",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "ETag, X-PMS-Version"
};
var jsonOk = (data, message = "Operation completed successfully", status = 200, extraHeaders = {}) => new Response(
  JSON.stringify({
    success: true,
    data,
    message
  }),
  {
    status,
    headers: { ...PMS_CORS_HEADERS, "Content-Type": "application/json", ...extraHeaders }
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
    headers: { ...PMS_CORS_HEADERS, "Content-Type": "application/json", ...extraHeaders }
  }
);

// supabase/functions/_shared/pms/auth.ts
var DEFAULT_GOVERNANCE_SETTINGS = {
  setting_key: "global_pms_policy",
  require_maker_checker: false,
  default_currency_code: "USD",
  allow_live_efme_matrix_sync: true,
  hide_internal_rate_limits: true,
  public_cache_ttl_seconds: 60
};
var extractBearerToken = (req) => {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
};
var getPtTodayDateStr = (now = /* @__PURE__ */ new Date()) => {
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
var normalizePmsPermission = (raw) => {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  return PMS_PERMISSION_ALIASES[trimmed] ?? PMS_PERMISSION_ALIASES[trimmed.toUpperCase()] ?? null;
};
var loadGovernanceSettings = async (adminSupabase) => {
  try {
    const { data, error } = await adminSupabase.from("pms_governance_settings").select("*").eq("setting_key", "global_pms_policy").maybeSingle();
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
      updated_at: data.updated_at ?? void 0
    };
  } catch {
    return { ...DEFAULT_GOVERNANCE_SETTINGS };
  }
};
var resolveGrantedPmsPermissions = async (adminSupabase, userId, callerRole) => {
  const granted = /* @__PURE__ */ new Set();
  const [{ data: rolePermRows }, { data: overrideRows }] = await Promise.all([
    adminSupabase.from("role_permissions").select("permission_key").eq("role", callerRole),
    adminSupabase.from("user_entitlements").select("feature_key, is_enabled").eq("user_id", userId)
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
var requireAuthenticatedPmsAdmin = async (req, adminSupabase, anonKey, requiredPermission, options = {}) => {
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
  if (!token || anonKey && token === anonKey || token.split(".").length !== 3) {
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
    adminSupabase.from("revos_profiles").select("role, is_active, account_status, expiration_date, terminated_at, org_id").eq("id", userId).maybeSingle(),
    loadGovernanceSettings(adminSupabase)
  ]);
  const callerRole = String(revosProfile?.role || profile?.role || "").trim().toLowerCase();
  const orgId = revosProfile?.org_id ? String(revosProfile.org_id) : null;
  const accountStatus = String(revosProfile?.account_status || "active").toLowerCase();
  const isActive = revosProfile ? revosProfile.is_active !== false : true;
  const expStr = revosProfile?.expiration_date ? String(revosProfile.expiration_date).slice(0, 10) : null;
  const ptToday = getPtTodayDateStr();
  const isExpired = accountStatus === "expired" || Boolean(expStr && ptToday > expStr);
  if (revosProfile && (revosProfile.terminated_at || accountStatus === "terminated" || accountStatus === "suspended" || !isActive || isExpired)) {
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
  let consoleAuthorized = null;
  if (typeof adminSupabase.rpc === "function") {
    try {
      const { data: rpcRes, error: rpcErr } = await adminSupabase.rpc("verify_revos_authorization", {
        p_user_id: userId,
        p_feature_key: "PA-002",
        ...orgId ? { p_organization_id: orgId } : {}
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

// supabase/functions/_shared/pms/efmeUoamsReader.ts
var CUSTOMER_EFME_ROLES = [
  "free_user",
  "paid_user",
  "super_paid_user",
  "enterprise_user"
];
var INTERNAL_ADMIN_FEATURE_IDS = /* @__PURE__ */ new Set(["PA-001", "PA-002"]);
var INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS = /* @__PURE__ */ new Set(["ENT-008", "ENT-009"]);
var formatEntitlementCellDisplay = (valueNumeric, valueText, isUnlimited, seatScalable, role, entitlementId) => {
  if (isUnlimited) return "Unlimited";
  const text = valueText ? String(valueText).trim() : "";
  if (text && (valueNumeric === null || valueNumeric === void 0)) {
    return text;
  }
  if (valueNumeric !== null && valueNumeric !== void 0) {
    const formatted = Number(valueNumeric).toLocaleString("en-US");
    if (role === "enterprise_user" && seatScalable) {
      return `${formatted} / seat`;
    }
    if (entitlementId === "ENT-007") {
      return `${formatted} days`;
    }
    if (entitlementId === "ENT-010" && role === "free_user") {
      return `${formatted} days`;
    }
    return text ? `${formatted} (${text})` : formatted;
  }
  if (entitlementId === "ENT-010") {
    return role === "free_user" ? "7 days" : "Purchased Period";
  }
  return text || "Configured";
};
var readLiveEfmeAndCatalog = async (adminSupabase, options = {}) => {
  const hideInternalRateLimits = options.hideInternalRateLimits !== false;
  const [
    { data: featureCatalog, error: fcErr },
    { data: roleFeatureMatrix, error: rfmErr },
    { data: entitlementCatalog, error: ecErr },
    { data: roleEntitlementMatrix, error: remErr }
  ] = await Promise.all([
    adminSupabase.from("feature_catalog").select("id, feature_key, feature_name, category, description, display_order").order("display_order", { ascending: true }),
    adminSupabase.from("role_feature_matrix").select("role, feature_id, is_enabled").in("role", [...CUSTOMER_EFME_ROLES]),
    adminSupabase.from("entitlement_catalog").select("id, entitlement_key, entitlement_name, category, value_type, seat_scalable, unit_label, display_order, description").order("display_order", { ascending: true }),
    adminSupabase.from("role_entitlement_matrix").select("role, entitlement_id, numeric_value, period_mode, period_days, period_label").in("role", [...CUSTOMER_EFME_ROLES])
  ]);
  if (fcErr) {
    throw new Error(`Failed reading live feature_catalog: ${fcErr.message}`);
  }
  if (rfmErr) {
    throw new Error(`Failed reading live role_feature_matrix: ${rfmErr.message}`);
  }
  if (ecErr) {
    throw new Error(`Failed reading live entitlement_catalog: ${ecErr.message}`);
  }
  if (remErr) {
    throw new Error(`Failed reading live role_entitlement_matrix: ${remErr.message}`);
  }
  const featureMatrixIndex = /* @__PURE__ */ new Map();
  for (const cell of roleFeatureMatrix || []) {
    const role = String(cell.role || "");
    const featId = String(cell.feature_id || "");
    if (featId && role) {
      featureMatrixIndex.set(`${role}::${featId}`, Boolean(cell.is_enabled));
    }
  }
  const entMatrixIndex = /* @__PURE__ */ new Map();
  for (const cell of roleEntitlementMatrix || []) {
    const role = String(cell.role || "");
    const entId = String(cell.entitlement_id || "");
    if (entId && role) {
      entMatrixIndex.set(`${role}::${entId}`, cell);
    }
  }
  const features = (featureCatalog || []).map((row) => {
    const id = String(row.id);
    const isInternal = INTERNAL_ADMIN_FEATURE_IDS.has(id);
    const eligibility = {
      free_user: isInternal ? false : Boolean(featureMatrixIndex.get(`free_user::${id}`)),
      paid_user: isInternal ? false : Boolean(featureMatrixIndex.get(`paid_user::${id}`)),
      super_paid_user: isInternal ? false : Boolean(featureMatrixIndex.get(`super_paid_user::${id}`)),
      enterprise_user: isInternal ? false : Boolean(featureMatrixIndex.get(`enterprise_user::${id}`))
    };
    return {
      id,
      feature_key: String(row.feature_key || ""),
      feature_name: String(row.feature_name || id),
      category: String(row.category || "Functional Engine"),
      description: row.description ?? null,
      display_order: Number(row.display_order ?? 999),
      is_internal_admin_only: isInternal,
      role_eligibility: eligibility
    };
  });
  const entitlements = (entitlementCatalog || []).map((row) => {
    const id = String(row.id);
    const seatScalable = Boolean(row.seat_scalable);
    const isInternal = INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS.has(id);
    const roleValues = {};
    for (const role of CUSTOMER_EFME_ROLES) {
      const cell = entMatrixIndex.get(`${role}::${id}`);
      const valueNumeric = cell?.numeric_value !== null && cell?.numeric_value !== void 0 ? Number(cell.numeric_value) : cell?.period_days !== null && cell?.period_days !== void 0 ? Number(cell.period_days) : null;
      const valueText = cell?.period_label ? String(cell.period_label) : cell?.period_mode === "purchased_period" ? "Purchased Period" : cell?.period_mode === "configurable" ? "Configurable" : cell?.period_mode === "fixed_days" && cell?.period_days !== null && cell?.period_days !== void 0 ? `${Number(cell.period_days)} days` : null;
      const isUnlimited = false;
      roleValues[role] = {
        value_numeric: valueNumeric,
        value_text: valueText,
        is_unlimited: isUnlimited,
        display_value: formatEntitlementCellDisplay(
          valueNumeric,
          valueText,
          isUnlimited,
          seatScalable,
          role,
          id
        )
      };
    }
    const derivedResetCadence = id === "ENT-001" ? "Monthly reset (PT)" : id === "ENT-008" ? "Per minute" : id === "ENT-009" ? "Per day (PT)" : row.category ? String(row.category) : null;
    return {
      id,
      entitlement_key: String(row.entitlement_key || ""),
      entitlement_name: String(row.entitlement_name || id),
      description: row.description ?? null,
      unit_label: row.unit_label ?? null,
      value_type: String(row.value_type || "numeric"),
      reset_cadence: derivedResetCadence,
      seat_scalable: seatScalable,
      display_order: Number(row.display_order ?? 999),
      is_internal_rate_limit: isInternal,
      role_values: roleValues
    };
  });
  const customerFeatures = features.filter((f) => !f.is_internal_admin_only);
  const customerEntitlements = entitlements.filter(
    (e) => !(hideInternalRateLimits && e.is_internal_rate_limit)
  );
  return {
    fetched_at: (/* @__PURE__ */ new Date()).toISOString(),
    roles: CUSTOMER_EFME_ROLES,
    features,
    customer_features: customerFeatures,
    entitlements,
    customer_entitlements: customerEntitlements,
    excluded_internal_feature_ids: Array.from(INTERNAL_ADMIN_FEATURE_IDS),
    hidden_internal_entitlement_ids: hideInternalRateLimits ? Array.from(INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS) : []
  };
};
var UOAMS_CAPABILITY_TABLE_CHECKS = [
  { table: "organization_units", capabilityCodes: ["UOAMS_ORG_UNITS"] },
  { table: "membership_reporting_relationships", capabilityCodes: ["UOAMS_REPORTING_HIERARCHY"] },
  { table: "organization_roles", capabilityCodes: ["UOAMS_ORG_ROLES"] },
  { table: "membership_license_allocations", capabilityCodes: ["UOAMS_SEAT_POOLING"] },
  { table: "organization_subscriptions", capabilityCodes: ["UOAMS_SEAT_POOLING"] },
  { table: "record_access_shares", capabilityCodes: ["UOAMS_RECORD_SHARING"] }
];
var inspectUoamsCapabilities = async (adminSupabase, pricingVersionId) => {
  const tableChecks = await Promise.all(
    UOAMS_CAPABILITY_TABLE_CHECKS.map(async ({ table, capabilityCodes }) => {
      try {
        const { count, error } = await adminSupabase.from(table).select("*", { count: "exact", head: true });
        if (error) {
          return {
            table,
            capability_codes: capabilityCodes,
            reachable: false,
            row_count: null,
            error: error.message
          };
        }
        return {
          table,
          capability_codes: capabilityCodes,
          reachable: true,
          row_count: count ?? 0
        };
      } catch (err) {
        return {
          table,
          capability_codes: capabilityCodes,
          reachable: false,
          row_count: null,
          error: err?.message || "Table query failed"
        };
      }
    })
  );
  const implementedMap = {};
  for (const check of tableChecks) {
    for (const code of check.capability_codes) {
      if (!(code in implementedMap)) {
        implementedMap[code] = check.reachable;
      } else {
        implementedMap[code] = implementedMap[code] && check.reachable;
      }
    }
  }
  let presentations = [];
  if (pricingVersionId) {
    const { data, error } = await adminSupabase.from("pms_enterprise_capability_presentations").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true });
    if (!error && Array.isArray(data)) {
      presentations = data;
    }
  }
  return {
    inspected_at: (/* @__PURE__ */ new Date()).toISOString(),
    source_available: tableChecks.every((t) => t.reachable),
    tables: tableChecks,
    implemented_by_capability_code: implementedMap,
    presentations
  };
};

// supabase/functions/_shared/pms/monetary.ts
var SUPPORTED_CURRENCIES = /* @__PURE__ */ new Set([
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "SGD",
  "JPY",
  "CNY"
]);
var ZERO_DECIMAL_CURRENCIES = /* @__PURE__ */ new Set(["JPY"]);
var getCurrencyExponent = (currencyCode) => {
  const norm = String(currencyCode || "USD").trim().toUpperCase();
  return ZERO_DECIMAL_CURRENCIES.has(norm) ? 0 : 2;
};
var normalizeCurrencyCode = (raw, fallback = "USD") => {
  const code = String(raw ?? fallback).trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || !SUPPORTED_CURRENCIES.has(code)) {
    return null;
  }
  return code;
};
var toMinorUnits = (amount, currencyCode = "USD") => {
  if (amount === null || amount === void 0 || amount === "") return null;
  const parsed = typeof amount === "number" ? amount : Number(String(amount).trim());
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const factor = Math.pow(10, getCurrencyExponent(currencyCode));
  return Math.round((parsed + Number.EPSILON) * factor);
};
var fromMinorUnits = (minorUnits, currencyCode = "USD") => {
  const exp = getCurrencyExponent(currencyCode);
  const factor = Math.pow(10, exp);
  return Number((minorUnits / factor).toFixed(exp));
};
var calculateAnnualPricingBreakdown = (params) => {
  const currency = normalizeCurrencyCode(params.currencyCode || "USD") || "USD";
  const exp = getCurrencyExponent(currency);
  const factor = Math.pow(10, exp);
  const monthlyMinor = toMinorUnits(params.monthlyPrice, currency) ?? 0;
  const annualMinor = toMinorUnits(params.annualPrice, currency) ?? 0;
  const annualRefMinor = monthlyMinor * 12;
  const savingsMinor = Math.max(0, annualRefMinor - annualMinor);
  const monthlyEqMinor = Math.round(annualMinor / 12);
  const actualDiscountPct = annualRefMinor > 0 ? Number(((annualRefMinor - annualMinor) / annualRefMinor * 100).toFixed(2)) : 0;
  const targetDiscountPct = params.configuredDiscountPercentage !== void 0 && params.configuredDiscountPercentage !== null ? Number(Number(params.configuredDiscountPercentage).toFixed(2)) : actualDiscountPct;
  const expectedDiscountedMinor = annualRefMinor > 0 ? Math.round(annualRefMinor * (1 - targetDiscountPct / 100)) : 0;
  const roundingDeltaMinor = Math.abs(annualMinor - expectedDiscountedMinor);
  return {
    currency_code: currency,
    monthly_reference_price: Number((monthlyMinor / factor).toFixed(exp)),
    annual_reference_total: Number((annualRefMinor / factor).toFixed(exp)),
    annual_prepaid_price: Number((annualMinor / factor).toFixed(exp)),
    annual_savings: Number((savingsMinor / factor).toFixed(exp)),
    effective_monthly_equivalent: Number((monthlyEqMinor / factor).toFixed(exp)),
    actual_discount_percentage: actualDiscountPct,
    configured_discount_percentage: targetDiscountPct,
    expected_discounted_price: Number((expectedDiscountedMinor / factor).toFixed(exp)),
    rounding_delta: Number((roundingDeltaMinor / factor).toFixed(exp))
  };
};
var validateAnnualOfferConsistency = (params) => {
  if (!Number.isFinite(params.annualPrice) || params.annualPrice <= 0) {
    return { valid: false, error: "Annual prepaid price must be greater than zero." };
  }
  if (!Number.isFinite(params.discountPercentage) || params.discountPercentage < 0 || params.discountPercentage > 100) {
    return { valid: false, error: "Discount percentage must be between 0 and 100." };
  }
  if (params.monthlyPrice === null || params.monthlyPrice === void 0) {
    if (params.discountPercentage > 0) {
      return { valid: false, error: "Monthly reference price is required when displaying an annual discount." };
    }
    return { valid: true };
  }
  if (!Number.isFinite(params.monthlyPrice) || params.monthlyPrice <= 0) {
    return { valid: false, error: "Monthly reference price must be positive." };
  }
  const breakdown = calculateAnnualPricingBreakdown({
    monthlyPrice: params.monthlyPrice,
    annualPrice: params.annualPrice,
    configuredDiscountPercentage: params.discountPercentage,
    currencyCode: params.currencyCode
  });
  if (breakdown.annual_prepaid_price > breakdown.annual_reference_total) {
    return {
      valid: false,
      error: `Annual prepaid price (${breakdown.annual_prepaid_price}) cannot exceed 12x monthly reference (${breakdown.annual_reference_total}).`
    };
  }
  if (breakdown.rounding_delta > 1.5 && params.discountPercentage > 0) {
    return {
      valid: false,
      error: `Annual price (${breakdown.annual_prepaid_price}) differs materially from monthly (${breakdown.monthly_reference_price}) x 12 with ${params.discountPercentage}% discount (expected ~${breakdown.expected_discounted_price}).`,
      breakdown
    };
  }
  return { valid: true, breakdown };
};
var validateMonthlyPromoConsistency = (params) => {
  const currency = normalizeCurrencyCode(params.currencyCode || "USD") || "USD";
  if (!Number.isFinite(params.promoMonthlyPrice) || params.promoMonthlyPrice <= 0) {
    return { valid: false, error: "Monthly price must be greater than zero." };
  }
  if (!Number.isFinite(params.discountPercentage) || params.discountPercentage < 0 || params.discountPercentage > 95) {
    return { valid: false, error: "Monthly discount percentage must be between 0 and 95." };
  }
  if (params.discountPercentage === 0) {
    return { valid: true, actualDiscountPercentage: 0 };
  }
  if (params.listMonthlyPrice === null || params.listMonthlyPrice === void 0 || !Number.isFinite(params.listMonthlyPrice) || params.listMonthlyPrice <= 0) {
    return {
      valid: false,
      error: "List / Original Monthly Price is required when a monthly discount percentage is set."
    };
  }
  const exp = getCurrencyExponent(currency);
  const factor = Math.pow(10, exp);
  const listMinor = toMinorUnits(params.listMonthlyPrice, currency) ?? 0;
  const promoMinor = toMinorUnits(params.promoMonthlyPrice, currency) ?? 0;
  if (promoMinor >= listMinor) {
    return {
      valid: false,
      error: `Discounted monthly price (${params.promoMonthlyPrice}) must be less than the List / Original Monthly Price (${params.listMonthlyPrice}).`
    };
  }
  const expectedMinor = Math.round(listMinor * (1 - params.discountPercentage / 100));
  const delta = Math.abs(promoMinor - expectedMinor) / factor;
  const maxDelta = currency === "JPY" ? 50 : 0.5;
  if (delta > maxDelta) {
    const expectedPrice = Number((expectedMinor / factor).toFixed(exp));
    return {
      valid: false,
      error: `Monthly price (${params.promoMonthlyPrice}) differs from List Price (${params.listMonthlyPrice}) with ${params.discountPercentage}% discount (expected ~${expectedPrice}).`
    };
  }
  const actualPct = Number(((listMinor - promoMinor) / listMinor * 100).toFixed(2));
  return { valid: true, actualDiscountPercentage: actualPct };
};
var validateOfferCommercialRules = (offer) => {
  const currency = normalizeCurrencyCode(offer.currency_code);
  if (!currency) {
    return { valid: false, error: `Unsupported or invalid currency code "${offer.currency_code}".` };
  }
  const priceMinor = toMinorUnits(offer.price_amount, currency);
  if (priceMinor === null || priceMinor < 0) {
    return { valid: false, error: "Price amount must be a valid non-negative number." };
  }
  const normalizedPrice = fromMinorUnits(priceMinor, currency);
  const discount = Number(offer.discount_percentage ?? 0);
  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    return { valid: false, error: "Discount percentage must be between 0 and 100." };
  }
  let normalizedRenewalPrice = null;
  if (offer.renewal_price_amount !== void 0 && offer.renewal_price_amount !== null) {
    const renewMinor = toMinorUnits(offer.renewal_price_amount, currency);
    if (renewMinor === null || renewMinor < 0) {
      return { valid: false, error: "Renewal price amount must be non-negative." };
    }
    normalizedRenewalPrice = fromMinorUnits(renewMinor, currency);
  }
  if (offer.offer_code === "FREE_ACCESS" || offer.billing_model === "FREE") {
    if (normalizedPrice !== 0 || offer.billing_model !== "FREE" || offer.billing_interval !== "NONE" || offer.renewal_mode !== "NOT_APPLICABLE" || offer.price_unit !== "NONE" || offer.is_online_checkout_allowed === true) {
      return {
        valid: false,
        error: "FREE_ACCESS offer must be zero-price with billing_model=FREE, renewal=NOT_APPLICABLE, and no online checkout."
      };
    }
    return { valid: true, normalizedPrice: 0, normalizedDiscount: 0, normalizedRenewalPrice: null };
  }
  if (offer.offer_code === "ENTERPRISE_PER_SEAT" || offer.billing_model === "OFFLINE_CONTRACT") {
    if (offer.billing_model !== "OFFLINE_CONTRACT" || offer.price_unit !== "SEAT" || offer.renewal_mode !== "NOT_APPLICABLE" || offer.is_online_checkout_allowed === true) {
      return {
        valid: false,
        error: "ENTERPRISE_PER_SEAT offer must use billing_model=OFFLINE_CONTRACT, price_unit=SEAT, renewal_mode=NOT_APPLICABLE, and no online checkout."
      };
    }
    return { valid: true, normalizedPrice, normalizedDiscount: 0, normalizedRenewalPrice: null };
  }
  if (offer.billing_model === "SUBSCRIPTION") {
    if (offer.billing_interval !== "MONTHLY" || offer.renewal_mode !== "AUTO" || offer.price_unit !== "ACCOUNT" || normalizedPrice <= 0) {
      return {
        valid: false,
        error: "Monthly subscription offers require billing_interval=MONTHLY, renewal_mode=AUTO, price_unit=ACCOUNT, and positive price."
      };
    }
    const refListMonthly = offer.reference_monthly_price !== void 0 && offer.reference_monthly_price !== null ? Number(offer.reference_monthly_price) : null;
    const monthlyCheck = validateMonthlyPromoConsistency({
      listMonthlyPrice: refListMonthly,
      promoMonthlyPrice: normalizedPrice,
      discountPercentage: Number(discount.toFixed(2)),
      currencyCode: currency
    });
    if (!monthlyCheck.valid) {
      return { valid: false, error: monthlyCheck.error };
    }
    if (normalizedRenewalPrice === null && offer.renewal_price_policy === "SAME_AS_INITIAL") {
      normalizedRenewalPrice = normalizedPrice;
    }
    return {
      valid: true,
      normalizedPrice,
      normalizedDiscount: Number(discount.toFixed(2)),
      normalizedRenewalPrice
    };
  }
  if (offer.billing_model === "PREPAID_TERM") {
    if (offer.billing_interval !== "ANNUAL" || offer.term_months !== 12 || offer.renewal_mode !== "AUTO" && offer.renewal_mode !== "MANUAL" || offer.price_unit !== "ACCOUNT") {
      return {
        valid: false,
        error: "Prepaid annual offers require billing_interval=ANNUAL, term_months=12, renewal_mode=AUTO|MANUAL, and price_unit=ACCOUNT."
      };
    }
    const refMonthly = offer.reference_monthly_price !== void 0 && offer.reference_monthly_price !== null ? Number(offer.reference_monthly_price) : null;
    const annualCheck = validateAnnualOfferConsistency({
      monthlyPrice: refMonthly,
      annualPrice: normalizedPrice,
      discountPercentage: Number(discount.toFixed(2)),
      currencyCode: currency
    });
    if (!annualCheck.valid) {
      return { valid: false, error: annualCheck.error };
    }
    if (offer.renewal_mode === "AUTO" && normalizedRenewalPrice === null && offer.renewal_price_policy === "SAME_AS_INITIAL") {
      normalizedRenewalPrice = normalizedPrice;
    }
    return {
      valid: true,
      normalizedPrice,
      normalizedDiscount: Number(discount.toFixed(2)),
      normalizedRenewalPrice
    };
  }
  return { valid: false, error: `Unsupported billing_model "${offer.billing_model}".` };
};

// supabase/functions/_shared/pms/validators.ts
var UNSAFE_URL_SCHEME_REGEX = /^\s*(javascript|data|vbscript|file):/i;
var SCRIPT_TAG_REGEX = /<\s*\/?\s*(script|iframe|object|embed|style)\b[^>]*>/gi;
var INLINE_HANDLER_REGEX = /\bon[a-z]+\s*=/gi;
var isSafeCtaRoute = (route) => {
  if (route === null || route === void 0) return true;
  const trimmed = String(route).trim();
  if (trimmed === "") return true;
  if (UNSAFE_URL_SCHEME_REGEX.test(trimmed)) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
};
var sanitizePlainText = (raw, maxLength = 4e3) => {
  const str = String(raw ?? "").replace(SCRIPT_TAG_REGEX, "").replace(INLINE_HANDLER_REGEX, "").trim();
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength);
};
var sanitizeOptionalText = (raw, maxLength = 4e3) => {
  if (raw === null || raw === void 0) return null;
  const clean = sanitizePlainText(raw, maxLength);
  return clean === "" ? null : clean;
};
var sanitizeContentBody = (contentType, body) => {
  if (body === null || body === void 0) {
    return { ok: false, error: "content_body is required." };
  }
  if (contentType === "FAQ_LIST") {
    if (!Array.isArray(body)) {
      return { ok: false, error: "FAQ_LIST content_body must be an array of { question, answer } items." };
    }
    const cleaned = [];
    for (const item of body) {
      if (!item || typeof item !== "object") {
        return { ok: false, error: "Each FAQ item must be an object with question and answer." };
      }
      const question = sanitizePlainText(item.question, 500);
      const answer = sanitizePlainText(item.answer, 4e3);
      if (!question || !answer) {
        return { ok: false, error: "Each FAQ item must contain non-empty question and answer." };
      }
      cleaned.push({ question, answer });
    }
    return { ok: true, value: cleaned };
  }
  if (contentType === "TEXT") {
    if (typeof body === "string") {
      const text = sanitizePlainText(body, 8e3);
      if (!text) return { ok: false, error: "TEXT content_body cannot be empty." };
      return { ok: true, value: { text } };
    }
    if (typeof body === "object" && !Array.isArray(body)) {
      const text = sanitizePlainText(body.text, 8e3);
      if (!text) return { ok: false, error: "TEXT content_body.text cannot be empty." };
      return { ok: true, value: { text } };
    }
    return { ok: false, error: "TEXT content_body must be an object with a text field." };
  }
  if (contentType === "JSON") {
    if (typeof body !== "object") {
      return { ok: false, error: "JSON content_body must be a JSON object or array." };
    }
    const scrub = (val) => {
      if (typeof val === "string") return sanitizePlainText(val, 8e3);
      if (Array.isArray(val)) return val.map(scrub);
      if (val && typeof val === "object") {
        const out = {};
        for (const [k, v] of Object.entries(val)) {
          out[k] = scrub(v);
        }
        return out;
      }
      return val;
    };
    return { ok: true, value: scrub(body) };
  }
  return { ok: false, error: `Unsupported content_type "${contentType}".` };
};
var isValidVersionCode = (raw) => {
  const code = String(raw ?? "").trim();
  return /^[A-Za-z0-9._-]{2,64}$/.test(code);
};
var checkOptimisticConcurrency = (params) => {
  if (params.expectedRevisionNumber !== void 0 && params.expectedRevisionNumber !== null && Number(params.expectedRevisionNumber) !== Number(params.actualRevisionNumber)) {
    return {
      ok: false,
      error: `Concurrent modification detected: expected revision ${params.expectedRevisionNumber}, current revision is ${params.actualRevisionNumber}. Please refresh.`
    };
  }
  if (params.expectedUpdatedAt) {
    const expMs = new Date(params.expectedUpdatedAt).getTime();
    const actMs = new Date(params.actualUpdatedAt).getTime();
    if (Number.isFinite(expMs) && Number.isFinite(actMs) && expMs !== actMs) {
      return {
        ok: false,
        error: "Concurrent modification detected: record timestamp changed since last load. Please refresh."
      };
    }
  }
  return { ok: true };
};

// supabase/functions/_shared/pms/versionService.ts
var LOCKED_VERSION_STATUSES = /* @__PURE__ */ new Set([
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
  "SUPERSEDED",
  "WITHDRAWN",
  "ARCHIVED"
]);
var EDITABLE_VERSION_STATUSES = /* @__PURE__ */ new Set(["DRAFT", "VALIDATED"]);
var okResult = (data, message = "Success", status = 200) => ({
  ok: true,
  status,
  message,
  data
});
var errResult = (code, message, status = 400, details = []) => ({
  ok: false,
  status,
  code,
  message,
  details
});
var stripTimestampColumnsForClone = (row) => {
  const { id: _id, created_at: _c, updated_at: _u, ...rest } = row;
  return rest;
};
var DEFAULT_PMS_FEATURE_CATEGORIES = [
  {
    category_code: "CORE_ENGINES",
    category_name: "Core Revenue Engines",
    category_description: "Foundational structured engines powering GTM, qualification, pipeline assessment, and value engineering.",
    display_order: 1
  },
  {
    category_code: "GTMOS_ADV",
    category_name: "GTMOS Advanced Capabilities",
    category_description: "AI synthesis, ICP/persona regeneration, GTM simulation, advisor, and executive reporting.",
    display_order: 2
  },
  {
    category_code: "LEAD_INT",
    category_name: "Lead Qualification Intelligence",
    category_description: "Question-level AI signal audits across MQL, SQL, and OQ stages plus executive insights.",
    display_order: 3
  },
  {
    category_code: "PIPE_INT",
    category_name: "Pipeline Assessment Intelligence",
    category_description: "SWOT/TOWS strategic diagnostics, winning strategy playbooks, signal audits, and business case integration.",
    display_order: 4
  },
  {
    category_code: "REV_INT",
    category_name: "Revenue Intelligence",
    category_description: "Multi-pipeline executive trajectory modeling and cross-portfolio intelligence.",
    display_order: 5
  },
  {
    category_code: "VALUE_ENG",
    category_name: "Value Engineering",
    category_description: "Commercial business-case modeling and ROI realization.",
    display_order: 6
  },
  {
    category_code: "USAGE_ALLOWANCES",
    category_name: "Usage & Account Allowances",
    category_description: "EFME-governed AI credit allowances, entity quotas, seat licensing, and validity rules.",
    display_order: 7
  },
  {
    category_code: "ENTERPRISE_ORG",
    category_name: "Enterprise Organizational Capabilities",
    category_description: "Verified UOAMS multi-user organization, hierarchy, and governance capabilities.",
    display_order: 8
  }
];
var resolveCategoryCodeForFeature = (featureId) => {
  if (featureId === "GTMOS-000" || featureId === "LEAD-000" || featureId === "PIPE-000") {
    return "CORE_ENGINES";
  }
  if (featureId === "REV-000") return "REV_INT";
  if (featureId === "T-VE-000") return "VALUE_ENG";
  if (featureId.startsWith("GTMOS-")) return "GTMOS_ADV";
  if (featureId.startsWith("LEAD-")) return "LEAD_INT";
  if (featureId.startsWith("PIPE-")) return "PIPE_INT";
  return "CORE_ENGINES";
};
var syncMissingCatalogPresentationsForVersion = async (adminSupabase, pricingVersionId, options = {}) => {
  const { data: existingCatsRaw } = await adminSupabase.from("pms_feature_categories").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true });
  let categories = Array.isArray(existingCatsRaw) ? [...existingCatsRaw] : [];
  const existingCatCodes = new Set(categories.map((c) => String(c.category_code)));
  if (options.ensureDefaultCategories) {
    const missingCats = DEFAULT_PMS_FEATURE_CATEGORIES.filter(
      (c) => !existingCatCodes.has(c.category_code)
    ).map((c) => ({
      pricing_version_id: pricingVersionId,
      category_code: c.category_code,
      category_name: c.category_name,
      category_description: c.category_description,
      display_order: c.display_order,
      is_visible: true
    }));
    if (missingCats.length > 0) {
      const { error: catErr } = await adminSupabase.from("pms_feature_categories").insert(missingCats);
      if (catErr) {
        throw new Error(`Initializing default feature categories failed: ${catErr.message}`);
      }
      const { data: reloadedCats } = await adminSupabase.from("pms_feature_categories").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true });
      categories = Array.isArray(reloadedCats) ? reloadedCats : categories;
    }
  }
  const categoryByCode = new Map(
    categories.map((c) => [String(c.category_code), String(c.id)])
  );
  const fallbackCategoryId = categories[0]?.id ? String(categories[0].id) : null;
  const [
    { data: liveFeatures },
    { data: existingFeatureRows },
    { data: liveEntitlements },
    { data: existingEntitlementRows }
  ] = await Promise.all([
    adminSupabase.from("feature_catalog").select("*").order("display_order", { ascending: true }),
    adminSupabase.from("pms_plan_feature_presentations").select("id, feature_id, display_order").eq("pricing_version_id", pricingVersionId),
    adminSupabase.from("entitlement_catalog").select("*").order("display_order", { ascending: true }),
    adminSupabase.from("pms_plan_entitlement_presentations").select("id, entitlement_id").eq("pricing_version_id", pricingVersionId)
  ]);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const existingFeatIds = new Set(
    (existingFeatureRows || []).map((r) => String(r.feature_id))
  );
  const addedFeatureIds = [];
  if (Array.isArray(liveFeatures) && liveFeatures.length > 0 && fallbackCategoryId) {
    const missingFeatRows = liveFeatures.filter((fc) => fc?.id && !existingFeatIds.has(String(fc.id))).map((fc, idx) => {
      const featId = String(fc.id);
      const isInternalAdmin = featId === "PA-001" || featId === "PA-002";
      const catId = categoryByCode.get(resolveCategoryCodeForFeature(featId)) || fallbackCategoryId;
      addedFeatureIds.push(featId);
      return {
        pricing_version_id: pricingVersionId,
        feature_id: featId,
        category_id: catId,
        display_name: String(fc.feature_name || featId),
        short_description: fc.description ?? null,
        detailed_description: fc.description ?? null,
        display_order: Number(fc.display_order ?? idx + 1),
        is_customer_facing: !isInternalAdmin,
        is_visible: !isInternalAdmin,
        source_verified: true,
        last_verified_at: nowIso
      };
    });
    if (addedFeatureIds.includes("PIPE-007")) {
      const tveRow = (existingFeatureRows || []).find(
        (r) => String(r.feature_id) === "T-VE-000" && Number(r.display_order) === 29
      );
      if (tveRow?.id) {
        await adminSupabase.from("pms_plan_feature_presentations").update({ display_order: 30 }).eq("id", tveRow.id).eq("pricing_version_id", pricingVersionId);
      }
    }
    if (missingFeatRows.length > 0) {
      const { error: fpErr } = await adminSupabase.from("pms_plan_feature_presentations").insert(missingFeatRows);
      if (fpErr) {
        throw new Error(`Syncing missing feature presentations failed: ${fpErr.message}`);
      }
    }
  }
  const existingEntIds = new Set(
    (existingEntitlementRows || []).map((r) => String(r.entitlement_id))
  );
  const addedEntitlementIds = [];
  if (Array.isArray(liveEntitlements) && liveEntitlements.length > 0) {
    const usageCatId = categoryByCode.get("USAGE_ALLOWANCES") || fallbackCategoryId || null;
    const missingEntRows = liveEntitlements.filter((ec) => ec?.id && !existingEntIds.has(String(ec.id))).map((ec, idx) => {
      const entId = String(ec.id);
      const isRateLimit = entId === "ENT-008" || entId === "ENT-009";
      addedEntitlementIds.push(entId);
      return {
        pricing_version_id: pricingVersionId,
        entitlement_id: entId,
        category_id: usageCatId,
        display_name: String(ec.entitlement_name || entId),
        short_description: ec.description ?? null,
        unit_display_label: ec.unit_label ?? null,
        period_label: entId === "ENT-001" ? "Monthly reset (PT)" : entId === "ENT-007" ? "Post-expiration retention" : entId === "ENT-010" ? "Account validity period" : "Plan allowance",
        enterprise_scaling_note: ec.seat_scalable ? "Scales linearly per purchased Enterprise seat" : null,
        display_order: Number(ec.display_order ?? idx + 1),
        is_internal_only: isRateLimit,
        is_visible: !isRateLimit,
        source_verified: true,
        last_verified_at: nowIso
      };
    });
    if (missingEntRows.length > 0) {
      const { error: epErr } = await adminSupabase.from("pms_plan_entitlement_presentations").insert(missingEntRows);
      if (epErr) {
        throw new Error(`Syncing missing entitlement presentations failed: ${epErr.message}`);
      }
    }
  }
  return {
    added_feature_ids: addedFeatureIds,
    added_entitlement_ids: addedEntitlementIds
  };
};
var initializeDraftScaffoldRows = async (adminSupabase, pricingVersionId, currencyCode) => {
  const { data: accountPlansRaw } = await adminSupabase.from("pms_account_plans").select("id, plan_code").order("display_order", { ascending: true });
  const planIdByCode = /* @__PURE__ */ new Map();
  for (const p of accountPlansRaw || []) {
    if (p?.plan_code && p?.id) {
      planIdByCode.set(String(p.plan_code), String(p.id));
    }
  }
  const [
    { data: existingPlanConfigs },
    { data: existingOffers },
    { data: existingEntConfigs }
  ] = await Promise.all([
    adminSupabase.from("pms_plan_version_configs").select("plan_id").eq("pricing_version_id", pricingVersionId),
    adminSupabase.from("pms_pricing_offers").select("id, offer_code").eq("pricing_version_id", pricingVersionId),
    adminSupabase.from("pms_enterprise_pricing_configs").select("id").eq("pricing_version_id", pricingVersionId)
  ]);
  const existingPlanIds = new Set((existingPlanConfigs || []).map((r) => String(r.plan_id)));
  const freePlanId = planIdByCode.get("FREE");
  const paidPlanId = planIdByCode.get("PAID");
  const superPlanId = planIdByCode.get("SUPER_PAID");
  const entPlanId = planIdByCode.get("ENTERPRISE");
  const defaultPlanConfigs = [
    freePlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: freePlanId,
      display_name: "Free",
      short_description: "Explore RevOS core engines with a 7-day introductory workspace.",
      long_description: "Experience structured Go-To-Market planning, lead qualification, pipeline assessment, and value engineering workflows with no payment required.",
      target_customer_description: "Individual evaluators exploring RevOS structured revenue methodologies.",
      value_proposition: "Validate RevOS structured workflows across core engines risk-free for 7 days.",
      display_badge: "7-Day Trial",
      highlighted: false,
      display_order: 1,
      validity_days: 7,
      cta_label: "Start Free",
      cta_route: "/auth?mode=signup",
      is_visible: true
    } : null,
    paidPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: paidPlanId,
      display_name: "Professional",
      short_description: "Expanded AI workflows and commercial execution capacity for individual revenue professionals.",
      long_description: "Unlock operational GTMOS AI synthesis, SWOT & TOWS pipeline intelligence, Business Case Intelligence, and increased campaign, lead, and pipeline quotas.",
      target_customer_description: "Account executives, founders, and sales professionals managing active commercial pipelines.",
      value_proposition: "Accelerate daily GTM execution and opportunity winability with AI-assisted playbooks.",
      display_badge: null,
      highlighted: false,
      display_order: 2,
      validity_days: null,
      cta_label: "Choose Professional",
      cta_route: "",
      is_visible: true
    } : null,
    superPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: superPlanId,
      display_name: "Elite",
      short_description: "Full Revenue Intelligence, Monte Carlo simulation, and strategic AI diagnostics.",
      long_description: "Built for senior commercial leaders requiring Revenue Intelligence, GTM Simulation, AI Market Penetration Advisor, Executive Dashboards, and question-level AI signal audits.",
      target_customer_description: "Revenue leaders, strategic sellers, and high-velocity GTM operators.",
      value_proposition: "Maximize forecast confidence and win probability with executive intelligence and full AI signal audits.",
      display_badge: "Most Popular",
      highlighted: true,
      display_order: 3,
      validity_days: null,
      cta_label: "Choose Elite",
      cta_route: "",
      is_visible: true
    } : null,
    entPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: entPlanId,
      display_name: "Enterprise",
      short_description: "Organization-wide deployment with centralized governance, hierarchy visibility, and seat-scaled pools.",
      long_description: "Deploy RevOS across multi-team commercial organizations with UOAMS hierarchy, organizational roles, pooled AI credits, seat-scaled allowances, and dedicated sales agreements.",
      target_customer_description: "Multi-team B2B revenue organizations requiring centralized governance and hierarchical visibility.",
      value_proposition: "Unify commercial teams on one governed operating system with 21-day post-expiration retention and enterprise controls.",
      display_badge: "Custom Scale",
      highlighted: false,
      display_order: 4,
      validity_days: null,
      cta_label: "Contact Sales",
      cta_route: "/about/contact",
      is_visible: true
    } : null
  ].filter((row) => Boolean(row && !existingPlanIds.has(row.plan_id)));
  if (defaultPlanConfigs.length > 0) {
    const { error: pcErr } = await adminSupabase.from("pms_plan_version_configs").insert(defaultPlanConfigs);
    if (pcErr) {
      throw new Error(`Initializing default plan configs failed: ${pcErr.message}`);
    }
  }
  const existingOfferCodes = new Set(
    (existingOffers || []).map((r) => String(r.offer_code))
  );
  const defaultOffers = [
    freePlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: freePlanId,
      offer_code: "FREE_ACCESS",
      offer_name: "Free Access (7 Days)",
      billing_model: "FREE",
      billing_interval: "NONE",
      term_months: null,
      renewal_mode: "NOT_APPLICABLE",
      price_amount: 0,
      currency_code: currencyCode,
      price_unit: "NONE",
      price_reference_period: "NONE",
      reference_monthly_price: null,
      discount_percentage: 0,
      renewal_price_amount: null,
      renewal_currency_code: null,
      renewal_price_policy: "NOT_APPLICABLE",
      is_online_checkout_allowed: false,
      is_available: true,
      display_order: 1
    } : null,
    paidPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: paidPlanId,
      offer_code: "PAID_MONTHLY",
      offer_name: "Professional Monthly Subscription",
      billing_model: "SUBSCRIPTION",
      billing_interval: "MONTHLY",
      term_months: 1,
      renewal_mode: "AUTO",
      price_amount: 49.99,
      currency_code: currencyCode,
      price_unit: "ACCOUNT",
      price_reference_period: "MONTH",
      reference_monthly_price: 49.99,
      discount_percentage: 0,
      renewal_price_amount: 49.99,
      renewal_currency_code: currencyCode,
      renewal_price_policy: "SAME_AS_INITIAL",
      is_online_checkout_allowed: true,
      is_available: true,
      display_order: 2
    } : null,
    paidPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: paidPlanId,
      offer_code: "PAID_ANNUAL_AUTO",
      offer_name: "Professional 12-Month Prepaid (Auto-Renew)",
      billing_model: "PREPAID_TERM",
      billing_interval: "ANNUAL",
      term_months: 12,
      renewal_mode: "AUTO",
      price_amount: 555,
      currency_code: currencyCode,
      price_unit: "ACCOUNT",
      price_reference_period: "TERM",
      reference_monthly_price: 49.99,
      discount_percentage: 7.5,
      renewal_price_amount: 555,
      renewal_currency_code: currencyCode,
      renewal_price_policy: "SAME_AS_INITIAL",
      is_online_checkout_allowed: true,
      is_available: true,
      display_order: 3
    } : null,
    paidPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: paidPlanId,
      offer_code: "PAID_ANNUAL_MANUAL",
      offer_name: "Professional 12-Month Prepaid (Manual Renewal)",
      billing_model: "PREPAID_TERM",
      billing_interval: "ANNUAL",
      term_months: 12,
      renewal_mode: "MANUAL",
      price_amount: 555,
      currency_code: currencyCode,
      price_unit: "ACCOUNT",
      price_reference_period: "TERM",
      reference_monthly_price: 49.99,
      discount_percentage: 7.5,
      renewal_price_amount: null,
      renewal_currency_code: null,
      renewal_price_policy: "CURRENT_PUBLISHED_PRICE",
      is_online_checkout_allowed: true,
      is_available: true,
      display_order: 4
    } : null,
    superPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: superPlanId,
      offer_code: "SUPER_PAID_MONTHLY",
      offer_name: "Elite Monthly Subscription",
      billing_model: "SUBSCRIPTION",
      billing_interval: "MONTHLY",
      term_months: 1,
      renewal_mode: "AUTO",
      price_amount: 69.99,
      currency_code: currencyCode,
      price_unit: "ACCOUNT",
      price_reference_period: "MONTH",
      reference_monthly_price: 69.99,
      discount_percentage: 0,
      renewal_price_amount: 69.99,
      renewal_currency_code: currencyCode,
      renewal_price_policy: "SAME_AS_INITIAL",
      is_online_checkout_allowed: true,
      is_available: true,
      display_order: 5
    } : null,
    superPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: superPlanId,
      offer_code: "SUPER_PAID_ANNUAL_AUTO",
      offer_name: "Elite 12-Month Prepaid (Auto-Renew)",
      billing_model: "PREPAID_TERM",
      billing_interval: "ANNUAL",
      term_months: 12,
      renewal_mode: "AUTO",
      price_amount: 777,
      currency_code: currencyCode,
      price_unit: "ACCOUNT",
      price_reference_period: "TERM",
      reference_monthly_price: 69.99,
      discount_percentage: 7.5,
      renewal_price_amount: 777,
      renewal_currency_code: currencyCode,
      renewal_price_policy: "SAME_AS_INITIAL",
      is_online_checkout_allowed: true,
      is_available: true,
      display_order: 6
    } : null,
    superPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: superPlanId,
      offer_code: "SUPER_PAID_ANNUAL_MANUAL",
      offer_name: "Elite 12-Month Prepaid (Manual Renewal)",
      billing_model: "PREPAID_TERM",
      billing_interval: "ANNUAL",
      term_months: 12,
      renewal_mode: "MANUAL",
      price_amount: 777,
      currency_code: currencyCode,
      price_unit: "ACCOUNT",
      price_reference_period: "TERM",
      reference_monthly_price: 69.99,
      discount_percentage: 7.5,
      renewal_price_amount: null,
      renewal_currency_code: null,
      renewal_price_policy: "CURRENT_PUBLISHED_PRICE",
      is_online_checkout_allowed: true,
      is_available: true,
      display_order: 7
    } : null,
    entPlanId ? {
      pricing_version_id: pricingVersionId,
      plan_id: entPlanId,
      offer_code: "ENTERPRISE_PER_SEAT",
      offer_name: "Enterprise Per-Seat Indicative Pricing",
      billing_model: "OFFLINE_CONTRACT",
      billing_interval: "MONTHLY",
      term_months: 24,
      renewal_mode: "NOT_APPLICABLE",
      price_amount: 399,
      currency_code: currencyCode,
      price_unit: "SEAT",
      price_reference_period: "MONTH",
      reference_monthly_price: 399,
      discount_percentage: 0,
      renewal_price_amount: null,
      renewal_currency_code: null,
      renewal_price_policy: "NOT_APPLICABLE",
      is_online_checkout_allowed: false,
      is_available: true,
      display_order: 8
    } : null
  ].filter((row) => Boolean(row && !existingOfferCodes.has(row.offer_code)));
  if (defaultOffers.length > 0) {
    const { error: offErr } = await adminSupabase.from("pms_pricing_offers").insert(defaultOffers);
    if (offErr) {
      throw new Error(`Initializing default pricing offers failed: ${offErr.message}`);
    }
  }
  let addedEnterpriseConfig = false;
  if (!Array.isArray(existingEntConfigs) || existingEntConfigs.length === 0) {
    const { data: entOfferRow } = await adminSupabase.from("pms_pricing_offers").select("id").eq("pricing_version_id", pricingVersionId).eq("offer_code", "ENTERPRISE_PER_SEAT").maybeSingle();
    if (entOfferRow?.id) {
      const { error: entErr } = await adminSupabase.from("pms_enterprise_pricing_configs").insert({
        pricing_version_id: pricingVersionId,
        price_offer_id: String(entOfferRow.id),
        indicative_price_per_seat: 399,
        currency_code: currencyCode,
        reference_period: "MONTH",
        minimum_term_months: 24,
        prepaid_required: true,
        minimum_seats: 5,
        default_seats: 10,
        maximum_display_seats: 250,
        show_calculator: true,
        pricing_disclaimer: `Indicative per-seat rate of 399 ${currencyCode}/seat/month with a minimum 24-month prepaid agreement. Final Enterprise contract pricing and volume terms are agreed offline with RevOS Sales.`,
        contact_sales_label: "Contact Sales",
        contact_sales_route: "/about/contact"
      });
      if (entErr) {
        throw new Error(`Initializing default enterprise config failed: ${entErr.message}`);
      }
      addedEnterpriseConfig = true;
    }
  }
  const catalogSync = await syncMissingCatalogPresentationsForVersion(
    adminSupabase,
    pricingVersionId,
    { ensureDefaultCategories: true }
  );
  return {
    added_plan_configs: defaultPlanConfigs.length,
    added_offers: defaultOffers.length,
    added_enterprise_config: addedEnterpriseConfig,
    added_feature_ids: catalogSync.added_feature_ids,
    added_entitlement_ids: catalogSync.added_entitlement_ids
  };
};
var loadFullVersionBundle = async (adminSupabase, pricingVersionId) => {
  const { data: version, error: versionErr } = await adminSupabase.from("pms_pricing_versions").select("*").eq("id", pricingVersionId).maybeSingle();
  if (versionErr) {
    throw new Error(`Failed loading pricing version: ${versionErr.message}`);
  }
  if (!version) {
    return null;
  }
  const [
    { data: planConfigs },
    { data: offers },
    { data: enterpriseConfigs },
    { data: benefitProfiles },
    { data: featureCategories },
    { data: featurePresentations },
    { data: entitlementPresentations },
    { data: orgCapabilities },
    { data: pageContents },
    { data: reconciliationLogs },
    { data: publications }
  ] = await Promise.all([
    adminSupabase.from("pms_plan_version_configs").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_pricing_offers").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_enterprise_pricing_configs").select("*").eq("pricing_version_id", pricingVersionId),
    adminSupabase.from("pms_plan_benefit_profiles").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_feature_categories").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_plan_feature_presentations").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_plan_entitlement_presentations").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_enterprise_capability_presentations").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_pricing_page_contents").select("*").eq("pricing_version_id", pricingVersionId).order("display_order", { ascending: true }),
    adminSupabase.from("pms_pricing_reconciliation_logs").select("*").eq("pricing_version_id", pricingVersionId).order("created_at", { ascending: false }).limit(10),
    adminSupabase.from("pms_pricing_publications").select("*").eq("pricing_version_id", pricingVersionId).order("published_at", { ascending: false })
  ]);
  return {
    version,
    plan_configs: planConfigs || [],
    offers: offers || [],
    enterprise_config: Array.isArray(enterpriseConfigs) ? enterpriseConfigs[0] || null : null,
    benefit_profiles: benefitProfiles || [],
    feature_categories: featureCategories || [],
    feature_presentations: featurePresentations || [],
    entitlement_presentations: entitlementPresentations || [],
    enterprise_capabilities: orgCapabilities || [],
    page_contents: pageContents || [],
    reconciliation_logs: reconciliationLogs || [],
    publications: publications || []
  };
};
var getPmsAdminOverview = async (adminSupabase, auth, payload = {}) => {
  try {
    const [{ data: plans, error: plansErr }, { data: initialVersions, error: verErr }, { data: activePub }] = await Promise.all([
      adminSupabase.from("pms_account_plans").select("*").order("display_order", { ascending: true }),
      adminSupabase.from("pms_pricing_versions").select("*").order("created_at", { ascending: false }),
      adminSupabase.from("pms_pricing_publications").select("*").eq("publication_status", "ACTIVE").maybeSingle()
    ]);
    if (plansErr || verErr) {
      return errResult(
        "PMS_DATA_RETRIEVAL_FAILED",
        plansErr?.message || verErr?.message || "Failed loading PMS workspace.",
        500
      );
    }
    let versions = initialVersions || [];
    if (versions.length === 0 && payload.auto_seed === true && typeof adminSupabase.rpc === "function") {
      await adminSupabase.rpc("seed_pms_initial_draft", {
        p_actor_user_id: auth.userId,
        p_version_code: "PMS-1.0"
      });
      const { data: seededVersions } = await adminSupabase.from("pms_pricing_versions").select("*").order("created_at", { ascending: false });
      versions = seededVersions || [];
    }
    let selectedVersionId = payload.pricing_version_id ? String(payload.pricing_version_id).trim() : "";
    if (selectedVersionId && !versions.some((v) => v.id === selectedVersionId)) {
      return errResult("PMS_VERSION_NOT_FOUND", "Requested pricing version does not exist.", 404);
    }
    if (!selectedVersionId && versions.length > 0) {
      const preferred = versions.find((v) => v.status === "DRAFT") || versions.find((v) => v.status === "VALIDATED") || versions.find((v) => v.status === "APPROVED") || versions.find((v) => v.status === "PUBLISHED") || versions[0];
      selectedVersionId = String(preferred.id);
    }
    const [selectedBundle, liveEfme, liveUoams] = await Promise.all([
      selectedVersionId ? loadFullVersionBundle(adminSupabase, selectedVersionId) : Promise.resolve(null),
      readLiveEfmeAndCatalog(adminSupabase, {
        hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
      }),
      inspectUoamsCapabilities(adminSupabase, selectedVersionId || null)
    ]);
    return okResult(
      {
        governance_settings: auth.governanceSettings,
        granted_permissions: auth.grantedPermissions,
        account_plans: plans || [],
        versions,
        active_publication: activePub || null,
        selected_version_id: selectedVersionId || null,
        selected_bundle: selectedBundle,
        live_efme: liveEfme,
        live_uoams: liveUoams
      },
      "PMS admin workspace data retrieved."
    );
  } catch (err) {
    return errResult(
      "PMS_DATA_RETRIEVAL_FAILED",
      err?.message || "Failed loading PMS admin workspace.",
      500
    );
  }
};
var seedInitialDraftVersion = async (adminSupabase, auth, payload = {}) => {
  const versionCode = sanitizePlainText(payload.version_code || "PMS-1.0", 64) || "PMS-1.0";
  if (!isValidVersionCode(versionCode)) {
    return errResult("PMS_INVALID_INPUT", "Invalid version_code format.", 400);
  }
  try {
    const { data: seededId, error: rpcErr } = await adminSupabase.rpc("seed_pms_initial_draft", {
      p_actor_user_id: auth.userId,
      p_version_code: versionCode
    });
    if (rpcErr || !seededId) {
      return errResult(
        "PMS_VERSION_CREATION_FAILED",
        rpcErr?.message || "Failed to seed initial PMS draft.",
        500
      );
    }
    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: String(seededId),
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "SEED_INITIAL_DRAFT_RPC",
      entityType: "pms_pricing_versions",
      entityId: String(seededId),
      newValues: { version_code: versionCode },
      strict: true
    });
    if (!audit.ok) {
      return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit logging failed.", 500);
    }
    const bundle = await loadFullVersionBundle(adminSupabase, String(seededId));
    return okResult(bundle, "Initial PMS draft version resolved.", 200);
  } catch (err) {
    return errResult("PMS_VERSION_CREATION_FAILED", err?.message || "Seed operation failed.", 500);
  }
};
var createOrClonePricingVersion = async (adminSupabase, auth, payload) => {
  const versionCode = sanitizePlainText(payload.version_code, 64);
  const versionName = sanitizePlainText(payload.version_name, 160);
  const currencyCode = normalizeCurrencyCode(
    payload.currency_code || auth.governanceSettings.default_currency_code || "USD"
  );
  if (!isValidVersionCode(versionCode)) {
    return errResult(
      "PMS_INVALID_INPUT",
      "version_code must be 2\u201364 characters containing letters, numbers, dots, underscores, or hyphens.",
      400
    );
  }
  if (!versionName) {
    return errResult("PMS_INVALID_INPUT", "version_name is required.", 400);
  }
  if (!currencyCode) {
    return errResult("PMS_INVALID_INPUT", "Unsupported or invalid ISO currency_code.", 400);
  }
  if (payload.effective_from && payload.effective_until) {
    if (new Date(payload.effective_until).getTime() <= new Date(payload.effective_from).getTime()) {
      return errResult(
        "PMS_INVALID_INPUT",
        "effective_until must be later than effective_from.",
        400
      );
    }
  }
  const { data: existingCode } = await adminSupabase.from("pms_pricing_versions").select("id").eq("version_code", versionCode).maybeSingle();
  if (existingCode) {
    return errResult(
      "PMS_VERSION_CODE_CONFLICT",
      `Pricing version code "${versionCode}" already exists.`,
      409
    );
  }
  const cloneSourceId = payload.clone_from_version_id ? String(payload.clone_from_version_id).trim() : null;
  let sourceBundle = null;
  if (cloneSourceId) {
    sourceBundle = await loadFullVersionBundle(adminSupabase, cloneSourceId);
    if (!sourceBundle) {
      return errResult(
        "PMS_INVALID_CLONE_SOURCE",
        "Clone source pricing version could not be found.",
        404
      );
    }
  }
  const { data: insertedVersion, error: createErr } = await adminSupabase.from("pms_pricing_versions").insert({
    version_code: versionCode,
    version_name: versionName,
    status: "DRAFT",
    validation_status: "NOT_RUN",
    reconciliation_status: "PENDING",
    currency_code: currencyCode,
    effective_from: payload.effective_from || null,
    effective_until: payload.effective_until || null,
    change_summary: sanitizeOptionalText(payload.change_summary, 1e3),
    source_version_id: cloneSourceId,
    created_by: auth.userId,
    updated_by: auth.userId,
    revision_number: 1
  }).select("*").maybeSingle();
  if (createErr || !insertedVersion?.id) {
    return errResult(
      "PMS_VERSION_CREATION_FAILED",
      createErr?.message || "Unable to create pricing version.",
      500
    );
  }
  const newVersionId = String(insertedVersion.id);
  try {
    if (sourceBundle) {
      if (sourceBundle.plan_configs.length > 0) {
        const { error } = await adminSupabase.from("pms_plan_version_configs").insert(
          sourceBundle.plan_configs.map((row) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        );
        if (error) throw new Error(`Cloning plan configs failed: ${error.message}`);
      }
      const offerIdMap = /* @__PURE__ */ new Map();
      if (sourceBundle.offers.length > 0) {
        const { data: clonedOffers, error } = await adminSupabase.from("pms_pricing_offers").insert(
          sourceBundle.offers.map((row) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId,
            currency_code: currencyCode,
            renewal_currency_code: row.renewal_currency_code ? currencyCode : null
          }))
        ).select("id, offer_code");
        if (error) throw new Error(`Cloning pricing offers failed: ${error.message}`);
        const byCode = /* @__PURE__ */ new Map();
        for (const co of clonedOffers || []) {
          byCode.set(String(co.offer_code), String(co.id));
        }
        for (const srcOffer of sourceBundle.offers) {
          const mapped = byCode.get(String(srcOffer.offer_code));
          if (mapped) {
            offerIdMap.set(String(srcOffer.id), mapped);
          }
        }
      }
      if (sourceBundle.enterprise_config) {
        const srcEnt = sourceBundle.enterprise_config;
        const mappedOfferId = offerIdMap.get(String(srcEnt.price_offer_id));
        if (!mappedOfferId) {
          throw new Error("Cloning failed: missing cloned ENTERPRISE_PER_SEAT offer FK.");
        }
        const { error } = await adminSupabase.from("pms_enterprise_pricing_configs").insert({
          ...stripTimestampColumnsForClone(srcEnt),
          pricing_version_id: newVersionId,
          price_offer_id: mappedOfferId,
          currency_code: currencyCode
        });
        if (error) throw new Error(`Cloning enterprise config failed: ${error.message}`);
      }
      if (sourceBundle.benefit_profiles.length > 0) {
        const { error } = await adminSupabase.from("pms_plan_benefit_profiles").insert(
          sourceBundle.benefit_profiles.map((row) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        );
        if (error) throw new Error(`Cloning benefit profiles failed: ${error.message}`);
      }
      const categoryIdMap = /* @__PURE__ */ new Map();
      if (sourceBundle.feature_categories.length > 0) {
        const { data: clonedCats, error } = await adminSupabase.from("pms_feature_categories").insert(
          sourceBundle.feature_categories.map((row) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        ).select("id, category_code");
        if (error) throw new Error(`Cloning feature categories failed: ${error.message}`);
        const byCode = /* @__PURE__ */ new Map();
        for (const cat of clonedCats || []) {
          byCode.set(String(cat.category_code), String(cat.id));
        }
        for (const srcCat of sourceBundle.feature_categories) {
          const mapped = byCode.get(String(srcCat.category_code));
          if (mapped) categoryIdMap.set(String(srcCat.id), mapped);
        }
      }
      if (sourceBundle.feature_presentations.length > 0) {
        const { error } = await adminSupabase.from("pms_plan_feature_presentations").insert(
          sourceBundle.feature_presentations.map((row) => {
            const mappedCat = categoryIdMap.get(String(row.category_id));
            if (!mappedCat) {
              throw new Error(`Cloning failed: missing category mapping for feature ${row.feature_id}.`);
            }
            const isInternalAdmin = row.feature_id === "PA-001" || row.feature_id === "PA-002";
            return {
              ...stripTimestampColumnsForClone(row),
              pricing_version_id: newVersionId,
              category_id: mappedCat,
              is_customer_facing: isInternalAdmin ? false : row.is_customer_facing,
              is_visible: isInternalAdmin ? false : row.is_visible
            };
          })
        );
        if (error) throw new Error(`Cloning feature presentations failed: ${error.message}`);
      }
      if (sourceBundle.entitlement_presentations.length > 0) {
        const { error } = await adminSupabase.from("pms_plan_entitlement_presentations").insert(
          sourceBundle.entitlement_presentations.map((row) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId,
            category_id: row.category_id ? categoryIdMap.get(String(row.category_id)) ?? null : null
          }))
        );
        if (error) throw new Error(`Cloning entitlement presentations failed: ${error.message}`);
      }
      if (sourceBundle.enterprise_capabilities.length > 0) {
        const { error } = await adminSupabase.from("pms_enterprise_capability_presentations").insert(
          sourceBundle.enterprise_capabilities.map((row) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        );
        if (error) throw new Error(`Cloning enterprise capabilities failed: ${error.message}`);
      }
      if (sourceBundle.page_contents.length > 0) {
        const { error } = await adminSupabase.from("pms_pricing_page_contents").insert(
          sourceBundle.page_contents.map((row) => ({
            ...stripTimestampColumnsForClone(row),
            pricing_version_id: newVersionId
          }))
        );
        if (error) throw new Error(`Cloning page contents failed: ${error.message}`);
      }
    } else {
      await initializeDraftScaffoldRows(adminSupabase, newVersionId, currencyCode);
    }
    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: newVersionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: cloneSourceId ? "CLONE_VERSION" : "CREATE_VERSION",
      entityType: "pms_pricing_versions",
      entityId: newVersionId,
      newValues: {
        version_code: versionCode,
        version_name: versionName,
        currency_code: currencyCode,
        source_version_id: cloneSourceId
      },
      strict: true
    });
    if (!audit.ok) {
      throw new Error(`Mandatory audit persistence failed: ${audit.error}`);
    }
    const fullBundle = await loadFullVersionBundle(adminSupabase, newVersionId);
    return okResult(
      fullBundle,
      cloneSourceId ? `Draft pricing version "${versionCode}" cloned successfully.` : `Draft pricing version "${versionCode}" created successfully.`,
      201
    );
  } catch (err) {
    try {
      await adminSupabase.from("pms_pricing_versions").delete().eq("id", newVersionId);
    } catch {
    }
    await recordPmsAuditEvent(adminSupabase, {
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: cloneSourceId ? "CLONE_VERSION" : "CREATE_VERSION",
      entityType: "pms_pricing_versions",
      entityId: newVersionId,
      result: "FAILED",
      reason: err?.message || "Version creation/cloning failed."
    });
    return errResult(
      "PMS_VERSION_CREATION_FAILED",
      err?.message || "Failed creating or cloning pricing version.",
      500
    );
  }
};
var deleteDraftPricingVersion = async (adminSupabase, auth, payload) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  }
  const { data: version, error: fetchErr } = await adminSupabase.from("pms_pricing_versions").select("id, version_code, version_name, status").eq("id", versionId).maybeSingle();
  if (fetchErr) {
    return errResult("PMS_DATA_RETRIEVAL_FAILED", fetchErr.message, 500);
  }
  if (!version) {
    return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  }
  if (!["DRAFT", "SUPERSEDED"].includes(String(version.status))) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Only DRAFT or SUPERSEDED versions can be deleted (current status: ${version.status}).`,
      409
    );
  }
  const isSuperseded = version.status === "SUPERSEDED";
  if (isSuperseded) {
    const { data: activePubs, error: pubCheckErr } = await adminSupabase.from("pms_pricing_publications").select("id, publication_status").eq("pricing_version_id", versionId);
    if (pubCheckErr) {
      return errResult("PMS_DATA_RETRIEVAL_FAILED", pubCheckErr.message, 500);
    }
    const pubs = Array.isArray(activePubs) ? activePubs : [];
    if (pubs.some((p) => p.publication_status === "ACTIVE")) {
      return errResult(
        "PMS_VERSION_IMMUTABLE",
        `Pricing version "${version.version_code}" is still referenced by an ACTIVE publication and cannot be deleted.`,
        409
      );
    }
    if (pubs.length > 0) {
      const { error: pubDelErr } = await adminSupabase.from("pms_pricing_publications").delete().eq("pricing_version_id", versionId).neq("publication_status", "ACTIVE");
      if (pubDelErr) {
        return errResult("PMS_VERSION_IMMUTABLE", pubDelErr.message, 409);
      }
    }
  }
  const { error: delErr } = await adminSupabase.from("pms_pricing_versions").delete().eq("id", versionId).in("status", ["DRAFT", "SUPERSEDED"]);
  if (delErr) {
    return errResult("PMS_VERSION_IMMUTABLE", delErr.message, 409);
  }
  await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: null,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: isSuperseded ? "DELETE_SUPERSEDED_VERSION" : "DELETE_DRAFT_VERSION",
    entityType: "pms_pricing_versions",
    entityId: versionId,
    oldValues: {
      version_code: version.version_code,
      version_name: version.version_name,
      status: version.status
    },
    reason: isSuperseded ? "Hard deleted superseded pricing version via PMS Console." : "Deleted draft pricing version via PMS Console."
  });
  return okResult(
    { deleted_version_id: versionId, deleted_status: version.status },
    isSuperseded ? `Superseded version "${version.version_code}" permanently deleted.` : `Draft version "${version.version_code}" deleted.`
  );
};
var updateDraftVersionMetadata = async (adminSupabase, auth, payload) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  }
  const { data: version, error: fetchErr } = await adminSupabase.from("pms_pricing_versions").select("*").eq("id", versionId).maybeSingle();
  if (fetchErr) return errResult("PMS_DATA_RETRIEVAL_FAILED", fetchErr.message, 500);
  if (!version) return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  if (LOCKED_VERSION_STATUSES.has(String(version.status)) || !EDITABLE_VERSION_STATUSES.has(String(version.status))) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Pricing version "${version.version_code}" in status "${version.status}" is locked and cannot be edited. Clone a new DRAFT version instead.`,
      409
    );
  }
  const ccCheck = checkOptimisticConcurrency({
    expectedRevisionNumber: payload.expected_revision_number,
    expectedUpdatedAt: payload.expected_updated_at,
    actualRevisionNumber: Number(version.revision_number ?? 1),
    actualUpdatedAt: String(version.updated_at || "")
  });
  if (!ccCheck.ok) {
    return errResult("PMS_CONCURRENT_MODIFICATION", ccCheck.error || "Concurrent modification.", 409);
  }
  const updates = {
    updated_by: auth.userId
  };
  if (payload.version_name !== void 0) {
    const cleanName = sanitizePlainText(payload.version_name, 160);
    if (!cleanName) return errResult("PMS_INVALID_INPUT", "version_name cannot be empty.", 400);
    updates.version_name = cleanName;
  }
  if (payload.currency_code !== void 0) {
    const cur = normalizeCurrencyCode(payload.currency_code);
    if (!cur) return errResult("PMS_INVALID_INPUT", "Invalid currency_code.", 400);
    updates.currency_code = cur;
  }
  if (payload.effective_from !== void 0) updates.effective_from = payload.effective_from;
  if (payload.effective_until !== void 0) updates.effective_until = payload.effective_until;
  if (payload.change_summary !== void 0) {
    updates.change_summary = sanitizeOptionalText(payload.change_summary, 1e3);
  }
  const effFrom = updates.effective_from !== void 0 ? updates.effective_from : version.effective_from;
  const effUntil = updates.effective_until !== void 0 ? updates.effective_until : version.effective_until;
  if (effFrom && effUntil && new Date(String(effUntil)).getTime() <= new Date(String(effFrom)).getTime()) {
    return errResult("PMS_INVALID_INPUT", "effective_until must be later than effective_from.", 400);
  }
  if (version.status === "VALIDATED" || version.validation_status === "PASSED") {
    updates.status = "DRAFT";
    updates.validation_status = "STALE";
  }
  const { data: updated, error: updErr } = await adminSupabase.from("pms_pricing_versions").update(updates).eq("id", versionId).select("*").maybeSingle();
  if (updErr || !updated) {
    return errResult("PMS_INTERNAL_ERROR", updErr?.message || "Failed updating version metadata.", 500);
  }
  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "UPDATE_VERSION_METADATA",
    entityType: "pms_pricing_versions",
    entityId: versionId,
    oldValues: {
      version_name: version.version_name,
      currency_code: version.currency_code,
      effective_from: version.effective_from,
      effective_until: version.effective_until,
      change_summary: version.change_summary
    },
    newValues: updates,
    strict: true
  });
  if (!audit.ok) {
    return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit recording failed.", 500);
  }
  return okResult(updated, "Pricing version metadata updated.");
};
var mutateDraftConfiguration = async (adminSupabase, auth, payload) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  const entityType = String(payload.entity_type || "").trim().toUpperCase();
  const operation = String(payload.operation || "UPDATE").trim().toUpperCase();
  const data = payload.data || {};
  if (!versionId) return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  if (!["CREATE", "UPDATE", "DELETE"].includes(operation)) {
    return errResult("PMS_INVALID_INPUT", "operation must be CREATE, UPDATE, or DELETE.", 400);
  }
  const { data: version, error: verErr } = await adminSupabase.from("pms_pricing_versions").select("*").eq("id", versionId).maybeSingle();
  if (verErr) return errResult("PMS_DATA_RETRIEVAL_FAILED", verErr.message, 500);
  if (!version) return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  if (LOCKED_VERSION_STATUSES.has(String(version.status)) || !EDITABLE_VERSION_STATUSES.has(String(version.status))) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Pricing version "${version.version_code}" is locked (${version.status}). Clone a new DRAFT version to make changes.`,
      409
    );
  }
  if (payload.expected_revision_number !== void 0 && payload.expected_revision_number !== null && Number(payload.expected_revision_number) !== Number(version.revision_number)) {
    return errResult(
      "PMS_CONCURRENT_MODIFICATION",
      `Concurrent modification detected (expected rev ${payload.expected_revision_number}, current rev ${version.revision_number}). Please refresh.`,
      409
    );
  }
  const targetId = payload.entity_id ? String(payload.entity_id).trim() : data.id ? String(data.id).trim() : "";
  let oldValues = null;
  let newValues = null;
  let resultRow = null;
  switch (entityType) {
    case "PLAN_PRESENTATION": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id is required for PLAN_PRESENTATION.", 400);
      const { data: existing } = await adminSupabase.from("pms_plan_version_configs").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Plan configuration record not found in this version.", 404);
      const { data: planRow } = await adminSupabase.from("pms_account_plans").select("plan_code").eq("id", existing.plan_id).maybeSingle();
      if (data.cta_route !== void 0 && !isSafeCtaRoute(data.cta_route)) {
        return errResult("PMS_INVALID_INPUT", "Unsafe CTA route supplied.", 400);
      }
      if (planRow?.plan_code === "FREE" && data.validity_days !== void 0) {
        const nextDays = Number(data.validity_days);
        if (!Number.isFinite(nextDays) || nextDays < 1) {
          return errResult("PMS_INVALID_INPUT", "Free plan validity_days must be at least 1 day.", 400);
        }
        const { data: liveEntRow } = await adminSupabase.from("role_entitlement_matrix").select("period_mode, period_days").eq("role", "free_user").eq("entitlement_id", "ENT-010").maybeSingle();
        if (liveEntRow?.period_mode === "fixed_days" && liveEntRow?.period_days !== null && liveEntRow?.period_days !== void 0 && Number.isFinite(Number(liveEntRow.period_days)) && Math.round(nextDays) !== Math.round(Number(liveEntRow.period_days))) {
          return errResult(
            "PMS_INVALID_INPUT",
            `Free plan validity_days must match live EFME ENT-010 (${Math.round(Number(liveEntRow.period_days))} days).`,
            400
          );
        }
      }
      const patch = {};
      if (data.display_name !== void 0) {
        const clean = sanitizePlainText(data.display_name, 120);
        if (!clean) return errResult("PMS_INVALID_INPUT", "display_name cannot be empty.", 400);
        patch.display_name = clean;
      }
      if (data.short_description !== void 0) patch.short_description = sanitizeOptionalText(data.short_description, 500);
      if (data.long_description !== void 0) patch.long_description = sanitizeOptionalText(data.long_description, 2e3);
      if (data.target_customer_description !== void 0) {
        patch.target_customer_description = sanitizeOptionalText(data.target_customer_description, 500);
      }
      if (data.value_proposition !== void 0) patch.value_proposition = sanitizeOptionalText(data.value_proposition, 600);
      if (data.display_badge !== void 0) patch.display_badge = sanitizeOptionalText(data.display_badge, 80);
      if (data.highlighted !== void 0) patch.highlighted = Boolean(data.highlighted);
      if (data.display_order !== void 0) patch.display_order = Math.max(1, Number(data.display_order));
      if (data.validity_days !== void 0) {
        patch.validity_days = data.validity_days === null ? null : Math.max(1, Number(data.validity_days));
      }
      if (data.cta_label !== void 0) patch.cta_label = sanitizePlainText(data.cta_label, 80) || "Get Started";
      if (data.cta_route !== void 0) patch.cta_route = String(data.cta_route ?? "").trim();
      if (data.is_visible !== void 0) patch.is_visible = Boolean(data.is_visible);
      const { data: updated, error } = await adminSupabase.from("pms_plan_version_configs").update(patch).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Plan update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    case "PRICE_OFFER": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id is required for PRICE_OFFER.", 400);
      const { data: existing } = await adminSupabase.from("pms_pricing_offers").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Pricing offer not found in this version.", 404);
      const merged = {
        ...existing,
        ...data,
        offer_code: existing.offer_code,
        // Immutable offer key
        billing_model: data.billing_model ?? existing.billing_model,
        billing_interval: data.billing_interval ?? existing.billing_interval,
        term_months: data.term_months !== void 0 ? data.term_months : existing.term_months,
        renewal_mode: data.renewal_mode ?? existing.renewal_mode,
        price_amount: data.price_amount !== void 0 ? Number(data.price_amount) : Number(existing.price_amount),
        currency_code: data.currency_code ?? existing.currency_code ?? version.currency_code,
        price_unit: data.price_unit ?? existing.price_unit,
        price_reference_period: data.price_reference_period ?? existing.price_reference_period,
        reference_monthly_price: data.reference_monthly_price !== void 0 ? data.reference_monthly_price === null ? null : Number(data.reference_monthly_price) : existing.reference_monthly_price !== null ? Number(existing.reference_monthly_price) : null,
        discount_percentage: data.discount_percentage !== void 0 ? Number(data.discount_percentage) : Number(existing.discount_percentage ?? 0),
        renewal_price_amount: data.renewal_price_amount !== void 0 ? data.renewal_price_amount === null ? null : Number(data.renewal_price_amount) : existing.renewal_price_amount !== null ? Number(existing.renewal_price_amount) : null,
        renewal_price_policy: data.renewal_price_policy ?? existing.renewal_price_policy,
        is_online_checkout_allowed: data.is_online_checkout_allowed !== void 0 ? Boolean(data.is_online_checkout_allowed) : Boolean(existing.is_online_checkout_allowed)
      };
      if (merged.billing_model === "PREPAID_TERM" && (merged.reference_monthly_price === null || merged.reference_monthly_price === void 0)) {
        const monthlyCode = existing.offer_code.startsWith("SUPER_PAID_") ? "SUPER_PAID_MONTHLY" : "PAID_MONTHLY";
        const { data: monthlyRow } = await adminSupabase.from("pms_pricing_offers").select("price_amount, reference_monthly_price").eq("pricing_version_id", versionId).eq("offer_code", monthlyCode).maybeSingle();
        if (monthlyRow) {
          const baselineList = monthlyRow.reference_monthly_price !== null && monthlyRow.reference_monthly_price !== void 0 && Number(monthlyRow.reference_monthly_price) > 0 ? Number(monthlyRow.reference_monthly_price) : Number(monthlyRow.price_amount);
          merged.reference_monthly_price = baselineList;
        }
      }
      if (merged.billing_model === "SUBSCRIPTION" && Number(merged.discount_percentage ?? 0) === 0 && (data.reference_monthly_price === void 0 || data.reference_monthly_price === null)) {
        merged.reference_monthly_price = Number(merged.price_amount);
      }
      const ruleCheck = validateOfferCommercialRules(merged);
      if (!ruleCheck.valid) {
        return errResult("PMS_VALIDATION_FAILED", ruleCheck.error || "Invalid commercial offer rules.", 400);
      }
      const patch = {
        offer_name: sanitizePlainText(merged.offer_name, 160) || existing.offer_name,
        price_amount: ruleCheck.normalizedPrice,
        currency_code: merged.currency_code,
        price_reference_period: merged.price_reference_period,
        reference_monthly_price: merged.reference_monthly_price,
        discount_percentage: ruleCheck.normalizedDiscount ?? 0,
        renewal_price_amount: ruleCheck.normalizedRenewalPrice ?? null,
        renewal_currency_code: ruleCheck.normalizedRenewalPrice !== null && ruleCheck.normalizedRenewalPrice !== void 0 ? merged.currency_code : null,
        renewal_price_policy: merged.renewal_price_policy,
        is_available: data.is_available !== void 0 ? Boolean(data.is_available) : existing.is_available,
        commercial_notes: data.commercial_notes !== void 0 ? sanitizeOptionalText(data.commercial_notes, 1e3) : existing.commercial_notes
      };
      const { data: updated, error } = await adminSupabase.from("pms_pricing_offers").update(patch).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Offer update failed.", 400);
      if (existing.offer_code === "ENTERPRISE_PER_SEAT") {
        await adminSupabase.from("pms_enterprise_pricing_configs").update({
          indicative_price_per_seat: ruleCheck.normalizedPrice,
          currency_code: merged.currency_code
        }).eq("pricing_version_id", versionId).eq("price_offer_id", targetId);
      }
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    case "ENTERPRISE_PRICING": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id is required for ENTERPRISE_PRICING.", 400);
      const { data: existing } = await adminSupabase.from("pms_enterprise_pricing_configs").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Enterprise config not found in this version.", 404);
      if (data.contact_sales_route !== void 0 && !isSafeCtaRoute(data.contact_sales_route)) {
        return errResult("PMS_INVALID_INPUT", "Unsafe contact_sales_route URL.", 400);
      }
      const nextCurrency = data.currency_code ? normalizeCurrencyCode(data.currency_code) : existing.currency_code;
      if (!nextCurrency) return errResult("PMS_INVALID_INPUT", "Invalid currency_code.", 400);
      const nextPrice = data.indicative_price_per_seat !== void 0 ? Number(data.indicative_price_per_seat) : Number(existing.indicative_price_per_seat);
      if (!Number.isFinite(nextPrice) || nextPrice < 0) {
        return errResult("PMS_INVALID_INPUT", "indicative_price_per_seat must be non-negative.", 400);
      }
      const nextPeriod = data.reference_period ?? existing.reference_period;
      if (nextPeriod !== "MONTH" && nextPeriod !== "YEAR") {
        return errResult("PMS_INVALID_INPUT", "reference_period must be MONTH or YEAR.", 400);
      }
      const nextMinSeats = data.minimum_seats !== void 0 ? Math.max(1, Number(data.minimum_seats)) : existing.minimum_seats;
      const nextDefaultSeats = data.default_seats !== void 0 ? Math.max(1, Number(data.default_seats)) : existing.default_seats;
      const nextMaxSeats = data.maximum_display_seats !== void 0 ? data.maximum_display_seats === null ? null : Math.max(1, Number(data.maximum_display_seats)) : existing.maximum_display_seats;
      if (nextDefaultSeats < nextMinSeats || nextMaxSeats !== null && nextDefaultSeats > nextMaxSeats) {
        return errResult(
          "PMS_VALIDATION_FAILED",
          "Seat calculator bounds must satisfy minimum_seats <= default_seats <= maximum_display_seats.",
          400
        );
      }
      const nextMinMonths = data.minimum_term_months !== void 0 ? Math.max(1, Number(data.minimum_term_months)) : existing.minimum_term_months;
      const patch = {
        indicative_price_per_seat: Number(nextPrice.toFixed(2)),
        currency_code: nextCurrency,
        reference_period: nextPeriod,
        minimum_term_months: nextMinMonths,
        prepaid_required: data.prepaid_required !== void 0 ? Boolean(data.prepaid_required) : existing.prepaid_required,
        minimum_seats: nextMinSeats,
        default_seats: nextDefaultSeats,
        maximum_display_seats: nextMaxSeats,
        show_calculator: data.show_calculator !== void 0 ? Boolean(data.show_calculator) : existing.show_calculator,
        pricing_disclaimer: data.pricing_disclaimer !== void 0 ? sanitizeOptionalText(data.pricing_disclaimer, 1e3) : existing.pricing_disclaimer,
        contact_sales_label: data.contact_sales_label !== void 0 ? sanitizePlainText(data.contact_sales_label, 120) || "Contact Sales" : existing.contact_sales_label,
        contact_sales_route: data.contact_sales_route !== void 0 ? String(data.contact_sales_route || "/about/contact").trim() : existing.contact_sales_route
      };
      const { data: updated, error } = await adminSupabase.from("pms_enterprise_pricing_configs").update(patch).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Enterprise config update failed.", 400);
      await adminSupabase.from("pms_pricing_offers").update({
        price_amount: Number(nextPrice.toFixed(2)),
        currency_code: nextCurrency,
        price_reference_period: nextPeriod,
        term_months: nextMinMonths
      }).eq("id", existing.price_offer_id).eq("pricing_version_id", versionId);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    case "BENEFIT_PROFILE": {
      if (operation === "DELETE") {
        if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
        const { data: existing2 } = await adminSupabase.from("pms_plan_benefit_profiles").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
        if (!existing2) return errResult("PMS_INVALID_INPUT", "Benefit record not found.", 404);
        await adminSupabase.from("pms_plan_benefit_profiles").delete().eq("id", targetId).eq("pricing_version_id", versionId);
        oldValues = existing2;
        resultRow = { deleted_id: targetId };
        break;
      }
      const ALLOWED_BENEFIT_CATEGORIES = /* @__PURE__ */ new Set([
        "CORE_CAPABILITY",
        "ADVANCED_CAPABILITY",
        "AI_INTELLIGENCE",
        "USAGE_ALLOWANCE",
        "ORGANIZATIONAL_CAPABILITY",
        "SERVICE_AND_SUPPORT",
        "ACCOUNT_VALIDITY"
      ]);
      const ALLOWED_BENEFIT_SOURCES = /* @__PURE__ */ new Set(["EFME", "UOAMS", "FEATURE_CATALOG", "PMS"]);
      if (operation === "CREATE") {
        const benefitCategory = String(data.benefit_category || "CORE_CAPABILITY").trim();
        if (!ALLOWED_BENEFIT_CATEGORIES.has(benefitCategory)) {
          return errResult(
            "PMS_INVALID_INPUT",
            `Invalid benefit_category "${benefitCategory}". Allowed values: ${Array.from(ALLOWED_BENEFIT_CATEGORIES).join(", ")}.`,
            400
          );
        }
        const sourceSystem = String(data.source_system || "EFME").trim();
        if (!ALLOWED_BENEFIT_SOURCES.has(sourceSystem)) {
          return errResult(
            "PMS_INVALID_INPUT",
            `Invalid source_system "${sourceSystem}". Allowed values: ${Array.from(ALLOWED_BENEFIT_SOURCES).join(", ")}.`,
            400
          );
        }
        const benefitCode = sanitizePlainText(data.benefit_code, 80).toUpperCase();
        const benefitTitle = sanitizePlainText(data.benefit_title, 160);
        const benefitDesc = sanitizePlainText(data.benefit_description, 1e3);
        if (!data.plan_id || !benefitCode || !benefitTitle || !benefitDesc) {
          return errResult("PMS_INVALID_INPUT", "plan_id, benefit_code, benefit_title, and benefit_description are required.", 400);
        }
        const { data: inserted, error: error2 } = await adminSupabase.from("pms_plan_benefit_profiles").insert({
          pricing_version_id: versionId,
          plan_id: data.plan_id,
          benefit_code: benefitCode,
          benefit_title: benefitTitle,
          benefit_description: benefitDesc,
          benefit_category: benefitCategory,
          source_system: sourceSystem,
          source_reference: sanitizeOptionalText(data.source_reference, 240),
          display_order: Math.max(1, Number(data.display_order ?? 1)),
          is_visible: data.is_visible !== false
        }).select("*").maybeSingle();
        if (error2 || !inserted) {
          const isDup = String(error2?.message || "").includes("uq_pms_plan_benefit_code") || error2?.code === "23505";
          return errResult(
            "PMS_INVALID_INPUT",
            isDup ? `A benefit bullet with code "${benefitCode}" already exists for this plan in this version.` : error2?.message || "Benefit creation failed.",
            isDup ? 409 : 400
          );
        }
        newValues = inserted;
        resultRow = inserted;
        break;
      }
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase.from("pms_plan_benefit_profiles").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Benefit record not found.", 404);
      if (data.benefit_category !== void 0 && !ALLOWED_BENEFIT_CATEGORIES.has(String(data.benefit_category))) {
        return errResult(
          "PMS_INVALID_INPUT",
          `Invalid benefit_category "${data.benefit_category}". Allowed values: ${Array.from(ALLOWED_BENEFIT_CATEGORIES).join(", ")}.`,
          400
        );
      }
      if (data.source_system !== void 0 && !ALLOWED_BENEFIT_SOURCES.has(String(data.source_system))) {
        return errResult(
          "PMS_INVALID_INPUT",
          `Invalid source_system "${data.source_system}". Allowed values: ${Array.from(ALLOWED_BENEFIT_SOURCES).join(", ")}.`,
          400
        );
      }
      const { data: updated, error } = await adminSupabase.from("pms_plan_benefit_profiles").update({
        ...data.benefit_title !== void 0 ? { benefit_title: sanitizePlainText(data.benefit_title, 160) } : {},
        ...data.benefit_description !== void 0 ? { benefit_description: sanitizePlainText(data.benefit_description, 1e3) } : {},
        ...data.benefit_category !== void 0 ? { benefit_category: data.benefit_category } : {},
        ...data.source_system !== void 0 ? { source_system: data.source_system } : {},
        ...data.source_reference !== void 0 ? { source_reference: sanitizeOptionalText(data.source_reference, 240) } : {},
        ...data.display_order !== void 0 ? { display_order: Math.max(1, Number(data.display_order)) } : {},
        ...data.is_visible !== void 0 ? { is_visible: Boolean(data.is_visible) } : {}
      }).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Benefit update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    case "FEATURE_CATEGORY": {
      if (operation === "DELETE") {
        if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
        const { data: existing2 } = await adminSupabase.from("pms_feature_categories").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
        if (!existing2) return errResult("PMS_INVALID_INPUT", "Category not found.", 404);
        const { error: error2 } = await adminSupabase.from("pms_feature_categories").delete().eq("id", targetId).eq("pricing_version_id", versionId);
        if (error2) return errResult("PMS_INVALID_INPUT", error2.message, 400);
        oldValues = existing2;
        resultRow = { deleted_id: targetId };
        break;
      }
      if (operation === "CREATE") {
        const { data: inserted, error: error2 } = await adminSupabase.from("pms_feature_categories").insert({
          pricing_version_id: versionId,
          category_code: sanitizePlainText(data.category_code, 64),
          category_name: sanitizePlainText(data.category_name, 160),
          category_description: sanitizeOptionalText(data.category_description, 500),
          display_order: Math.max(1, Number(data.display_order ?? 1)),
          is_visible: data.is_visible !== false
        }).select("*").maybeSingle();
        if (error2 || !inserted) return errResult("PMS_INVALID_INPUT", error2?.message || "Category creation failed.", 400);
        newValues = inserted;
        resultRow = inserted;
        break;
      }
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase.from("pms_feature_categories").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Category not found.", 404);
      const { data: updated, error } = await adminSupabase.from("pms_feature_categories").update({
        ...data.category_name !== void 0 ? { category_name: sanitizePlainText(data.category_name, 160) } : {},
        ...data.category_description !== void 0 ? { category_description: sanitizeOptionalText(data.category_description, 500) } : {},
        ...data.display_order !== void 0 ? { display_order: Math.max(1, Number(data.display_order)) } : {},
        ...data.is_visible !== void 0 ? { is_visible: Boolean(data.is_visible) } : {}
      }).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Category update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    case "FEATURE_PRESENTATION": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase.from("pms_plan_feature_presentations").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Feature presentation not found.", 404);
      if ((existing.feature_id === "PA-001" || existing.feature_id === "PA-002") && (data.is_customer_facing === true || data.is_visible === true)) {
        return errResult(
          "PMS_VALIDATION_FAILED",
          `Internal administrative feature "${existing.feature_id}" cannot be exposed on public pricing.`,
          400
        );
      }
      const { data: updated, error } = await adminSupabase.from("pms_plan_feature_presentations").update({
        ...data.category_id !== void 0 ? { category_id: data.category_id } : {},
        ...data.display_name !== void 0 ? { display_name: sanitizePlainText(data.display_name, 160) } : {},
        ...data.short_description !== void 0 ? { short_description: sanitizeOptionalText(data.short_description, 500) } : {},
        ...data.detailed_description !== void 0 ? { detailed_description: sanitizeOptionalText(data.detailed_description, 2e3) } : {},
        ...data.display_order !== void 0 ? { display_order: Math.max(1, Number(data.display_order)) } : {},
        ...data.is_customer_facing !== void 0 ? { is_customer_facing: Boolean(data.is_customer_facing) } : {},
        ...data.is_visible !== void 0 ? { is_visible: Boolean(data.is_visible) } : {}
      }).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Feature presentation update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    case "ENTITLEMENT_PRESENTATION": {
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase.from("pms_plan_entitlement_presentations").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Entitlement presentation not found.", 404);
      const nextInternal = data.is_internal_only !== void 0 ? Boolean(data.is_internal_only) : Boolean(existing.is_internal_only);
      const nextVisible = data.is_visible !== void 0 ? Boolean(data.is_visible) : Boolean(existing.is_visible);
      if (nextInternal && nextVisible) {
        return errResult(
          "PMS_VALIDATION_FAILED",
          `Internal rate-limit entitlement "${existing.entitlement_id}" cannot be marked publicly visible while flagged internal-only.`,
          400
        );
      }
      const { data: updated, error } = await adminSupabase.from("pms_plan_entitlement_presentations").update({
        ...data.category_id !== void 0 ? { category_id: data.category_id || null } : {},
        ...data.display_name !== void 0 ? { display_name: sanitizePlainText(data.display_name, 160) } : {},
        ...data.short_description !== void 0 ? { short_description: sanitizeOptionalText(data.short_description, 500) } : {},
        ...data.unit_display_label !== void 0 ? { unit_display_label: sanitizeOptionalText(data.unit_display_label, 100) } : {},
        ...data.period_label !== void 0 ? { period_label: sanitizeOptionalText(data.period_label, 100) } : {},
        ...data.enterprise_scaling_note !== void 0 ? { enterprise_scaling_note: sanitizeOptionalText(data.enterprise_scaling_note, 300) } : {},
        ...data.display_order !== void 0 ? { display_order: Math.max(1, Number(data.display_order)) } : {},
        is_internal_only: nextInternal,
        is_visible: nextVisible
      }).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Entitlement presentation update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    case "ORG_CAPABILITY": {
      if (operation === "DELETE") {
        if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
        const { data: existing2 } = await adminSupabase.from("pms_enterprise_capability_presentations").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
        if (!existing2) return errResult("PMS_INVALID_INPUT", "Organizational capability not found.", 404);
        await adminSupabase.from("pms_enterprise_capability_presentations").delete().eq("id", targetId).eq("pricing_version_id", versionId);
        oldValues = existing2;
        resultRow = { deleted_id: targetId };
        break;
      }
      const ALLOWED_CAP_STATUSES = /* @__PURE__ */ new Set([
        "NOT_VERIFIED",
        "IN_DEVELOPMENT",
        "IMPLEMENTED",
        "VERIFIED",
        "DEPRECATED"
      ]);
      if (operation === "CREATE") {
        const implStatus = String(data.implementation_status || "NOT_VERIFIED").trim();
        if (!ALLOWED_CAP_STATUSES.has(implStatus)) {
          return errResult(
            "PMS_INVALID_INPUT",
            `Invalid implementation_status "${implStatus}". Allowed values: ${Array.from(ALLOWED_CAP_STATUSES).join(", ")}.`,
            400
          );
        }
        const srcVerified = Boolean(data.source_verified);
        const visible = Boolean(data.is_visible);
        if (visible && (implStatus !== "VERIFIED" || !srcVerified)) {
          return errResult(
            "PMS_VALIDATION_FAILED",
            "Unverified UOAMS capabilities cannot be marked visible on public pricing.",
            400
          );
        }
        const capCode = sanitizePlainText(data.capability_code, 80).toUpperCase();
        const capName = sanitizePlainText(data.capability_name, 160);
        const uoamsRef = sanitizePlainText(data.uoams_reference || "organizations", 200);
        if (!data.plan_id || !capCode || !capName) {
          return errResult("PMS_INVALID_INPUT", "plan_id, capability_code, and capability_name are required.", 400);
        }
        const { data: inserted, error: error2 } = await adminSupabase.from("pms_enterprise_capability_presentations").insert({
          pricing_version_id: versionId,
          plan_id: data.plan_id,
          capability_code: capCode,
          capability_name: capName,
          capability_description: sanitizeOptionalText(data.capability_description, 1e3),
          uoams_reference: uoamsRef,
          implementation_status: implStatus,
          source_verified: srcVerified,
          verified_by: srcVerified ? auth.userId : null,
          verified_at: srcVerified ? (/* @__PURE__ */ new Date()).toISOString() : null,
          display_order: Math.max(1, Number(data.display_order ?? 1)),
          is_visible: visible
        }).select("*").maybeSingle();
        if (error2 || !inserted) {
          const isDup = String(error2?.message || "").includes("uq_pms_enterprise_cap_code") || error2?.code === "23505";
          return errResult(
            "PMS_INVALID_INPUT",
            isDup ? `An organizational capability with code "${capCode}" already exists in this version.` : error2?.message || "Org capability creation failed.",
            isDup ? 409 : 400
          );
        }
        newValues = inserted;
        resultRow = inserted;
        break;
      }
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase.from("pms_enterprise_capability_presentations").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Organizational capability not found.", 404);
      const nextStatus = String(data.implementation_status ?? existing.implementation_status).trim();
      if (!ALLOWED_CAP_STATUSES.has(nextStatus)) {
        return errResult(
          "PMS_INVALID_INPUT",
          `Invalid implementation_status "${nextStatus}". Allowed values: ${Array.from(ALLOWED_CAP_STATUSES).join(", ")}.`,
          400
        );
      }
      const nextVerified = data.source_verified !== void 0 ? Boolean(data.source_verified) : Boolean(existing.source_verified);
      const nextVisible = data.is_visible !== void 0 ? Boolean(data.is_visible) : Boolean(existing.is_visible);
      if (nextVisible && (nextStatus !== "VERIFIED" || !nextVerified)) {
        return errResult(
          "PMS_VALIDATION_FAILED",
          "Only VERIFIED and source-confirmed UOAMS capabilities may be marked visible.",
          400
        );
      }
      const { data: updated, error } = await adminSupabase.from("pms_enterprise_capability_presentations").update({
        ...data.capability_name !== void 0 ? { capability_name: sanitizePlainText(data.capability_name, 160) } : {},
        ...data.capability_description !== void 0 ? { capability_description: sanitizeOptionalText(data.capability_description, 1e3) } : {},
        ...data.uoams_reference !== void 0 ? { uoams_reference: sanitizePlainText(data.uoams_reference, 200) } : {},
        implementation_status: nextStatus,
        source_verified: nextVerified,
        verified_by: nextVerified ? existing.verified_by || auth.userId : null,
        verified_at: nextVerified ? existing.verified_at || (/* @__PURE__ */ new Date()).toISOString() : null,
        ...data.display_order !== void 0 ? { display_order: Math.max(1, Number(data.display_order)) } : {},
        is_visible: nextVisible
      }).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Org capability update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    case "PAGE_CONTENT": {
      if (operation === "DELETE") {
        if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
        const { data: existing2 } = await adminSupabase.from("pms_pricing_page_contents").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
        if (!existing2) return errResult("PMS_INVALID_INPUT", "Page content block not found.", 404);
        await adminSupabase.from("pms_pricing_page_contents").delete().eq("id", targetId).eq("pricing_version_id", versionId);
        oldValues = existing2;
        resultRow = { deleted_id: targetId };
        break;
      }
      if (operation === "CREATE") {
        const contentType2 = String(data.content_type || "TEXT");
        const contentKey = sanitizePlainText(data.content_key, 80).toUpperCase();
        if (!contentKey) return errResult("PMS_INVALID_INPUT", "content_key is required.", 400);
        const bodyRes2 = sanitizeContentBody(contentType2, data.content_body);
        if (!bodyRes2.ok) return errResult("PMS_INVALID_INPUT", bodyRes2.error, 400);
        const { data: inserted, error: error2 } = await adminSupabase.from("pms_pricing_page_contents").insert({
          pricing_version_id: versionId,
          content_key: contentKey,
          content_type: contentType2,
          content_title: sanitizeOptionalText(data.content_title, 200),
          content_body: bodyRes2.value,
          display_location: sanitizePlainText(data.display_location || "GENERAL", 80).toUpperCase(),
          display_order: Math.max(1, Number(data.display_order ?? 1)),
          is_visible: data.is_visible !== false
        }).select("*").maybeSingle();
        if (error2 || !inserted) {
          const isDup = String(error2?.message || "").includes("uq_pms_content_version_key") || error2?.code === "23505";
          return errResult(
            "PMS_INVALID_INPUT",
            isDup ? `A content block with key "${contentKey}" already exists in this version.` : error2?.message || "Content block creation failed.",
            isDup ? 409 : 400
          );
        }
        newValues = inserted;
        resultRow = inserted;
        break;
      }
      if (!targetId) return errResult("PMS_INVALID_INPUT", "entity_id required.", 400);
      const { data: existing } = await adminSupabase.from("pms_pricing_page_contents").select("*").eq("id", targetId).eq("pricing_version_id", versionId).maybeSingle();
      if (!existing) return errResult("PMS_INVALID_INPUT", "Page content block not found.", 404);
      const contentType = String(data.content_type ?? existing.content_type);
      const nextBodyInput = data.content_body !== void 0 ? data.content_body : existing.content_body;
      const bodyRes = sanitizeContentBody(contentType, nextBodyInput);
      if (!bodyRes.ok) return errResult("PMS_INVALID_INPUT", bodyRes.error, 400);
      const { data: updated, error } = await adminSupabase.from("pms_pricing_page_contents").update({
        content_type: contentType,
        ...data.content_title !== void 0 ? { content_title: sanitizeOptionalText(data.content_title, 200) } : {},
        content_body: bodyRes.value,
        ...data.display_location !== void 0 ? { display_location: sanitizePlainText(data.display_location, 80).toUpperCase() } : {},
        ...data.display_order !== void 0 ? { display_order: Math.max(1, Number(data.display_order)) } : {},
        ...data.is_visible !== void 0 ? { is_visible: Boolean(data.is_visible) } : {}
      }).eq("id", targetId).eq("pricing_version_id", versionId).select("*").maybeSingle();
      if (error || !updated) return errResult("PMS_INVALID_INPUT", error?.message || "Content update failed.", 400);
      oldValues = existing;
      newValues = updated;
      resultRow = updated;
      break;
    }
    default:
      return errResult("PMS_INVALID_INPUT", `Unsupported entity_type "${entityType}".`, 400);
  }
  const { data: refreshedVersion } = await adminSupabase.from("pms_pricing_versions").update({
    status: "DRAFT",
    ...version.validation_status === "PASSED" ? { validation_status: "STALE" } : {},
    updated_by: auth.userId
  }).eq("id", versionId).select("*").maybeSingle();
  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: `${operation}_${entityType}`,
    entityType,
    entityId: targetId || (resultRow?.id ? String(resultRow.id) : null),
    oldValues,
    newValues,
    strict: true
  });
  if (!audit.ok) {
    return errResult("PMS_AUDIT_FAILURE", audit.error || "Mandatory audit persistence failed.", 500);
  }
  return okResult(
    {
      entity: resultRow,
      version: refreshedVersion || version
    },
    `${entityType} ${operation.toLowerCase()}d successfully.`
  );
};
var updateGovernanceSettings = async (adminSupabase, auth, payload) => {
  const prev = auth.governanceSettings;
  const patch = { updated_by: auth.userId };
  if (payload.require_maker_checker !== void 0) {
    patch.require_maker_checker = Boolean(payload.require_maker_checker);
  }
  if (payload.default_currency_code !== void 0) {
    const cur = normalizeCurrencyCode(payload.default_currency_code);
    if (!cur) return errResult("PMS_INVALID_INPUT", "Invalid default_currency_code.", 400);
    patch.default_currency_code = cur;
  }
  if (payload.allow_live_efme_matrix_sync !== void 0) {
    patch.allow_live_efme_matrix_sync = Boolean(payload.allow_live_efme_matrix_sync);
  }
  if (payload.hide_internal_rate_limits !== void 0) {
    patch.hide_internal_rate_limits = Boolean(payload.hide_internal_rate_limits);
  }
  if (payload.public_cache_ttl_seconds !== void 0) {
    const ttl = Math.round(Number(payload.public_cache_ttl_seconds));
    if (!Number.isFinite(ttl) || ttl < 0 || ttl > 3600) {
      return errResult("PMS_INVALID_INPUT", "public_cache_ttl_seconds must be between 0 and 3600.", 400);
    }
    patch.public_cache_ttl_seconds = ttl;
  }
  const { data: updated, error } = await adminSupabase.from("pms_governance_settings").update(patch).eq("setting_key", "global_pms_policy").select("*").maybeSingle();
  if (error || !updated) {
    return errResult("PMS_INTERNAL_ERROR", error?.message || "Failed updating governance settings.", 500);
  }
  const audit = await recordPmsAuditEvent(adminSupabase, {
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "UPDATE_GOVERNANCE_SETTINGS",
    entityType: "pms_governance_settings",
    entityId: "global_pms_policy",
    oldValues: prev,
    newValues: updated,
    strict: true
  });
  if (!audit.ok) {
    return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit recording failed.", 500);
  }
  return okResult(updated, "PMS governance settings updated.");
};
var getPricingVersionHistory = async (adminSupabase, payload = {}) => {
  try {
    let verQuery = adminSupabase.from("pms_pricing_versions").select("*").order("created_at", { ascending: false });
    if (payload.include_archived === false) {
      verQuery = verQuery.neq("status", "ARCHIVED");
    }
    const [{ data: versions, error: vErr }, { data: publications, error: pErr }] = await Promise.all([
      verQuery,
      adminSupabase.from("pms_pricing_publications").select("*").order("published_at", { ascending: false })
    ]);
    if (vErr || pErr) {
      return errResult(
        "PMS_DATA_RETRIEVAL_FAILED",
        vErr?.message || pErr?.message || "Failed loading pricing version history.",
        500
      );
    }
    let comparison = null;
    if (payload.base_version_id && payload.compare_version_id) {
      const [{ data: baseOffers }, { data: targetOffers }] = await Promise.all([
        adminSupabase.from("pms_pricing_offers").select("offer_code, price_amount, currency_code, discount_percentage, renewal_mode").eq("pricing_version_id", payload.base_version_id),
        adminSupabase.from("pms_pricing_offers").select("offer_code, price_amount, currency_code, discount_percentage, renewal_mode").eq("pricing_version_id", payload.compare_version_id)
      ]);
      const baseMap = new Map((baseOffers || []).map((o) => [o.offer_code, o]));
      const targetMap = new Map((targetOffers || []).map((o) => [o.offer_code, o]));
      const allCodes = Array.from(/* @__PURE__ */ new Set([...baseMap.keys(), ...targetMap.keys()]));
      comparison = allCodes.map((code) => ({
        offer_code: code,
        base: baseMap.get(code) || null,
        target: targetMap.get(code) || null
      }));
    }
    return okResult(
      {
        versions: versions || [],
        publications: publications || [],
        comparison
      },
      "Pricing version history retrieved."
    );
  } catch (err) {
    return errResult("PMS_DATA_RETRIEVAL_FAILED", err?.message || "Failed retrieving history.", 500);
  }
};
var getPricingAuditLogs = async (adminSupabase, payload = {}) => {
  try {
    const page = Math.max(1, Math.round(Number(payload.page ?? 1)));
    const pageSize = Math.min(200, Math.max(1, Math.round(Number(payload.page_size ?? 50))));
    const fromIdx = (page - 1) * pageSize;
    const toIdx = fromIdx + pageSize - 1;
    let query = adminSupabase.from("pms_audit_events").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(fromIdx, toIdx);
    if (payload.pricing_version_id) {
      query = query.eq("pricing_version_id", payload.pricing_version_id);
    }
    if (payload.actor_user_id) {
      query = query.eq("actor_user_id", payload.actor_user_id);
    }
    if (payload.action_type) {
      query = query.eq("action_type", payload.action_type);
    }
    if (payload.date_from) {
      query = query.gte("created_at", payload.date_from);
    }
    if (payload.date_to) {
      query = query.lte("created_at", payload.date_to);
    }
    const { data, count, error } = await query;
    if (error) {
      return errResult("PMS_DATA_RETRIEVAL_FAILED", error.message, 500);
    }
    return okResult(
      {
        events: data || [],
        page,
        page_size: pageSize,
        total_count: count ?? (data ? data.length : 0)
      },
      "PMS audit events retrieved."
    );
  } catch (err) {
    return errResult("PMS_DATA_RETRIEVAL_FAILED", err?.message || "Failed querying PMS audit logs.", 500);
  }
};
var initializeDraftScaffold = async (adminSupabase, auth, payload = {}) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  }
  const { data: version, error: verErr } = await adminSupabase.from("pms_pricing_versions").select("*").eq("id", versionId).maybeSingle();
  if (verErr) return errResult("PMS_DATA_RETRIEVAL_FAILED", verErr.message, 500);
  if (!version) return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  if (LOCKED_VERSION_STATUSES.has(String(version.status)) || !EDITABLE_VERSION_STATUSES.has(String(version.status))) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Pricing version "${version.version_code}" is locked (${version.status}) and cannot be modified.`,
      409
    );
  }
  try {
    const summary = await initializeDraftScaffoldRows(
      adminSupabase,
      versionId,
      String(version.currency_code || "USD")
    );
    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "INITIALIZE_DRAFT_SCAFFOLD",
      entityType: "pms_pricing_versions",
      entityId: versionId,
      newValues: summary,
      strict: true
    });
    if (!audit.ok) {
      return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit recording failed.", 500);
    }
    const bundle = await loadFullVersionBundle(adminSupabase, versionId);
    return okResult(
      { bundle, scaffold_summary: summary },
      summary.added_offers > 0 || summary.added_plan_configs > 0 || summary.added_feature_ids.length > 0 ? `Initialized ${summary.added_plan_configs} plan(s), ${summary.added_offers} offer(s), and ${summary.added_feature_ids.length} feature row(s).` : "Draft already has all default plan configs, offers, and catalog rows."
    );
  } catch (err) {
    return errResult(
      "PMS_INTERNAL_ERROR",
      err?.message || "Failed initializing draft scaffold.",
      500
    );
  }
};
var syncMissingCatalogPresentations = async (adminSupabase, auth, payload = {}) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return errResult("PMS_INVALID_INPUT", "pricing_version_id is required.", 400);
  }
  const { data: version, error: verErr } = await adminSupabase.from("pms_pricing_versions").select("*").eq("id", versionId).maybeSingle();
  if (verErr) return errResult("PMS_DATA_RETRIEVAL_FAILED", verErr.message, 500);
  if (!version) return errResult("PMS_VERSION_NOT_FOUND", "Pricing version not found.", 404);
  if (LOCKED_VERSION_STATUSES.has(String(version.status)) || !EDITABLE_VERSION_STATUSES.has(String(version.status))) {
    return errResult(
      "PMS_VERSION_IMMUTABLE",
      `Pricing version "${version.version_code}" is locked (${version.status}) and cannot be synced.`,
      409
    );
  }
  try {
    const syncSummary = await syncMissingCatalogPresentationsForVersion(
      adminSupabase,
      versionId,
      { ensureDefaultCategories: true }
    );
    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "SYNC_MISSING_CATALOG_PRESENTATIONS",
      entityType: "pms_plan_feature_presentations",
      entityId: versionId,
      newValues: syncSummary,
      strict: true
    });
    if (!audit.ok) {
      return errResult("PMS_AUDIT_FAILURE", audit.error || "Audit recording failed.", 500);
    }
    const bundle = await loadFullVersionBundle(adminSupabase, versionId);
    const totalAdded = syncSummary.added_feature_ids.length + syncSummary.added_entitlement_ids.length;
    return okResult(
      { bundle, sync_summary: syncSummary },
      totalAdded > 0 ? `Synced ${syncSummary.added_feature_ids.length} missing feature(s) and ${syncSummary.added_entitlement_ids.length} entitlement(s).` : "Draft is already synchronized with all live catalog entries."
    );
  } catch (err) {
    return errResult(
      "PMS_INTERNAL_ERROR",
      err?.message || "Failed syncing missing catalog presentations.",
      500
    );
  }
};

// supabase/functions/_shared/pms/publicPricingService.ts
var cachedPublicationSnapshot = null;
var invalidatePublicPricingCache = () => {
  cachedPublicationSnapshot = null;
};

// supabase/functions/_shared/pms/reconciliationService.ts
var MUTABLE_RECON_STATUSES = /* @__PURE__ */ new Set(["DRAFT", "VALIDATED"]);
var executeSourceReconciliation = async (adminSupabase, bundle, options = {}) => {
  const scope = (options.sourceScope || "ALL").toUpperCase();
  const hideInternalRateLimits = options.hideInternalRateLimits !== false;
  const version = bundle.version;
  const reconciledAt = (/* @__PURE__ */ new Date()).toISOString();
  const findings = [];
  let checkedCount = 0;
  let liveEfme;
  let efmeSourceError = null;
  if (scope === "ALL" || scope === "EFME" || scope === "FEATURE_CATALOG") {
    try {
      liveEfme = await readLiveEfmeAndCatalog(adminSupabase, { hideInternalRateLimits });
    } catch (err) {
      efmeSourceError = err?.message || "Unable to read authoritative EFME/Feature Catalog data.";
    }
  }
  let liveUoams;
  let uoamsSourceError = null;
  if (scope === "ALL" || scope === "UOAMS") {
    try {
      liveUoams = await inspectUoamsCapabilities(adminSupabase, String(version.id));
    } catch (err) {
      uoamsSourceError = err?.message || "Unable to inspect authoritative UOAMS capability tables.";
    }
  }
  let fcStatus = scope === "ALL" || scope === "FEATURE_CATALOG" ? "PASSED" : "SKIPPED";
  if (scope === "ALL" || scope === "FEATURE_CATALOG") {
    if (!liveEfme || efmeSourceError) {
      fcStatus = "FAILED";
      findings.push({
        code: "PMS-REC-FC-UNAVAILABLE",
        source_system: "FEATURE_CATALOG",
        severity: "ERROR",
        status: "UNAVAILABLE",
        entity_type: "feature_catalog",
        entity_id: "ALL",
        message: efmeSourceError || "Feature Catalog is unavailable."
      });
    } else {
      const catalogById = new Map(liveEfme.features.map((f) => [f.id, f]));
      const presentationByFeatId = new Map(
        bundle.feature_presentations.map((fp) => [String(fp.feature_id), fp])
      );
      for (const fp of bundle.feature_presentations) {
        checkedCount++;
        const fid = String(fp.feature_id);
        const liveFeat = catalogById.get(fid);
        if (!liveFeat) {
          fcStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-FC-001",
            source_system: "FEATURE_CATALOG",
            severity: "ERROR",
            status: "MISSING",
            entity_type: "feature_presentation",
            entity_id: fid,
            pms_value: fp.display_name,
            source_value: null,
            message: `Feature "${fid}" in PMS presentation does not exist in authoritative feature_catalog.`
          });
          continue;
        }
        if (INTERNAL_ADMIN_FEATURE_IDS.has(fid) && (fp.is_customer_facing === true || fp.is_visible === true)) {
          fcStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-FC-002",
            source_system: "FEATURE_CATALOG",
            severity: "ERROR",
            status: "DIFFERENCE",
            entity_type: "feature_presentation",
            entity_id: fid,
            pms_value: { is_customer_facing: fp.is_customer_facing, is_visible: fp.is_visible },
            source_value: { is_internal_admin_only: true },
            message: `Internal administrative feature "${fid}" must never be marked customer-facing or visible.`
          });
        }
        if (!INTERNAL_ADMIN_FEATURE_IDS.has(fid) && String(fp.display_name || "").trim() !== liveFeat.feature_name.trim()) {
          findings.push({
            code: "PMS-REC-FC-003",
            source_system: "FEATURE_CATALOG",
            severity: "INFO",
            status: "DIFFERENCE",
            entity_type: "feature_presentation",
            entity_id: fid,
            pms_value: fp.display_name,
            source_value: liveFeat.feature_name,
            message: `PMS display_name ("${fp.display_name}") differs from catalog feature_name ("${liveFeat.feature_name}").`
          });
        }
      }
      for (const liveFeat of liveEfme.customer_features) {
        checkedCount++;
        if (!presentationByFeatId.has(liveFeat.id)) {
          findings.push({
            code: "PMS-REC-FC-004",
            source_system: "FEATURE_CATALOG",
            severity: "WARNING",
            status: "MISSING",
            entity_type: "feature_catalog",
            entity_id: liveFeat.id,
            pms_value: null,
            source_value: liveFeat.feature_name,
            message: `Customer-facing feature "${liveFeat.id}" (${liveFeat.feature_name}) exists in live Feature Catalog but has no PMS presentation row (served via live EFME sync when enabled).`
          });
        }
      }
    }
  }
  let efmeStatus = scope === "ALL" || scope === "EFME" ? "PASSED" : "SKIPPED";
  if (scope === "ALL" || scope === "EFME") {
    if (!liveEfme || efmeSourceError) {
      efmeStatus = "FAILED";
      findings.push({
        code: "PMS-REC-EFME-UNAVAILABLE",
        source_system: "EFME",
        severity: "ERROR",
        status: "UNAVAILABLE",
        entity_type: "role_entitlement_matrix",
        entity_id: "ALL",
        message: efmeSourceError || "EFME matrix source is unavailable."
      });
    } else {
      const entById = new Map(liveEfme.entitlements.map((e) => [e.id, e]));
      const presByEntId = new Map(
        bundle.entitlement_presentations.map((ep) => [String(ep.entitlement_id), ep])
      );
      for (const ep of bundle.entitlement_presentations) {
        checkedCount++;
        const eid = String(ep.entitlement_id);
        const liveEnt = entById.get(eid);
        if (!liveEnt) {
          efmeStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-EFME-001",
            source_system: "EFME",
            severity: "ERROR",
            status: "MISSING",
            entity_type: "entitlement_presentation",
            entity_id: eid,
            pms_value: ep.display_name,
            source_value: null,
            message: `Entitlement "${eid}" in PMS presentation does not exist in live entitlement_catalog.`
          });
          continue;
        }
        if (hideInternalRateLimits && INTERNAL_RATE_LIMIT_ENTITLEMENT_IDS.has(eid) && (ep.is_visible === true || ep.is_internal_only === false)) {
          efmeStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-EFME-002",
            source_system: "EFME",
            severity: "ERROR",
            status: "DIFFERENCE",
            entity_type: "entitlement_presentation",
            entity_id: eid,
            pms_value: { is_visible: ep.is_visible, is_internal_only: ep.is_internal_only },
            source_value: { is_internal_rate_limit: true },
            message: `Internal operational rate limit "${eid}" must stay hidden when hide_internal_rate_limits policy is enabled.`
          });
        }
        if (ep.enterprise_scaling_note && !liveEnt.seat_scalable && ep.is_visible) {
          findings.push({
            code: "PMS-REC-EFME-003",
            source_system: "EFME",
            severity: "WARNING",
            status: "DIFFERENCE",
            entity_type: "entitlement_presentation",
            entity_id: eid,
            pms_value: ep.enterprise_scaling_note,
            source_value: { seat_scalable: liveEnt.seat_scalable },
            message: `Entitlement "${eid}" lists a per-seat scaling note, but EFME seat_scalable is false.`
          });
        }
      }
      for (const liveEnt of liveEfme.customer_entitlements) {
        checkedCount++;
        if (!presByEntId.has(liveEnt.id)) {
          findings.push({
            code: "PMS-REC-EFME-004",
            source_system: "EFME",
            severity: "WARNING",
            status: "MISSING",
            entity_type: "entitlement_catalog",
            entity_id: liveEnt.id,
            pms_value: null,
            source_value: liveEnt.entitlement_name,
            message: `Customer-facing entitlement "${liveEnt.id}" (${liveEnt.entitlement_name}) exists in EFME but has no PMS presentation row.`
          });
        }
      }
      const entValidity = entById.get("ENT-010");
      const freePlan = bundle.plan_configs.find(
        (pc) => pc.display_order === 1 || pc.cta_route === "/auth?mode=signup"
      );
      const liveFreeValidity = entValidity?.role_values?.free_user?.value_numeric;
      checkedCount++;
      if (liveFreeValidity !== null && liveFreeValidity !== void 0) {
        const parsedLiveDays = Number(liveFreeValidity);
        if (!Number.isFinite(parsedLiveDays) || parsedLiveDays < 1) {
          efmeStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-EFME-005",
            source_system: "EFME",
            severity: "ERROR",
            status: "DIFFERENCE",
            entity_type: "ENT-010",
            entity_id: "free_user",
            pms_value: freePlan?.validity_days ?? null,
            source_value: liveFreeValidity,
            message: `EFME valid_period for free_user (${liveFreeValidity}) must be a positive number of days.`
          });
        } else if (freePlan && Number(freePlan.validity_days) !== Math.round(parsedLiveDays)) {
          findings.push({
            code: "PMS-REC-EFME-005-SYNC",
            source_system: "EFME",
            severity: "INFO",
            status: "DIFFERENCE",
            entity_type: "ENT-010",
            entity_id: "free_user",
            pms_value: freePlan.validity_days ?? null,
            source_value: Math.round(parsedLiveDays),
            message: `Free plan validity_days (${freePlan.validity_days ?? "null"}) differs from live EFME ENT-010 (${Math.round(parsedLiveDays)} days). Editable drafts sync automatically on reconciliation.`
          });
        }
      }
      for (const role of CUSTOMER_EFME_ROLES) {
        checkedCount++;
        const hasAnyFeature = liveEfme.customer_features.some((f) => f.role_eligibility[role]);
        if (!hasAnyFeature) {
          efmeStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-EFME-006",
            source_system: "EFME",
            severity: "ERROR",
            status: "MISSING",
            entity_type: "role_feature_matrix",
            entity_id: role,
            message: `No customer-facing features are enabled for "${role}" in live role_feature_matrix.`
          });
        }
      }
    }
  }
  let uoamsStatus = scope === "ALL" || scope === "UOAMS" ? "PASSED" : "SKIPPED";
  if (scope === "ALL" || scope === "UOAMS") {
    if (!liveUoams || uoamsSourceError) {
      uoamsStatus = "FAILED";
      findings.push({
        code: "PMS-REC-UOAMS-UNAVAILABLE",
        source_system: "UOAMS",
        severity: "ERROR",
        status: "UNAVAILABLE",
        entity_type: "uoams",
        entity_id: "ALL",
        message: uoamsSourceError || "UOAMS database tables are unavailable."
      });
    } else {
      for (const cap of bundle.enterprise_capabilities) {
        checkedCount++;
        const code = String(cap.capability_code || "");
        const implementedInDb = liveUoams.implemented_by_capability_code[code];
        const statusOk = cap.implementation_status === "VERIFIED" && cap.source_verified === true;
        if (cap.is_visible && (!statusOk || implementedInDb === false)) {
          uoamsStatus = "MISMATCH";
          findings.push({
            code: "PMS-REC-UOAMS-001",
            source_system: "UOAMS",
            severity: "ERROR",
            status: "UNVERIFIED",
            entity_type: "enterprise_capability",
            entity_id: code,
            pms_value: { is_visible: cap.is_visible, implementation_status: cap.implementation_status, source_verified: cap.source_verified },
            source_value: { implemented_in_db: implementedInDb ?? "unknown" },
            message: `Enterprise capability "${code}" is marked publicly visible but is not verified/implemented in live UOAMS.`
          });
        } else if (!cap.is_visible && !statusOk) {
          if (uoamsStatus === "PASSED") uoamsStatus = "WARNING";
          findings.push({
            code: "PMS-REC-UOAMS-002",
            source_system: "UOAMS",
            severity: "WARNING",
            status: "UNVERIFIED",
            entity_type: "enterprise_capability",
            entity_id: code,
            pms_value: cap.implementation_status,
            source_value: { implemented_in_db: implementedInDb ?? "unknown" },
            message: `Enterprise capability "${code}" is hidden and remains unverified.`
          });
        }
      }
    }
  }
  const errorCount = findings.filter((f) => f.severity === "ERROR").length;
  const warningCount = findings.filter((f) => f.severity === "WARNING").length;
  let overallStatus = "RECONCILED";
  if (fcStatus === "FAILED" || efmeStatus === "FAILED" || uoamsStatus === "FAILED") {
    overallStatus = "FAILED";
  } else if (errorCount > 0 || warningCount > 0) {
    overallStatus = "DISCREPANCIES";
  }
  return {
    pricing_version_id: String(version.id),
    version_code: String(version.version_code),
    source_scope: scope,
    reconciliation_status: overallStatus,
    reconciled_at: reconciledAt,
    checked_count: checkedCount,
    discrepancy_count: errorCount + warningCount,
    error_count: errorCount,
    warning_count: warningCount,
    sources: {
      EFME: {
        status: efmeStatus,
        discrepancies: findings.filter((f) => f.source_system === "EFME")
      },
      FEATURE_CATALOG: {
        status: fcStatus,
        discrepancies: findings.filter((f) => f.source_system === "FEATURE_CATALOG")
      },
      UOAMS: {
        status: uoamsStatus,
        discrepancies: findings.filter((f) => f.source_system === "UOAMS")
      }
    },
    findings,
    live_efme: liveEfme,
    live_uoams: liveUoams
  };
};
var reconcilePmsSourceData = async (adminSupabase, auth, payload) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }
  const rawScope = String(payload.source_scope || "ALL").trim().toUpperCase();
  if (!["ALL", "EFME", "FEATURE_CATALOG", "UOAMS"].includes(rawScope)) {
    return {
      ok: false,
      status: 400,
      code: "PMS_INVALID_INPUT",
      message: "source_scope must be ALL, EFME, FEATURE_CATALOG, or UOAMS."
    };
  }
  const bundle = await loadFullVersionBundle(adminSupabase, versionId);
  if (!bundle) {
    return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  }
  const report = await executeSourceReconciliation(adminSupabase, bundle, {
    sourceScope: rawScope,
    hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
  });
  if (MUTABLE_RECON_STATUSES.has(String(bundle.version.status)) && report.live_efme) {
    const liveFreeEnt = report.live_efme.entitlements.find((e) => e.id === "ENT-010");
    const rawLiveFreeDays = liveFreeEnt?.role_values?.free_user?.value_numeric;
    const syncedFreeDays = rawLiveFreeDays !== null && rawLiveFreeDays !== void 0 && Number.isFinite(Number(rawLiveFreeDays)) ? Math.round(Number(rawLiveFreeDays)) : null;
    if (syncedFreeDays !== null && syncedFreeDays >= 1) {
      const { data: freePlanMeta } = await adminSupabase.from("pms_account_plans").select("id").eq("plan_code", "FREE").maybeSingle();
      const freeCfg = freePlanMeta?.id ? bundle.plan_configs.find((pc) => String(pc.plan_id) === String(freePlanMeta.id)) : bundle.plan_configs.find(
        (pc) => pc.display_order === 1 || pc.cta_route === "/auth?mode=signup"
      );
      if (freeCfg?.id && Number(freeCfg.validity_days) !== syncedFreeDays) {
        const { error: syncErr } = await adminSupabase.from("pms_plan_version_configs").update({ validity_days: syncedFreeDays }).eq("id", freeCfg.id).eq("pricing_version_id", versionId);
        if (!syncErr) {
          const syncFinding = report.findings.find((f) => f.code === "PMS-REC-EFME-005-SYNC");
          if (syncFinding) {
            syncFinding.status = "MATCH";
            syncFinding.pms_value = syncedFreeDays;
            syncFinding.message = `Free plan validity_days synchronized with live EFME ENT-010 (${syncedFreeDays} days).`;
          }
        }
      }
    }
  }
  await adminSupabase.from("pms_pricing_reconciliation_logs").insert({
    pricing_version_id: versionId,
    triggered_by: auth.userId,
    source_system: rawScope,
    status: report.reconciliation_status,
    checked_count: report.checked_count,
    discrepancy_count: report.discrepancy_count,
    findings: report.findings
  });
  if (MUTABLE_RECON_STATUSES.has(String(bundle.version.status))) {
    await adminSupabase.from("pms_pricing_versions").update({
      reconciliation_status: report.reconciliation_status,
      last_reconciled_at: report.reconciled_at
    }).eq("id", versionId);
  }
  await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "RECONCILE_SOURCE_DATA",
    entityType: "pms_pricing_reconciliation_logs",
    entityId: versionId,
    result: report.reconciliation_status === "FAILED" ? "FAILED" : "SUCCESS",
    newValues: {
      source_scope: rawScope,
      reconciliation_status: report.reconciliation_status,
      checked_count: report.checked_count,
      discrepancy_count: report.discrepancy_count
    },
    strict: false
  });
  return {
    ok: true,
    status: 200,
    message: report.reconciliation_status === "RECONCILED" ? "Source reconciliation passed across EFME, Feature Catalog, and UOAMS." : report.reconciliation_status === "FAILED" ? "Source reconciliation could not reach one or more authoritative systems." : `Source reconciliation completed with ${report.discrepancy_count} finding(s).`,
    data: report
  };
};

// supabase/functions/_shared/pms/workflowService.ts
var VALIDATION_RULE_VERSION = "PMS-VAL-2026.1";
var REQUIRED_PAID_OFFERS = ["PAID_MONTHLY", "PAID_ANNUAL_AUTO", "PAID_ANNUAL_MANUAL"];
var REQUIRED_SUPER_OFFERS = [
  "SUPER_PAID_MONTHLY",
  "SUPER_PAID_ANNUAL_AUTO",
  "SUPER_PAID_ANNUAL_MANUAL"
];
var computeCanonicalVersionContentHash = async (bundle) => {
  const canonicalPayload = {
    version_code: bundle.version.version_code,
    version_name: bundle.version.version_name,
    currency_code: bundle.version.currency_code,
    effective_from: bundle.version.effective_from ?? null,
    effective_until: bundle.version.effective_until ?? null,
    revision_number: bundle.version.revision_number ?? 1,
    plan_configs: (bundle.plan_configs || []).map((p) => ({
      plan_id: p.plan_id,
      display_name: p.display_name,
      short_description: p.short_description,
      display_badge: p.display_badge,
      validity_days: p.validity_days,
      cta_label: p.cta_label,
      cta_route: p.cta_route,
      is_visible: p.is_visible
    })),
    offers: (bundle.offers || []).map((o) => ({
      offer_code: o.offer_code,
      price_amount: Number(o.price_amount),
      currency_code: o.currency_code,
      billing_model: o.billing_model,
      billing_interval: o.billing_interval,
      term_months: o.term_months,
      renewal_mode: o.renewal_mode,
      discount_percentage: Number(o.discount_percentage ?? 0),
      is_available: o.is_available
    })),
    enterprise_config: bundle.enterprise_config ? {
      indicative_price_per_seat: Number(bundle.enterprise_config.indicative_price_per_seat),
      currency_code: bundle.enterprise_config.currency_code,
      reference_period: bundle.enterprise_config.reference_period,
      minimum_term_months: bundle.enterprise_config.minimum_term_months,
      prepaid_required: bundle.enterprise_config.prepaid_required,
      minimum_seats: bundle.enterprise_config.minimum_seats,
      default_seats: bundle.enterprise_config.default_seats,
      contact_sales_route: bundle.enterprise_config.contact_sales_route
    } : null,
    benefit_profiles: (bundle.benefit_profiles || []).map((b) => ({
      benefit_code: b.benefit_code,
      benefit_title: b.benefit_title,
      is_visible: b.is_visible
    })),
    feature_presentations: (bundle.feature_presentations || []).map((f) => ({
      feature_id: f.feature_id,
      display_name: f.display_name,
      is_customer_facing: f.is_customer_facing,
      is_visible: f.is_visible
    })),
    entitlement_presentations: (bundle.entitlement_presentations || []).map((e) => ({
      entitlement_id: e.entitlement_id,
      display_name: e.display_name,
      is_internal_only: e.is_internal_only,
      is_visible: e.is_visible
    })),
    enterprise_capabilities: (bundle.enterprise_capabilities || []).map((c) => ({
      capability_code: c.capability_code,
      implementation_status: c.implementation_status,
      source_verified: c.source_verified,
      is_visible: c.is_visible
    })),
    page_contents: (bundle.page_contents || []).map((c) => ({
      content_key: c.content_key,
      content_type: c.content_type,
      content_body: c.content_body,
      is_visible: c.is_visible
    }))
  };
  const json = JSON.stringify(canonicalPayload);
  const subtle = globalThis?.crypto?.subtle;
  if (subtle && typeof subtle.digest === "function") {
    const bytes = new TextEncoder().encode(json);
    const digest = await subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h1 = 2166136261;
  for (let i = 0; i < json.length; i++) {
    h1 ^= json.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
  }
  return `fnv1a-${(h1 >>> 0).toString(16).padStart(8, "0")}-${json.length}`;
};
var evaluatePricingVersionRules = async (adminSupabase, bundle, options = {}) => {
  const findings = [];
  const version = bundle.version;
  if (typeof adminSupabase.rpc === "function") {
    try {
      const { data: dbVal } = await adminSupabase.rpc("pms_validate_pricing_version_db", {
        p_pricing_version_id: version.id
      });
      if (dbVal && typeof dbVal === "object" && Array.isArray(dbVal.errors)) {
        for (const msg of dbVal.errors) {
          findings.push({
            code: "PMS-VAL-DB-ERR",
            category: "VERSION",
            severity: "ERROR",
            entity: String(version.version_code),
            message: String(msg)
          });
        }
      }
    } catch {
    }
  }
  if (!isValidVersionCode(version.version_code)) {
    findings.push({
      code: "PMS-VAL-VER-001",
      category: "VERSION",
      severity: "ERROR",
      entity: "version_code",
      message: "version_code format is invalid."
    });
  }
  if (!version.version_name || String(version.version_name).trim().length === 0) {
    findings.push({
      code: "PMS-VAL-VER-002",
      category: "VERSION",
      severity: "ERROR",
      entity: "version_name",
      message: "version_name is required."
    });
  }
  if (version.effective_from && version.effective_until && new Date(version.effective_until).getTime() <= new Date(version.effective_from).getTime()) {
    findings.push({
      code: "PMS-VAL-VER-003",
      category: "VERSION",
      severity: "ERROR",
      entity: "effective_window",
      message: "effective_until must be later than effective_from."
    });
  }
  const { data: accountPlans } = await adminSupabase.from("pms_account_plans").select("id, plan_code, efme_role_key");
  const planById = new Map((accountPlans || []).map((p) => [String(p.id), p]));
  const configByCode = /* @__PURE__ */ new Map();
  for (const pc of bundle.plan_configs) {
    const planMeta = planById.get(String(pc.plan_id));
    if (planMeta?.plan_code) {
      configByCode.set(String(planMeta.plan_code), pc);
    }
  }
  for (const requiredCode of ["FREE", "PAID", "SUPER_PAID", "ENTERPRISE"]) {
    const pc = configByCode.get(requiredCode);
    if (!pc) {
      findings.push({
        code: "PMS-VAL-PLAN-001",
        category: "PLAN",
        severity: "ERROR",
        entity: requiredCode,
        message: `Missing plan presentation configuration for "${requiredCode}".`
      });
      continue;
    }
    if (!pc.is_visible) {
      findings.push({
        code: "PMS-VAL-PLAN-002",
        category: "PLAN",
        severity: "ERROR",
        entity: requiredCode,
        message: `Customer-facing plan "${requiredCode}" must be marked visible before publication.`
      });
    }
    if (!pc.display_name || !String(pc.display_name).trim()) {
      findings.push({
        code: "PMS-VAL-PLAN-003",
        category: "PLAN",
        severity: "ERROR",
        entity: requiredCode,
        message: `Plan "${requiredCode}" is missing a public display_name.`
      });
    }
    if (!pc.short_description || !String(pc.short_description).trim()) {
      findings.push({
        code: "PMS-VAL-PLAN-004",
        category: "PLAN",
        severity: "WARNING",
        entity: requiredCode,
        message: `Plan "${requiredCode}" has no short_description.`
      });
    }
    if (!isSafeCtaRoute(pc.cta_route)) {
      findings.push({
        code: "PMS-VAL-PLAN-005",
        category: "PLAN",
        severity: "ERROR",
        entity: requiredCode,
        message: `Plan "${requiredCode}" has an unsafe CTA route.`
      });
    }
    if (requiredCode === "FREE") {
      let liveEfmeFreeDays = null;
      const ent10FromReport = options.reconciliationReport?.live_efme?.entitlements?.find(
        (e) => e.id === "ENT-010"
      );
      const fromReportVal = ent10FromReport?.role_values?.free_user?.value_numeric;
      if (fromReportVal !== null && fromReportVal !== void 0 && Number.isFinite(Number(fromReportVal))) {
        liveEfmeFreeDays = Math.round(Number(fromReportVal));
      } else {
        const { data: liveEntRow } = await adminSupabase.from("role_entitlement_matrix").select("period_mode, period_days").eq("role", "free_user").eq("entitlement_id", "ENT-010").maybeSingle();
        if (liveEntRow?.period_mode === "fixed_days" && liveEntRow?.period_days !== null && liveEntRow?.period_days !== void 0 && Number.isFinite(Number(liveEntRow.period_days))) {
          liveEfmeFreeDays = Math.round(Number(liveEntRow.period_days));
        }
      }
      if (liveEfmeFreeDays !== null && liveEfmeFreeDays >= 1) {
        if (Number(pc.validity_days) !== liveEfmeFreeDays) {
          findings.push({
            code: "PMS-VAL-PLAN-006",
            category: "PLAN",
            severity: "ERROR",
            entity: "FREE",
            message: `Free plan validity_days (${pc.validity_days ?? "null"}) does not match live EFME ENT-010 (${liveEfmeFreeDays} days). Run Reconciliation to sync.`
          });
        }
      } else if (!Number.isFinite(Number(pc.validity_days)) || Number(pc.validity_days) < 1) {
        findings.push({
          code: "PMS-VAL-PLAN-006",
          category: "PLAN",
          severity: "ERROR",
          entity: "FREE",
          message: `Free plan validity_days must be at least 1 day (found ${pc.validity_days ?? "null"}).`
        });
      }
    }
  }
  const offerByCode = new Map(
    (bundle.offers || []).map((o) => [String(o.offer_code), o])
  );
  const freeOffer = offerByCode.get("FREE_ACCESS");
  if (!freeOffer) {
    findings.push({
      code: "PMS-VAL-OFFER-FREE",
      category: "PRICING",
      severity: "ERROR",
      entity: "FREE_ACCESS",
      message: "FREE_ACCESS offer is missing."
    });
  } else {
    const freeRule = validateOfferCommercialRules(freeOffer);
    if (!freeRule.valid) {
      findings.push({
        code: "PMS-VAL-OFFER-FREE-RULE",
        category: "PRICING",
        severity: "ERROR",
        entity: "FREE_ACCESS",
        message: freeRule.error || "FREE_ACCESS violates zero-price rule."
      });
    }
  }
  for (const code of [...REQUIRED_PAID_OFFERS, ...REQUIRED_SUPER_OFFERS]) {
    const offer = offerByCode.get(code);
    if (!offer || offer.is_available === false) {
      findings.push({
        code: "PMS-VAL-OFFER-MISSING",
        category: "PRICING",
        severity: "ERROR",
        entity: code,
        message: `Required active offer "${code}" is missing or disabled.`
      });
      continue;
    }
    const monthlyRefCode = code.startsWith("SUPER_PAID_") ? "SUPER_PAID_MONTHLY" : "PAID_MONTHLY";
    const monthlySibling = offerByCode.get(monthlyRefCode);
    const monthlyBaseline = monthlySibling && monthlySibling.reference_monthly_price !== null && monthlySibling.reference_monthly_price !== void 0 && Number(monthlySibling.reference_monthly_price) > 0 ? Number(monthlySibling.reference_monthly_price) : monthlySibling ? Number(monthlySibling.price_amount) : null;
    const enrichedOffer = {
      ...offer,
      reference_monthly_price: offer.reference_monthly_price ?? (offer.billing_model === "PREPAID_TERM" ? monthlyBaseline : null)
    };
    const ruleRes = validateOfferCommercialRules(enrichedOffer);
    if (!ruleRes.valid) {
      findings.push({
        code: "PMS-VAL-OFFER-RULE",
        category: offer.billing_model === "PREPAID_TERM" ? "ANNUAL_PRICING" : "PRICING",
        severity: "ERROR",
        entity: code,
        message: ruleRes.error || `Offer "${code}" failed commercial validation.`
      });
    } else if (offer.billing_model === "PREPAID_TERM" && monthlyBaseline !== null) {
      const annualCheck = validateAnnualOfferConsistency({
        monthlyPrice: monthlyBaseline,
        annualPrice: Number(offer.price_amount),
        discountPercentage: Number(offer.discount_percentage ?? 0),
        currencyCode: String(offer.currency_code || version.currency_code)
      });
      if (annualCheck.breakdown && annualCheck.breakdown.annual_savings <= 0) {
        findings.push({
          code: "PMS-VAL-ANNUAL-ZERO-SAVINGS",
          category: "ANNUAL_PRICING",
          severity: "WARNING",
          entity: code,
          message: `Annual offer "${code}" provides zero annual savings against 12 monthly payments.`
        });
      }
    }
  }
  const paidAuto = offerByCode.get("PAID_ANNUAL_AUTO");
  const paidManual = offerByCode.get("PAID_ANNUAL_MANUAL");
  if (paidAuto && paidManual && Number(paidAuto.price_amount) !== Number(paidManual.price_amount)) {
    findings.push({
      code: "PMS-VAL-ANNUAL-PARITY",
      category: "ANNUAL_PRICING",
      severity: "WARNING",
      entity: "PAID_ANNUAL",
      message: `PAID_ANNUAL_AUTO (${paidAuto.price_amount}) and PAID_ANNUAL_MANUAL (${paidManual.price_amount}) differ.`
    });
  }
  const superAuto = offerByCode.get("SUPER_PAID_ANNUAL_AUTO");
  const superManual = offerByCode.get("SUPER_PAID_ANNUAL_MANUAL");
  if (superAuto && superManual && Number(superAuto.price_amount) !== Number(superManual.price_amount)) {
    findings.push({
      code: "PMS-VAL-ANNUAL-PARITY",
      category: "ANNUAL_PRICING",
      severity: "WARNING",
      entity: "SUPER_PAID_ANNUAL",
      message: `SUPER_PAID_ANNUAL_AUTO (${superAuto.price_amount}) and SUPER_PAID_ANNUAL_MANUAL (${superManual.price_amount}) differ.`
    });
  }
  const entOffer = offerByCode.get("ENTERPRISE_PER_SEAT");
  const entCfg = bundle.enterprise_config;
  if (!entOffer || !entCfg) {
    findings.push({
      code: "PMS-VAL-ENT-001",
      category: "ENTERPRISE",
      severity: "ERROR",
      entity: "ENTERPRISE_PER_SEAT",
      message: "Enterprise per-seat offer and enterprise_pricing_configs record are both required."
    });
  } else {
    const entRule = validateOfferCommercialRules(entOffer);
    if (!entRule.valid) {
      findings.push({
        code: "PMS-VAL-ENT-002",
        category: "ENTERPRISE",
        severity: "ERROR",
        entity: "ENTERPRISE_PER_SEAT",
        message: entRule.error || "Enterprise offer failed offline contract validation."
      });
    }
    if (!isSafeCtaRoute(entCfg.contact_sales_route) || !String(entCfg.contact_sales_route || "").trim()) {
      findings.push({
        code: "PMS-VAL-ENT-003",
        category: "ENTERPRISE",
        severity: "ERROR",
        entity: "contact_sales_route",
        message: "Enterprise contact_sales_route must be a valid safe route."
      });
    }
    if (Number(entCfg.default_seats) < Number(entCfg.minimum_seats) || entCfg.maximum_display_seats !== null && Number(entCfg.default_seats) > Number(entCfg.maximum_display_seats)) {
      findings.push({
        code: "PMS-VAL-ENT-004",
        category: "ENTERPRISE",
        severity: "ERROR",
        entity: "seat_bounds",
        message: "Enterprise default_seats must fall within [minimum_seats, maximum_display_seats]."
      });
    }
    if (!entCfg.pricing_disclaimer || !String(entCfg.pricing_disclaimer).trim()) {
      findings.push({
        code: "PMS-VAL-ENT-005",
        category: "ENTERPRISE",
        severity: "WARNING",
        entity: "pricing_disclaimer",
        message: "Enterprise pricing_disclaimer is missing."
      });
    }
  }
  const pageContents = bundle.page_contents || [];
  if (pageContents.length === 0) {
    findings.push({
      code: "PMS-VAL-CONTENT-001",
      category: "CONTENT",
      severity: "WARNING",
      entity: "pms_pricing_page_contents",
      message: "No public page content blocks configured."
    });
  } else {
    const hasFaq = pageContents.some((c) => c.content_type === "FAQ_LIST" && c.is_visible);
    if (!hasFaq) {
      findings.push({
        code: "PMS-VAL-CONTENT-002",
        category: "CONTENT",
        severity: "WARNING",
        entity: "PRICING_FAQ",
        message: "No visible FAQ_LIST content block is configured."
      });
    }
  }
  const reconciliation = options.reconciliationReport ?? await executeSourceReconciliation(adminSupabase, bundle, {
    sourceScope: "ALL",
    hideInternalRateLimits: options.hideInternalRateLimits !== false
  });
  for (const rf of reconciliation.findings) {
    findings.push({
      code: rf.code,
      category: rf.source_system === "FEATURE_CATALOG" ? "FEATURE_MAPPING" : rf.source_system === "UOAMS" ? "UOAMS" : "RECONCILIATION",
      severity: rf.severity,
      entity: rf.entity_id,
      message: rf.message
    });
  }
  const errorCount = findings.filter((f) => f.severity === "ERROR").length;
  const warningCount = findings.filter((f) => f.severity === "WARNING").length;
  const infoCount = findings.filter((f) => f.severity === "INFO").length;
  const validationStatus = errorCount === 0 ? "PASSED" : "FAILED";
  return {
    validation_status: validationStatus,
    can_publish: validationStatus === "PASSED" && reconciliation.reconciliation_status !== "FAILED",
    error_count: errorCount,
    warning_count: warningCount,
    info_count: infoCount,
    rule_version: VALIDATION_RULE_VERSION,
    results: findings,
    reconciliation
  };
};
var validatePricingVersion = async (adminSupabase, auth, payload) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }
  const bundle = await loadFullVersionBundle(adminSupabase, versionId);
  if (!bundle) {
    return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  }
  const currentStatus = String(bundle.version.status);
  if (currentStatus !== "DRAFT" && currentStatus !== "VALIDATED") {
    return {
      ok: false,
      status: 409,
      code: "PMS_VERSION_IMMUTABLE",
      message: `Only DRAFT or VALIDATED versions can be validated (current status: ${currentStatus}).`
    };
  }
  const evaluation = await evaluatePricingVersionRules(adminSupabase, bundle, {
    validationScope: payload.validation_scope || "FULL",
    hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
  });
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const nextVersionStatus = evaluation.validation_status === "PASSED" ? "VALIDATED" : "DRAFT";
  await adminSupabase.from("pms_pricing_reconciliation_logs").insert({
    pricing_version_id: versionId,
    triggered_by: auth.userId,
    source_system: "ALL",
    status: evaluation.reconciliation.reconciliation_status,
    checked_count: evaluation.reconciliation.checked_count,
    discrepancy_count: evaluation.reconciliation.discrepancy_count,
    findings: evaluation.reconciliation.findings
  });
  const validationSummary = {
    rule_version: evaluation.rule_version,
    revision_number: bundle.version.revision_number ?? 1,
    error_count: evaluation.error_count,
    warning_count: evaluation.warning_count,
    info_count: evaluation.info_count,
    reconciliation_status: evaluation.reconciliation.reconciliation_status,
    results: evaluation.results
  };
  const { data: updatedVersion, error: updErr } = await adminSupabase.from("pms_pricing_versions").update({
    status: nextVersionStatus,
    validation_status: evaluation.validation_status,
    validation_error_count: evaluation.error_count,
    validation_warning_count: evaluation.warning_count,
    validation_summary: validationSummary,
    last_validated_at: nowIso,
    reconciliation_status: evaluation.reconciliation.reconciliation_status,
    last_reconciled_at: evaluation.reconciliation.reconciled_at,
    updated_by: auth.userId
  }).eq("id", versionId).select("*").maybeSingle();
  if (updErr || !updatedVersion) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: updErr?.message || "Failed persisting validation results."
    };
  }
  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "VALIDATE_VERSION",
    entityType: "pms_pricing_versions",
    entityId: versionId,
    result: evaluation.validation_status === "PASSED" ? "SUCCESS" : "FAILED",
    newValues: {
      status: nextVersionStatus,
      validation_status: evaluation.validation_status,
      error_count: evaluation.error_count,
      warning_count: evaluation.warning_count
    },
    strict: true
  });
  if (!audit.ok) {
    return { ok: false, status: 500, code: "PMS_AUDIT_FAILURE", message: audit.error || "Audit failed." };
  }
  return {
    ok: true,
    status: 200,
    message: evaluation.validation_status === "PASSED" ? "Pricing version passed validation and is ready for approval." : `Validation failed with ${evaluation.error_count} error(s).`,
    data: {
      pricing_version_id: versionId,
      version: updatedVersion,
      validation_status: evaluation.validation_status,
      can_publish: evaluation.can_publish,
      summary: {
        errors: evaluation.error_count,
        warnings: evaluation.warning_count,
        information: evaluation.info_count
      },
      results: evaluation.results,
      reconciliation: evaluation.reconciliation
    }
  };
};
var approvePricingVersion = async (adminSupabase, auth, payload) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }
  const bundle = await loadFullVersionBundle(adminSupabase, versionId);
  if (!bundle) {
    return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  }
  const version = bundle.version;
  if (version.status !== "VALIDATED") {
    return {
      ok: false,
      status: 409,
      code: "PMS_INVALID_STATE_TRANSITION",
      message: `Version must be in VALIDATED status before approval (current: ${version.status}, validation_status: ${version.validation_status}).`
    };
  }
  if (version.validation_status !== "PASSED" || Number(version.validation_error_count ?? 0) > 0) {
    return {
      ok: false,
      status: 400,
      code: "PMS_VALIDATION_FAILED",
      message: "Approval blocked: latest validation is stale or has blocking errors. Run validation again."
    };
  }
  const validatedRev = version.validation_summary?.revision_number;
  if (validatedRev !== void 0 && validatedRev !== null && Number(validatedRev) !== Number(version.revision_number ?? 1)) {
    return {
      ok: false,
      status: 409,
      code: "PMS_CONCURRENT_MODIFICATION",
      message: "Draft was modified after its last validation. Re-validate before approving."
    };
  }
  if (version.reconciliation_status === "FAILED") {
    return {
      ok: false,
      status: 400,
      code: "PMS_RECONCILIATION_FAILED",
      message: "Approval blocked: required source-system reconciliation failed."
    };
  }
  if (auth.governanceSettings.require_maker_checker) {
    if (version.created_by && String(version.created_by) === auth.userId || version.updated_by && String(version.updated_by) === auth.userId) {
      return {
        ok: false,
        status: 403,
        code: "PMS_PERMISSION_DENIED",
        message: "Maker-checker policy is enabled: a different super_admin must approve this version."
      };
    }
  }
  const contentHash = await computeCanonicalVersionContentHash(bundle);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const approvalComment = sanitizePlainText(payload.approval_comment || "Reviewed and approved.", 1e3);
  const { data: approvedVersion, error: appErr } = await adminSupabase.from("pms_pricing_versions").update({
    status: "APPROVED",
    approved_by: auth.userId,
    approved_at: nowIso,
    content_hash: contentHash,
    validation_summary: {
      ...version.validation_summary || {},
      approval_comment: approvalComment,
      approved_by: auth.userId,
      approved_at: nowIso,
      maker_checker_enforced: auth.governanceSettings.require_maker_checker
    }
  }).eq("id", versionId).select("*").maybeSingle();
  if (appErr || !approvedVersion) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: appErr?.message || "Failed recording version approval."
    };
  }
  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: versionId,
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "APPROVE_VERSION",
    entityType: "pms_pricing_versions",
    entityId: versionId,
    oldValues: { status: version.status },
    newValues: { status: "APPROVED", approved_by: auth.userId, approved_at: nowIso, content_hash: contentHash },
    reason: approvalComment,
    strict: true
  });
  if (!audit.ok) {
    return { ok: false, status: 500, code: "PMS_AUDIT_FAILURE", message: audit.error || "Audit logging failed." };
  }
  return {
    ok: true,
    status: 200,
    message: `Pricing version "${approvedVersion.version_code}" approved and locked for publication.`,
    data: {
      version: approvedVersion,
      content_hash: contentHash
    }
  };
};
var publishPricingVersion = async (adminSupabase, auth, payload) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }
  const bundle = await loadFullVersionBundle(adminSupabase, versionId);
  if (!bundle) {
    return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  }
  const version = bundle.version;
  if (version.status !== "APPROVED" && version.status !== "SCHEDULED") {
    return {
      ok: false,
      status: 409,
      code: "PMS_INVALID_STATE_TRANSITION",
      message: `Version must be APPROVED or SCHEDULED before publication (current: ${version.status}).`
    };
  }
  if (!version.approved_by || version.validation_status !== "PASSED" || Number(version.validation_error_count ?? 0) > 0) {
    return {
      ok: false,
      status: 400,
      code: "PMS_VALIDATION_FAILED",
      message: "Publication blocked: version lacks current validation or approval."
    };
  }
  const finalCheck = await evaluatePricingVersionRules(adminSupabase, bundle, {
    validationScope: "PUBLICATION",
    hideInternalRateLimits: auth.governanceSettings.hide_internal_rate_limits
  });
  if (finalCheck.validation_status !== "PASSED" || finalCheck.reconciliation.reconciliation_status === "FAILED") {
    return {
      ok: false,
      status: 400,
      code: "PMS_VALIDATION_FAILED",
      message: "Publication blocked during pre-flight verification against authoritative EFME/UOAMS rules.",
      details: finalCheck.results.filter((r) => r.severity === "ERROR")
    };
  }
  const now = /* @__PURE__ */ new Date();
  const nowIso = now.toISOString();
  const targetEffectiveIso = payload.effective_from || version.effective_from || nowIso;
  const effectiveMs = new Date(targetEffectiveIso).getTime();
  if (!Number.isFinite(effectiveMs)) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "Invalid effective_from timestamp." };
  }
  const contentHash = await computeCanonicalVersionContentHash(bundle);
  const pubComment = sanitizePlainText(payload.publication_comment || "Approved pricing publication.", 1e3);
  if (payload.schedule_only === true || effectiveMs > now.getTime() + 5e3) {
    if (effectiveMs <= now.getTime()) {
      return {
        ok: false,
        status: 400,
        code: "PMS_INVALID_INPUT",
        message: "Scheduled publication effective_from timestamp must be in the future."
      };
    }
    const { data: scheduledVer, error: schErr } = await adminSupabase.from("pms_pricing_versions").update({
      status: "SCHEDULED",
      effective_from: new Date(effectiveMs).toISOString(),
      scheduled_publish_at: new Date(effectiveMs).toISOString(),
      content_hash: contentHash,
      updated_by: auth.userId
    }).eq("id", versionId).select("*").maybeSingle();
    if (schErr || !scheduledVer) {
      return {
        ok: false,
        status: 500,
        code: "PMS_INTERNAL_ERROR",
        message: schErr?.message || "Failed scheduling publication."
      };
    }
    await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "SCHEDULE_PUBLICATION",
      entityType: "pms_pricing_versions",
      entityId: versionId,
      oldValues: { status: version.status },
      newValues: { status: "SCHEDULED", scheduled_publish_at: scheduledVer.scheduled_publish_at },
      reason: pubComment,
      strict: true
    });
    return {
      ok: true,
      status: 200,
      message: `Pricing version "${scheduledVer.version_code}" scheduled for ${scheduledVer.scheduled_publish_at}.`,
      data: {
        version: scheduledVer,
        publication: null,
        scheduled: true
      }
    };
  }
  const [{ data: prevActivePub }, { data: prevPublishedVersion }] = await Promise.all([
    adminSupabase.from("pms_pricing_publications").select("*").eq("publication_status", "ACTIVE").maybeSingle(),
    adminSupabase.from("pms_pricing_versions").select("*").eq("status", "PUBLISHED").maybeSingle()
  ]);
  try {
    if (prevActivePub?.id) {
      const { error: supPubErr } = await adminSupabase.from("pms_pricing_publications").update({
        publication_status: "SUPERSEDED",
        superseded_at: nowIso
      }).eq("id", prevActivePub.id);
      if (supPubErr) throw new Error(`Failed superseding active publication: ${supPubErr.message}`);
    }
    if (prevPublishedVersion?.id && prevPublishedVersion.id !== versionId) {
      const { error: supVerErr } = await adminSupabase.from("pms_pricing_versions").update({
        status: "SUPERSEDED",
        updated_by: auth.userId
      }).eq("id", prevPublishedVersion.id);
      if (supVerErr) throw new Error(`Failed superseding prior version: ${supVerErr.message}`);
    }
    const { data: publishedVersion, error: pubVerErr } = await adminSupabase.from("pms_pricing_versions").update({
      status: "PUBLISHED",
      published_by: auth.userId,
      published_at: nowIso,
      effective_from: targetEffectiveIso,
      content_hash: contentHash,
      updated_by: auth.userId
    }).eq("id", versionId).select("*").maybeSingle();
    if (pubVerErr || !publishedVersion) {
      throw new Error(pubVerErr?.message || "Failed setting PUBLISHED status on pricing version.");
    }
    const { data: newPub, error: insPubErr } = await adminSupabase.from("pms_pricing_publications").insert({
      pricing_version_id: versionId,
      publication_status: "ACTIVE",
      published_at: nowIso,
      published_by: auth.userId,
      content_hash: contentHash
    }).select("*").maybeSingle();
    if (insPubErr || !newPub) {
      throw new Error(insPubErr?.message || "Failed creating active publication record.");
    }
    if (prevActivePub?.id) {
      await adminSupabase.from("pms_pricing_publications").update({ superseded_by_publication_id: newPub.id }).eq("id", prevActivePub.id);
    }
    invalidatePublicPricingCache();
    const audit = await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "PUBLISH_VERSION",
      entityType: "pms_pricing_publications",
      entityId: String(newPub.id),
      oldValues: prevPublishedVersion ? { superseded_version_id: prevPublishedVersion.id, superseded_version_code: prevPublishedVersion.version_code } : null,
      newValues: {
        publication_id: newPub.id,
        pricing_version_id: versionId,
        version_code: publishedVersion.version_code,
        published_at: nowIso,
        content_hash: contentHash
      },
      reason: pubComment,
      strict: true
    });
    if (!audit.ok) {
      throw new Error(audit.error || "Mandatory publication audit logging failed.");
    }
    return {
      ok: true,
      status: 200,
      message: `Pricing version "${publishedVersion.version_code}" is now LIVE and published.`,
      data: {
        version: publishedVersion,
        publication: newPub,
        superseded_version_id: prevPublishedVersion?.id ?? null,
        scheduled: false
      }
    };
  } catch (err) {
    try {
      if (prevPublishedVersion?.id && prevPublishedVersion.id !== versionId) {
        await adminSupabase.from("pms_pricing_versions").update({ status: "PUBLISHED" }).eq("id", prevPublishedVersion.id);
      }
      if (prevActivePub?.id) {
        await adminSupabase.from("pms_pricing_publications").update({ publication_status: "ACTIVE", superseded_at: null }).eq("id", prevActivePub.id);
      }
    } catch {
    }
    await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "PUBLISH_VERSION",
      entityType: "pms_pricing_publications",
      entityId: versionId,
      result: "FAILED",
      reason: err?.message || "Publication failed."
    });
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: err?.message || "Atomic publication failed; previous publication state preserved."
    };
  }
};
var withdrawPricingPublication = async (adminSupabase, auth, payload) => {
  const reason = sanitizePlainText(payload.withdrawal_reason, 1e3);
  if (!reason || reason.length < 5) {
    return {
      ok: false,
      status: 400,
      code: "PMS_INVALID_INPUT",
      message: "withdrawal_reason (minimum 5 characters) is mandatory when withdrawing a public publication."
    };
  }
  let activePub = null;
  if (payload.publication_id) {
    const { data } = await adminSupabase.from("pms_pricing_publications").select("*").eq("id", String(payload.publication_id)).maybeSingle();
    activePub = data;
  } else if (payload.pricing_version_id) {
    const { data } = await adminSupabase.from("pms_pricing_publications").select("*").eq("pricing_version_id", String(payload.pricing_version_id)).eq("publication_status", "ACTIVE").maybeSingle();
    activePub = data;
  } else {
    const { data } = await adminSupabase.from("pms_pricing_publications").select("*").eq("publication_status", "ACTIVE").maybeSingle();
    activePub = data;
  }
  if (!activePub) {
    return {
      ok: false,
      status: 404,
      code: "PMS_NO_ACTIVE_PUBLICATION",
      message: "No matching active publication found to withdraw."
    };
  }
  if (activePub.publication_status !== "ACTIVE") {
    return {
      ok: false,
      status: 409,
      code: "PMS_INVALID_STATE_TRANSITION",
      message: `Publication is not ACTIVE (current status: ${activePub.publication_status}).`
    };
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const { data: withdrawnPub, error: pubErr } = await adminSupabase.from("pms_pricing_publications").update({
    publication_status: "WITHDRAWN",
    withdrawn_at: nowIso,
    withdrawn_by: auth.userId,
    withdrawal_reason: reason
  }).eq("id", activePub.id).select("*").maybeSingle();
  if (pubErr || !withdrawnPub) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: pubErr?.message || "Failed withdrawing publication."
    };
  }
  const { data: withdrawnVer, error: verErr } = await adminSupabase.from("pms_pricing_versions").update({
    status: "WITHDRAWN",
    withdrawn_at: nowIso,
    withdrawn_by: auth.userId,
    withdrawal_reason: reason,
    updated_by: auth.userId
  }).eq("id", activePub.pricing_version_id).select("*").maybeSingle();
  if (verErr || !withdrawnVer) {
    return {
      ok: false,
      status: 500,
      code: "PMS_INTERNAL_ERROR",
      message: verErr?.message || "Publication marked withdrawn, but version status update failed."
    };
  }
  invalidatePublicPricingCache();
  const audit = await recordPmsAuditEvent(adminSupabase, {
    pricingVersionId: String(activePub.pricing_version_id),
    actorUserId: auth.userId,
    actorRole: auth.callerRole,
    actionType: "WITHDRAW_PUBLICATION",
    entityType: "pms_pricing_publications",
    entityId: String(activePub.id),
    oldValues: { publication_status: "ACTIVE", version_status: "PUBLISHED" },
    newValues: { publication_status: "WITHDRAWN", version_status: "WITHDRAWN", withdrawn_at: nowIso },
    reason,
    strict: true
  });
  if (!audit.ok) {
    return { ok: false, status: 500, code: "PMS_AUDIT_FAILURE", message: audit.error || "Audit failed." };
  }
  return {
    ok: true,
    status: 200,
    message: `Publication "${withdrawnVer.version_code}" withdrawn. No previous version was silently reactivated.`,
    data: {
      publication: withdrawnPub,
      version: withdrawnVer
    }
  };
};
var transitionPricingVersionState = async (adminSupabase, auth, payload) => {
  const versionId = String(payload.pricing_version_id || "").trim();
  if (!versionId) {
    return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "pricing_version_id is required." };
  }
  const { data: version, error: fetchErr } = await adminSupabase.from("pms_pricing_versions").select("*").eq("id", versionId).maybeSingle();
  if (fetchErr) return { ok: false, status: 500, code: "PMS_DATA_RETRIEVAL_FAILED", message: fetchErr.message };
  if (!version) return { ok: false, status: 404, code: "PMS_VERSION_NOT_FOUND", message: "Pricing version not found." };
  if (payload.target_action === "RESTORE_AS_DRAFT") {
    const newCode = payload.new_version_code?.trim() || `${version.version_code}-restored-${Date.now().toString().slice(-4)}`;
    const newName = payload.new_version_name?.trim() || `${version.version_name} (Restored Draft)`;
    return await createOrClonePricingVersion(adminSupabase, auth, {
      version_code: newCode,
      version_name: newName,
      currency_code: version.currency_code,
      change_summary: `Restored into new DRAFT from ${version.version_code} (${version.status}).`,
      clone_from_version_id: versionId
    });
  }
  if (payload.target_action === "REVERT_TO_DRAFT") {
    if (!["VALIDATED", "APPROVED", "SCHEDULED"].includes(String(version.status))) {
      return {
        ok: false,
        status: 409,
        code: "PMS_INVALID_STATE_TRANSITION",
        message: `Only VALIDATED, APPROVED, or SCHEDULED versions can be reverted to DRAFT (current: ${version.status}).`
      };
    }
    const { data: reverted, error } = await adminSupabase.from("pms_pricing_versions").update({
      status: "DRAFT",
      validation_status: "STALE",
      approved_by: null,
      approved_at: null,
      scheduled_publish_at: null,
      updated_by: auth.userId
    }).eq("id", versionId).select("*").maybeSingle();
    if (error || !reverted) {
      return { ok: false, status: 500, code: "PMS_INTERNAL_ERROR", message: error?.message || "Revert failed." };
    }
    await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "REVERT_TO_DRAFT",
      entityType: "pms_pricing_versions",
      entityId: versionId,
      oldValues: { status: version.status },
      newValues: { status: "DRAFT", validation_status: "STALE" },
      reason: sanitizePlainText(payload.reason || "Reopened for draft editing.", 500),
      strict: true
    });
    return { ok: true, status: 200, message: `Version "${reverted.version_code}" reverted to DRAFT.`, data: reverted };
  }
  if (payload.target_action === "ARCHIVE") {
    if (!["DRAFT", "VALIDATED", "APPROVED", "SUPERSEDED", "WITHDRAWN"].includes(String(version.status))) {
      return {
        ok: false,
        status: 409,
        code: "PMS_INVALID_STATE_TRANSITION",
        message: `Cannot archive version in status "${version.status}".`
      };
    }
    const { data: archived, error } = await adminSupabase.from("pms_pricing_versions").update({
      status: "ARCHIVED",
      updated_by: auth.userId
    }).eq("id", versionId).select("*").maybeSingle();
    if (error || !archived) {
      return { ok: false, status: 500, code: "PMS_INTERNAL_ERROR", message: error?.message || "Archive failed." };
    }
    await recordPmsAuditEvent(adminSupabase, {
      pricingVersionId: versionId,
      actorUserId: auth.userId,
      actorRole: auth.callerRole,
      actionType: "ARCHIVE_VERSION",
      entityType: "pms_pricing_versions",
      entityId: versionId,
      oldValues: { status: version.status },
      newValues: { status: "ARCHIVED" },
      reason: sanitizePlainText(payload.reason || "Archived pricing version.", 500),
      strict: true
    });
    return { ok: true, status: 200, message: `Version "${archived.version_code}" archived.`, data: archived };
  }
  return { ok: false, status: 400, code: "PMS_INVALID_INPUT", message: "Unsupported transition action." };
};

// supabase/functions/_shared/pms/adminRouter.ts
var resolveRequiredPermissionForAction = (action, payload) => {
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
var toHttpResponse = (res) => {
  if (res.ok) {
    return jsonOk(res.data ?? null, res.message, res.status || 200);
  }
  return jsonErr(
    res.code || "PMS_INTERNAL_ERROR",
    res.message,
    res.status || 400,
    res.details || []
  );
};
var handlePmsAdminRequest = async (req, adminSupabase, anonKey) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: PMS_CORS_HEADERS });
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return jsonErr("PMS_INVALID_INPUT", "Only GET and POST requests are supported.", 405);
  }
  let action = "get-pms-admin-data";
  let payload = {};
  if (req.method === "GET") {
    const url = new URL(req.url);
    action = url.searchParams.get("action") || "get-pms-admin-data";
    payload = {
      pricing_version_id: url.searchParams.get("pricing_version_id") || void 0,
      auto_seed: url.searchParams.get("auto_seed") === "true"
    };
  } else {
    let body;
    try {
      body = await req.json();
    } catch {
      return jsonErr("PMS_INVALID_INPUT", "Request body must be valid JSON.", 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonErr("PMS_INVALID_INPUT", "Request body must be a JSON object.", 400);
    }
    action = String(body?.action || "get-pms-admin-data").trim();
    payload = body?.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? body.payload : body;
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
  } catch (err) {
    return jsonErr(
      "PMS_INTERNAL_ERROR",
      err?.message || "Unexpected internal PMS admin failure.",
      500
    );
  }
};

// .tmp-pms-admin-entry.ts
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
    return jsonErr("PMS_INTERNAL_ERROR", "Server configuration incomplete for Pricing Management service.", 500, [], { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  }
  const adminSupabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return await handlePmsAdminRequest(req, adminSupabase, anonKey);
});
