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

const isMissingOverviewFeatureParamError = (error: any): boolean => {
  const code = String(error?.code || "");
  const msg = String(error?.message || "");
  return (
    code === "PGRST202" ||
    /could not find the function.*get_fuim_overview/i.test(msg) ||
    /p_feature_id/i.test(msg)
  );
};

const addIsoDays = (isoDate: string, deltaDays: number): string => {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ms)) return isoDate;
  return new Date(ms + deltaDays * 86_400_000).toISOString().slice(0, 10);
};

const buildFilteredOverviewFallback = async (
  adminSupabase: SupabaseAdminLike,
  opts: {
    startDatePt: string;
    endDatePt: string;
    orgId: string | null;
    unitId: string | null;
    role: string | null;
    category: string | null;
    featureId: string;
    includeInternal: boolean;
  }
): Promise<Record<string, unknown>> => {
  const startMs = Date.parse(`${opts.startDatePt}T00:00:00Z`);
  const endMs = Date.parse(`${opts.endDatePt}T00:00:00Z`);
  const spanDays =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1)
      : 30;
  const prevEndPt = addIsoDays(opts.startDatePt, -1);
  const prevStartPt = addIsoDays(opts.startDatePt, -spanDays);

  let catalogQuery = adminSupabase
    .from("feature_catalog")
    .select("id, feature_key, feature_name, category, display_order")
    .eq("id", opts.featureId);
  if (opts.category) catalogQuery = catalogQuery.eq("category", opts.category);
  const { data: catalogRows, error: catalogErr } = await catalogQuery;
  if (catalogErr) throw catalogErr;

  const eligibleFeatures = (Array.isArray(catalogRows) ? catalogRows : []).filter(
    (f: any) => opts.includeInternal || !INTERNAL_FUIM_FEATURE_IDS.has(String(f.id))
  );
  const eligibleIds = new Set(eligibleFeatures.map((f: any) => String(f.id)));
  const featureMeta = eligibleFeatures[0] || null;

  let entitledUsersCount = 0;
  if (featureMeta && typeof adminSupabase.rpc === "function") {
    const { data: entitledRows, error: entitledErr } = await adminSupabase.rpc(
      "get_fuim_entitled_users_map",
      {
        p_end_date: opts.endDatePt,
        p_org_id: opts.orgId,
        p_role: opts.role,
        p_include_internal: opts.includeInternal
      }
    );
    if (!entitledErr && Array.isArray(entitledRows)) {
      const match = entitledRows.find(
        (r: any) => String(r?.feature_id || "") === opts.featureId
      );
      entitledUsersCount = Number(match?.entitled_users_count || 0);
    }
  }

  const allEvents: any[] = [];
  if (eligibleIds.size > 0) {
    const pageSize = 1000;
    let offset = 0;
    while (offset < 20_000) {
      let evQuery = adminSupabase
        .from("feature_usage_events")
        .select(
          "id, event_ts, pt_date, feature_id, event_type, execution_status, denial_reason, action_name, user_id, user_role, organization_id, organizational_unit_id, is_internal_actor, ai_credits_used"
        )
        .eq("feature_id", opts.featureId)
        .gte("pt_date", prevStartPt)
        .lte("pt_date", opts.endDatePt)
        .order("event_ts", { ascending: false })
        .range(offset, offset + pageSize - 1);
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

  const currentEvents = allEvents.filter(
    (e) => e.pt_date >= opts.startDatePt && e.pt_date <= opts.endDatePt
  );
  const prevEvents = allEvents.filter(
    (e) => e.pt_date >= prevStartPt && e.pt_date <= prevEndPt
  );

  let executeEvents = 0;
  let deniedEvents = 0;
  let failedEvents = 0;
  let totalAiCredits = 0;
  const activeUserSet = new Set<string>();
  const nonDeniedUserSet = new Set<string>();
  const activeOrgSet = new Set<string>();
  const usedFeatureSet = new Set<string>();
  const dayMap = new Map<
    string,
    {
      total_events: number;
      execute_events: number;
      view_access_events: number;
      export_events: number;
      denied_events: number;
      users: Set<string>;
    }
  >();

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
          users: new Set<string>()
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

  const prevUserSet = new Set<string>();
  for (const e of prevEvents) {
    if (e.user_id) prevUserSet.add(String(e.user_id));
  }

  const dailyTrend: Array<Record<string, unknown>> = [];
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
  const adoptionRatePct =
    entitledUsersCount > 0
      ? Number(Math.min(100, (nonDeniedUserSet.size / entitledUsersCount) * 100).toFixed(2))
      : 0;

  const featureSummaryRows = featureMeta
    ? [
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
      ]
    : [];

  const categoryBreakdown = featureMeta
    ? [
        {
          category: String(featureMeta.category || "Uncategorized"),
          catalog_features: 1,
          total_events: totalEvents,
          unique_users: activeUserSet.size
        }
      ]
    : [];

  const anomalyRaw = currentEvents
    .filter((e) => String(e.event_type || "") === "DENIED" || String(e.execution_status || "") === "failed")
    .slice(0, 15);

  const anomalyUserIds = Array.from(new Set(anomalyRaw.map((e) => e.user_id).filter(Boolean)));
  const anomalyOrgIds = Array.from(new Set(anomalyRaw.map((e) => e.organization_id).filter(Boolean)));
  const userEmailMap = new Map<string, string>();
  const orgNameMap = new Map<string, string>();

  if (anomalyUserIds.length > 0) {
    const { data: profRows } = await adminSupabase
      .from("profiles")
      .select("id, email")
      .in("id", anomalyUserIds);
    for (const p of Array.isArray(profRows) ? profRows : []) {
      if (p?.id && p?.email) userEmailMap.set(String(p.id), String(p.email));
    }
  }
  if (anomalyOrgIds.length > 0) {
    const { data: orgRows } = await adminSupabase
      .from("organizations")
      .select("id, name")
      .in("id", anomalyOrgIds);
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
    user_email:
      (e.user_id && userEmailMap.get(String(e.user_id))) ||
      (e.user_id ? String(e.user_id) : "Unknown"),
    user_role: e.user_role,
    organization_id: e.organization_id ?? null,
    organization_name:
      (e.organization_id && orgNameMap.get(String(e.organization_id))) || "Personal"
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
      denial_rate_pct:
        totalEvents > 0 ? Number(((deniedEvents / totalEvents) * 100).toFixed(2)) : 0,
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
  const featureId = cleanOptionalFilterText(payload?.feature_id);

  const rpcArgs: Record<string, unknown> = {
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
      } catch (fallbackErr: any) {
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
