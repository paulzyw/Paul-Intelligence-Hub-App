import {
  ALL_FUIM_EVENT_TYPES,
  INTERNAL_FUIM_FEATURE_IDS,
  INTERNAL_FUIM_ROLES,
  type FuimAdminAuthContext,
  type FuimHandlerResult,
  type SupabaseAdminLike
} from "./types.ts";
import {
  cleanOptionalFilterText,
  cleanOptionalUuid,
  getPtTodayDateStr,
  isValidUuid,
  resolveFuimDateWindow
} from "./utils.ts";

const CANONICAL_ROLES: Array<{ role: string; label: string; is_internal: boolean }> = [
  { role: "free_user", label: "Free User", is_internal: false },
  { role: "paid_user", label: "Paid User", is_internal: false },
  { role: "super_paid_user", label: "Super Paid User", is_internal: false },
  { role: "enterprise_user", label: "Enterprise User", is_internal: false },
  { role: "strategic_partner", label: "Strategic Partner", is_internal: true },
  { role: "revos_admin", label: "RevOS Admin", is_internal: true },
  { role: "super_admin", label: "Super Admin", is_internal: true }
];

const parseIncludeInternal = (payload: Record<string, any> = {}): boolean => {
  return payload?.include_internal === true || String(payload?.include_internal || "").toLowerCase() === "true";
};

const validateOptionalUuidParam = (
  payload: Record<string, any>,
  key: string,
  label: string
): { ok: true; value: string | null } | { ok: false; result: FuimHandlerResult } => {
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

export const handleGetFilterMetadata = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;

  const [{ data: featureRows, error: featErr }, { data: orgRows, error: orgErr }] = await Promise.all([
    adminSupabase
      .from("feature_catalog")
      .select("id, feature_key, feature_name, category, display_order")
      .order("display_order", { ascending: true }),
    adminSupabase
      .from("organizations")
      .select("id, name, org_type, status")
      .order("name", { ascending: true })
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

  let organizationalUnits: Array<Record<string, unknown>> = [];
  if (orgCheck.value) {
    const { data: unitRows } = await adminSupabase
      .from("organization_units")
      .select("id, organization_id, parent_unit_id, name, unit_type, status")
      .eq("organization_id", orgCheck.value)
      .order("name", { ascending: true });
    organizationalUnits = Array.isArray(unitRows) ? unitRows : [];
  }

  const features = (Array.isArray(featureRows) ? featureRows : []).map((f: any) => ({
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

export const handleGetOverview = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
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

  const { data, error } = await adminSupabase.rpc("get_fuim_overview", {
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
      message: error.message || "Failed to execute get_fuim_overview RPC."
    };
  }

  return {
    ok: true,
    status: 200,
    message: "Loaded FUIM executive overview.",
    data: {
      ...(data && typeof data === "object" ? data : {}),
      date_range: win.dateRange
    }
  };
};

export const handleGetFeatureAnalytics = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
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
      ...(data && typeof data === "object" ? data : {}),
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};

export const handleGetHeatmapMatrix = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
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
      ...(data && typeof data === "object" ? data : {}),
      date_range: win.dateRange,
      timezone: "America/Los_Angeles",
      include_internal: includeInternal
    }
  };
};

export const handleGetAccountTierAnalytics = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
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
      ...(data && typeof data === "object" ? data : {}),
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};

export const handleGetOrganizationAnalytics = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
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
      ...(data && typeof data === "object" ? data : {}),
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};

export const handleGetUserAnalytics = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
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
      ...(data && typeof data === "object" ? data : {}),
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};

export const handleGetUserDetail = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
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

export const handleListAuditEvents = async (
  adminSupabase: SupabaseAdminLike,
  _auth: FuimAdminAuthContext,
  payload: Record<string, any> = {}
): Promise<FuimHandlerResult> => {
  const orgCheck = validateOptionalUuidParam(payload, "organization_id", "organization_id");
  if (!orgCheck.ok) return orgCheck.result;
  const userCheck = validateOptionalUuidParam(payload, "user_id", "user_id");
  if (!userCheck.ok) return userCheck.result;

  const eventType = cleanOptionalFilterText(payload?.event_type);
  if (eventType && !ALL_FUIM_EVENT_TYPES.includes(eventType.toUpperCase() as any)) {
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
      ...(data && typeof data === "object" ? data : {}),
      date_range: win.dateRange,
      include_internal: includeInternal
    }
  };
};
