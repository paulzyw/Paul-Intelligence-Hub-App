import type { MonitoringAuthContext, MonitoringHandlerResult, SupabaseAdminLike } from "./types.ts";
import {
  calculateOrgMonthlyAiCreditConsumption,
  computeUtilization,
  getPtMonthStr,
  getPtTodayDateStr,
  getRecentPtDays,
  getRecentPtMonths,
  maxRiskBand,
  resolveDateWindow,
  resolveLogPricingMetrics,
  sortCreditDefinitionsAdminPriority,
  toPtDateStr,
  toPtMonthStr,
  type RiskBand
} from "./utils.ts";

export interface NormalizedOrgUsageRow {
  organization_id: string;
  name: string;
  org_type: "Enterprise" | "Personal";
  status: string;
  plan_code: string;
  plan_name: string;
  subscription_status: string;
  owner_user_id: string | null;
  owner_email: string;
  owner_name: string;
  owner_role: string;
  purchased_licenses: number;
  active_seats_allocated: number;
  active_members_count: number;
  ai_credit_pool: number;
  ai_credits_used: number;
  ai_credit_pct: number;
  ai_credit_band: RiskBand;
  input_token_per_month: number;
  output_token_per_month: number;
  estimated_ai_cost_usd_month: number;
  ai_credit_reset_month: string;
  is_stale_month: boolean;
  gtmos: ReturnType<typeof computeUtilization>;
  leads: ReturnType<typeof computeUtilization>;
  pipeline: ReturnType<typeof computeUtilization>;
  ve: ReturnType<typeof computeUtilization>;
  seats: ReturnType<typeof computeUtilization>;
  retention_days: number;
  expires_at: string | null;
  days_until_expiry: number | null;
  storage_estimated_db_bytes: number;
  storage_object_bytes: number;
  storage_total_bytes: number;
  storage_records_count: number;
  highest_risk_band: RiskBand;
  created_at: string;
}

export const buildUserLookup = (profiles: any[] = [], revosProfiles: any[] = []) => {
  const byId = new Map<
    string,
    { id: string; email: string; full_name: string; role: string; org_id: string | null; account_status: string; expiration_date: string | null }
  >();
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

const PERSONAL_ROLE_PLAN_FALLBACK: Record<string, { plan_code: string; plan_name: string }> = {
  free_user: { plan_code: "personal_free", plan_name: "Personal Free" },
  paid_user: { plan_code: "personal_paid", plan_name: "Personal Paid" },
  super_paid_user: { plan_code: "personal_super_paid", plan_name: "Personal Super Paid" },
  strategic_partner: { plan_code: "personal_strategic_partner", plan_name: "Personal Strategic Partner" },
  revos_admin: { plan_code: "personal_revos_admin", plan_name: "Personal RevOS Admin" },
  super_admin: { plan_code: "personal_super_admin", plan_name: "Personal Super Admin" }
};

export const resolveAuthoritativeOrgPlan = (params: {
  orgType: "Enterprise" | "Personal";
  ownerRole?: string | null;
  subPlanCode?: string | null;
  subPlanName?: string | null;
  pmsPlans?: Array<{ plan_code?: string; internal_plan_name?: string; efme_role_key?: string; account_category?: string }>;
}): { plan_code: string; plan_name: string } => {
  const rawCode = String(params.subPlanCode || "").trim();
  const rawName = String(params.subPlanName || "").trim();
  const normRole = String(params.ownerRole || "").trim().toLowerCase();

  if (params.orgType === "Personal") {
    const isStaleEnterprise = /enterprise/i.test(rawName) || /enterprise/i.test(rawCode);
    const isGenericPersonal =
      !rawName || ["personal workspace", "personal free", "personal"].includes(rawName.toLowerCase());

    if (isStaleEnterprise || isGenericPersonal) {
      const pmsMatch = (params.pmsPlans || []).find(
        (p) =>
          String(p?.efme_role_key || "").trim().toLowerCase() === normRole &&
          String(p?.account_category || "").trim().toLowerCase() !== "enterprise"
      );
      if (pmsMatch?.internal_plan_name) {
        const cleanLabel = String(pmsMatch.internal_plan_name).trim();
        const prefixed = /^personal/i.test(cleanLabel) ? cleanLabel : `Personal · ${cleanLabel}`;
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

  // Enterprise organization
  const isStalePersonal = !rawName || /personal/i.test(rawName) || /personal/i.test(rawCode);
  if (isStalePersonal) {
    return { plan_code: "enterprise_standard", plan_name: "Enterprise Standard" };
  }
  return {
    plan_code: rawCode || "enterprise_standard",
    plan_name: rawName
  };
};

export const buildOrgDirectoryRows = async (
  adminSupabase: SupabaseAdminLike,
  now: Date = new Date()
): Promise<{
  rows: NormalizedOrgUsageRow[];
  sortedDefs: any[];
  currentPtMonth: string;
  userMap: ReturnType<typeof buildUserLookup>;
  rawOrgs: any[];
  rawSubs: any[];
  rawMemberships: any[];
  rawAllocations: any[];
  rawRevosProfiles: any[];
}> => {
  const currentPtMonth = getPtMonthStr(now);
  const todayPt = getPtTodayDateStr(now);

  const safePmsPlansQuery = Promise.resolve(
    adminSupabase
      .from("pms_account_plans")
      .select("plan_code, internal_plan_name, efme_role_key, account_category")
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

  const pmsPlans = Array.isArray((pmsPlansRes as any)?.data) ? (pmsPlansRes as any).data : [];
  const latestSnapId = Array.isArray(latestStorageHeader) && latestStorageHeader[0]?.id ? String(latestStorageHeader[0].id) : null;
  let orgStorageRows: any[] = [];
  if (latestSnapId) {
    const { data: oss } = await adminSupabase
      .from("org_storage_snapshots")
      .select("*")
      .eq("snapshot_id", latestSnapId);
    orgStorageRows = oss || [];
  }

  const userMap = buildUserLookup(profiles || [], revosProfiles || []);
  const sortedDefs = sortCreditDefinitionsAdminPriority(creditDefs || [], revosProfiles || []);

  const subByOrg = new Map<string, any>();
  for (const s of subs || []) {
    if (s?.organization_id) subByOrg.set(String(s.organization_id), s);
  }

  const activeMembersByOrg = new Map<string, number>();
  for (const m of memberships || []) {
    if (m?.organization_id && m?.status === "active") {
      const k = String(m.organization_id);
      activeMembersByOrg.set(k, (activeMembersByOrg.get(k) || 0) + 1);
    }
  }

  const activeSeatsByOrg = new Map<string, number>();
  for (const a of allocations || []) {
    if (a?.organization_id && a?.status === "active") {
      const k = String(a.organization_id);
      activeSeatsByOrg.set(k, (activeSeatsByOrg.get(k) || 0) + 1);
    }
  }

  const storageByOrg = new Map<string, any>();
  for (const st of orgStorageRows || []) {
    if (st?.organization_id) storageByOrg.set(String(st.organization_id), st);
  }

  const todayMs = Date.parse(`${todayPt}T00:00:00Z`);

  const rows: NormalizedOrgUsageRow[] = (orgs || []).map((org: any) => {
    const orgId = String(org.id);
    const orgType: "Enterprise" | "Personal" = org.org_type === "Enterprise" ? "Enterprise" : "Personal";
    const sub = subByOrg.get(orgId) || {};
    const ownerId = org.owner_user_id ? String(org.owner_user_id) : null;
    const owner = ownerId ? userMap.get(ownerId) : undefined;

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

    const purchasedLicenses =
      orgType === "Personal" ? 1 : Math.max(1, Number(sub.purchased_licenses ?? 1));
    const activeMembers = activeMembersByOrg.get(orgId) || 0;
    const activeSeats =
      orgType === "Enterprise"
        ? activeSeatsByOrg.get(orgId) || 0
        : Math.min(1, Math.max(1, activeSeatsByOrg.get(orgId) || activeMembers || 1));
    const seats = computeUtilization(activeSeats, purchasedLicenses);

    const resolvedPlan = resolveAuthoritativeOrgPlan({
      orgType,
      ownerRole: owner?.role || null,
      subPlanCode: sub.plan_code,
      subPlanName: sub.plan_name,
      pmsPlans
    });

    const expiresAt = sub.expires_at
      ? String(sub.expires_at).slice(0, 10)
      : owner?.expiration_date || null;
    let daysUntilExpiry: number | null = null;
    if (expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(expiresAt) && Number.isFinite(todayMs)) {
      const expMs = Date.parse(`${expiresAt}T00:00:00Z`);
      if (Number.isFinite(expMs)) {
        daysUntilExpiry = Math.ceil((expMs - todayMs) / 86_400_000);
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
      owner_name: owner?.full_name || owner?.email || "—",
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

// =============================================================================
// 1. GET-OVERVIEW
// =============================================================================
export const handleGetOverview = async (
  adminSupabase: SupabaseAdminLike,
  _auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const now = new Date();
  const win = resolveDateWindow({ date_range: payload?.date_range || "30d", ...payload }, now);
  const orgFilter = String(payload?.organization_id || "").trim();

  const directory = await buildOrgDirectoryRows(adminSupabase, now);
  const orgRows = orgFilter
    ? directory.rows.filter((r) => r.organization_id === orgFilter)
    : directory.rows;

  const orgNameMap = new Map(directory.rows.map((r) => [r.organization_id, r.name]));

  let logsQuery = adminSupabase
    .from("gemini_usage_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (win.startIso) logsQuery = logsQuery.gte("created_at", win.startIso);
  if (win.endIso) logsQuery = logsQuery.lte("created_at", win.endIso);
  if (orgFilter) logsQuery = logsQuery.eq("org_id", orgFilter);

  let summariesQuery = adminSupabase
    .from("ai_credit_period_summaries")
    .select("*")
    .order("period_month", { ascending: true });
  if (orgFilter) summariesQuery = summariesQuery.eq("organization_id", orgFilter);

  let allTimeLogsPromise: Promise<{ data: any[] | null }>;
  if (win.dateRange === "all") {
    allTimeLogsPromise = Promise.resolve({ data: null });
  } else {
    let allTimeLogsQuery = adminSupabase
      .from("gemini_usage_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10000);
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
    (p: any) =>
      p?.is_active !== false &&
      String(p?.account_status || "active").toLowerCase() === "active" &&
      (!orgFilter || String(p?.org_id || "") === orgFilter)
  ).length;
  const totalUsers = (directory.rawRevosProfiles || []).filter(
    (p: any) => !orgFilter || String(p?.org_id || "") === orgFilter
  ).length;

  let requestsInWindow = 0;
  let blockedInWindow = 0;
  let errorInWindow = 0;
  let costInWindow = 0;
  let creditsInWindow = 0;

  const dailyBuckets = new Map<
    string,
    {
      date_pt: string;
      requests: number;
      blocked_requests: number;
      input_tokens: number;
      output_tokens: number;
      credits_consumed: number;
      cost_usd: number;
    }
  >();

  const overviewDaysAnchor =
    win.dateRange === "custom" ? new Date(`${win.endDatePt}T12:00:00-08:00`) : now;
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

  const allTimeSourceLogs = win.dateRange === "all" ? (usageLogs || []) : (allTimeUsageLogsRaw || []);
  const allTimeDailyBuckets = new Map<
    string,
    {
      date_pt: string;
      requests: number;
      blocked_requests: number;
      input_tokens: number;
      output_tokens: number;
      credits_consumed: number;
      cost_usd: number;
    }
  >();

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
  let dailyAiTrendAllTime = recordedDatesSorted.map((d) => allTimeDailyBuckets.get(d)!);
  if (recordedDatesSorted.length >= 2) {
    const firstMs = Date.parse(`${recordedDatesSorted[0]}T12:00:00Z`);
    const lastMs = Date.parse(`${recordedDatesSorted[recordedDatesSorted.length - 1]}T12:00:00Z`);
    const spanDays = Number.isFinite(firstMs) && Number.isFinite(lastMs)
      ? Math.round((lastMs - firstMs) / 86_400_000) + 1
      : 0;
    if (spanDays >= 2 && spanDays <= 730) {
      const filled: typeof dailyAiTrendAllTime = [];
      for (let i = 0; i < spanDays; i++) {
        const dt = new Date(firstMs + i * 86_400_000).toISOString().slice(0, 10);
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
  const monthlyMap = new Map<
    string,
    {
      period_month: string;
      credits_consumed: number;
      ai_credit_limit: number;
      input_tokens: number;
      output_tokens: number;
      cost_usd: number;
      requests: number;
      is_live_current_month: boolean;
    }
  >();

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
    const entry = monthlyMap.get(pm)!;
    entry.credits_consumed = Number((entry.credits_consumed + Number(s.ai_credits_consumed_snapshot || 0)).toFixed(4));
    entry.ai_credit_limit = Number((entry.ai_credit_limit + Number(s.ai_credit_limit_snapshot || 0)).toFixed(4));
    entry.input_tokens += Number(s.input_tokens_snapshot || 0);
    entry.output_tokens += Number(s.output_tokens_snapshot || 0);
    entry.cost_usd = Number((entry.cost_usd + Number(s.total_cost_usd_snapshot || 0)).toFixed(6));
    entry.requests += Number(s.total_requests_snapshot || 0);
  }

  const liveMonthEntry = monthlyMap.get(win.currentPtMonth);
  if (liveMonthEntry) {
    const currentMonthLogs = (usageLogs || []).filter((l: any) => toPtMonthStr(l?.created_at) === win.currentPtMonth);
    liveMonthEntry.credits_consumed = totalAiConsumed;
    liveMonthEntry.ai_credit_limit = totalAiEntitled;
    liveMonthEntry.input_tokens = totalInputTokensMonth;
    liveMonthEntry.output_tokens = totalOutputTokensMonth;
    liveMonthEntry.cost_usd = totalCostUsdMonth;
    liveMonthEntry.requests = currentMonthLogs.length;
  }

  // All recorded months (archives + unarchived historical log months + live current month)
  type MonthlyTrendEntry = {
    period_month: string;
    credits_consumed: number;
    ai_credit_limit: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    requests: number;
    is_live_current_month: boolean;
  };
  const allTimeMonthlyMap = new Map<string, MonthlyTrendEntry>();
  const ensureMonthEntry = (pm: string): MonthlyTrendEntry => {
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

  const archivedMonthsSet = new Set<string>();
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

  // Include any historical months from logs that do not have an archive row yet (avoid double counting archived months)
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

  // Always include live current PT month totals
  const liveAllTimeMonth = ensureMonthEntry(win.currentPtMonth);
  const currentMonthAllTimeLogsCount = allTimeSourceLogs.filter(
    (l: any) => toPtMonthStr(l?.created_at) === win.currentPtMonth
  ).length;
  liveAllTimeMonth.credits_consumed = totalAiConsumed;
  liveAllTimeMonth.ai_credit_limit = totalAiEntitled;
  liveAllTimeMonth.input_tokens = totalInputTokensMonth;
  liveAllTimeMonth.output_tokens = totalOutputTokensMonth;
  liveAllTimeMonth.cost_usd = totalCostUsdMonth;
  liveAllTimeMonth.requests = currentMonthAllTimeLogsCount;

  const sortedRecordedMonths = Array.from(allTimeMonthlyMap.keys()).sort((a, b) => a.localeCompare(b));
  let monthlyAiTrendAllTime: MonthlyTrendEntry[] = sortedRecordedMonths.map((m) => allTimeMonthlyMap.get(m)!);
  if (sortedRecordedMonths.length >= 2) {
    const [sYr, sMo] = sortedRecordedMonths[0].split("-").map(Number);
    const [eYr, eMo] = sortedRecordedMonths[sortedRecordedMonths.length - 1].split("-").map(Number);
    const spanMonths = (eYr - sYr) * 12 + (eMo - sMo) + 1;
    if (spanMonths >= 2 && spanMonths <= 120) {
      const filledMonths: MonthlyTrendEntry[] = [];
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
    (r) =>
      r.highest_risk_band === "warning" ||
      r.highest_risk_band === "critical" ||
      r.highest_risk_band === "exhausted" ||
      (r.days_until_expiry !== null && r.days_until_expiry <= 14)
  );
  const exhaustedOrgs = orgRows.filter((r) => r.highest_risk_band === "exhausted");

  const unresolvedAlerts = (reconLogs || []).filter((l: any) => !l?.resolved_at && l?.severity !== "info");

  const latestSnap = Array.isArray(storageSnapshots) && storageSnapshots[0] ? storageSnapshots[0] : null;
  const dbBytes = Number(latestSnap?.total_database_bytes || 0);
  const dbQuota = Number(latestSnap?.configured_db_quota_bytes || 536_870_912);
  const storageBytes = Number(latestSnap?.total_storage_bucket_bytes || 0);
  const storageQuota = Number(latestSnap?.configured_storage_quota_bytes || 1_073_741_824);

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
      top_ai_orgs: [...orgRows]
        .sort((a, b) => b.ai_credits_used - a.ai_credits_used || b.ai_credit_pct - a.ai_credit_pct)
        .slice(0, 10),
      watchlist: highRiskOrgs
        .sort((a, b) => b.ai_credit_pct - a.ai_credit_pct)
        .slice(0, 12),
      recent_alerts: (reconLogs || []).slice(0, 10).map((row: any) => ({
        ...row,
        org_name: row?.organization_id ? orgNameMap.get(String(row.organization_id)) || "Workspace" : "Platform"
      }))
    }
  };
};

// =============================================================================
// 2. GET-AI-CREDIT-ANALYTICS
// =============================================================================
export const handleGetAiCreditAnalytics = async (
  adminSupabase: SupabaseAdminLike,
  _auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const now = new Date();
  const win = resolveDateWindow({ date_range: payload?.date_range || "30d", ...payload }, now);
  const orgFilter = String(payload?.organization_id || "").trim();
  const modelFilter = String(payload?.model || "").trim().toLowerCase();
  const engineFilter = String(payload?.engine || "").trim().toLowerCase();
  const statusFilter = String(payload?.request_status || "").trim().toLowerCase();

  const directory = await buildOrgDirectoryRows(adminSupabase, now);
  const orgNameMap = new Map(directory.rows.map((r) => [r.organization_id, r.name]));

  let logsQuery = adminSupabase
    .from("gemini_usage_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(10000);
  if (win.startIso) logsQuery = logsQuery.gte("created_at", win.startIso);
  if (win.endIso) logsQuery = logsQuery.lte("created_at", win.endIso);
  if (orgFilter) logsQuery = logsQuery.eq("org_id", orgFilter);

  let summariesQuery = adminSupabase
    .from("ai_credit_period_summaries")
    .select("*")
    .order("period_month", { ascending: true });
  if (orgFilter) summariesQuery = summariesQuery.eq("organization_id", orgFilter);

  let allTimeAiLogsPromise: Promise<{ data: any[] | null }>;
  if (win.dateRange === "all") {
    allTimeAiLogsPromise = Promise.resolve({ data: null });
  } else {
    let allTimeAiLogsQuery = adminSupabase
      .from("gemini_usage_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10000);
    if (orgFilter) allTimeAiLogsQuery = allTimeAiLogsQuery.eq("org_id", orgFilter);
    allTimeAiLogsPromise = allTimeAiLogsQuery;
  }

  const [{ data: rawLogs }, { data: allTimeRawLogs }, { data: periodSummaries }] = await Promise.all([
    logsQuery,
    allTimeAiLogsPromise,
    summariesQuery
  ]);

  const filteredLogs = (rawLogs || []).filter((l: any) => {
    if (modelFilter && String(l?.model || "").toLowerCase() !== modelFilter) return false;
    if (engineFilter && String(l?.engine || "").toLowerCase() !== engineFilter) return false;
    if (statusFilter && String(l?.request_status || "").toLowerCase() !== statusFilter) return false;
    return true;
  });

  const dailyMap = new Map<
    string,
    {
      date_pt: string;
      requests: number;
      successful_requests: number;
      failed_requests: number;
      input_tokens: number;
      output_tokens: number;
      credits_consumed: number;
      cost_usd: number;
    }
  >();

  const aiDaysAnchor =
    win.dateRange === "custom" ? new Date(`${win.endDatePt}T12:00:00-08:00`) : now;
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

  const byModelMap = new Map<string, { model: string; calls: number; input_tokens: number; output_tokens: number; total_tokens: number; credits_consumed: number; cost_usd: number; latency_sum: number; latency_cnt: number }>();
  const byEngineMap = new Map<string, { engine: string; calls: number; error_calls: number; input_tokens: number; output_tokens: number; credits_consumed: number; cost_usd: number }>();
  const byStatusMap = new Map<string, { request_status: string; calls: number; credits_consumed: number }>();
  const byOrgMap = new Map<string, { organization_id: string; org_name: string; calls: number; input_tokens: number; output_tokens: number; credits_consumed: number; cost_usd: number }>();
  const byUserMap = new Map<string, { user_id: string; email: string; full_name: string; role: string; org_name: string; calls: number; input_tokens: number; output_tokens: number; credits_consumed: number; cost_usd: number }>();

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
        org_name: (log?.org_id ? orgNameMap.get(String(log.org_id)) : undefined) || "Personal",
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

  // All-recorded-dates daily series (honoring org, model, engine, and status filters)
  const allTimeSourceAiLogs = win.dateRange === "all" ? (rawLogs || []) : (allTimeRawLogs || []);
  const allTimeFilteredAiLogs = allTimeSourceAiLogs.filter((l: any) => {
    if (modelFilter && String(l?.model || "").toLowerCase() !== modelFilter) return false;
    if (engineFilter && String(l?.engine || "").toLowerCase() !== engineFilter) return false;
    if (statusFilter && String(l?.request_status || "").toLowerCase() !== statusFilter) return false;
    return true;
  });

  type DailyAiSeriesPoint = {
    date_pt: string;
    requests: number;
    successful_requests: number;
    failed_requests: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  };
  const allTimeDailyMap = new Map<string, DailyAiSeriesPoint>();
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
  let dailySeriesAllTime: DailyAiSeriesPoint[] = allTimeDatesSorted.map((d) => allTimeDailyMap.get(d)!);
  if (allTimeDatesSorted.length >= 2) {
    const firstMs = Date.parse(`${allTimeDatesSorted[0]}T12:00:00Z`);
    const lastMs = Date.parse(`${allTimeDatesSorted[allTimeDatesSorted.length - 1]}T12:00:00Z`);
    const spanDays = Number.isFinite(firstMs) && Number.isFinite(lastMs)
      ? Math.round((lastMs - firstMs) / 86_400_000) + 1
      : 0;
    if (spanDays >= 2 && spanDays <= 730) {
      const filled: DailyAiSeriesPoint[] = [];
      for (let i = 0; i < spanDays; i++) {
        const dt = new Date(firstMs + i * 86_400_000).toISOString().slice(0, 10);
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

  // Monthly history combining archives + live current month
  const monthlyMap = new Map<string, { period_month: string; credits_consumed: number; input_tokens: number; output_tokens: number; cost_usd: number; requests: number; is_live_current_month: boolean }>();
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
    const item = monthlyMap.get(pm)!;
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
    curMonth.requests = (rawLogs || []).filter((l: any) => toPtMonthStr(l?.created_at) === win.currentPtMonth).length;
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
      by_model: Array.from(byModelMap.values())
        .map((m) => ({
          model: m.model,
          calls: m.calls,
          input_tokens: m.input_tokens,
          output_tokens: m.output_tokens,
          total_tokens: m.total_tokens,
          credits_consumed: m.credits_consumed,
          cost_usd: m.cost_usd,
          avg_latency_ms: m.latency_cnt > 0 ? Math.round(m.latency_sum / m.latency_cnt) : 0
        }))
        .sort((a, b) => b.credits_consumed - a.credits_consumed || b.calls - a.calls),
      by_engine: Array.from(byEngineMap.values()).sort((a, b) => b.credits_consumed - a.credits_consumed || b.calls - a.calls),
      by_status: Array.from(byStatusMap.values()).sort((a, b) => b.calls - a.calls),
      top_organizations: Array.from(byOrgMap.values()).sort((a, b) => b.credits_consumed - a.credits_consumed).slice(0, 12),
      top_users: Array.from(byUserMap.values()).sort((a, b) => b.credits_consumed - a.credits_consumed).slice(0, 15),
      active_rate_cards: directory.sortedDefs.map((d: any) => ({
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

// =============================================================================
// 3. GET-RESOURCE-CONSUMPTION (Authoritative Live EFME + Lifecycle Timeline)
// =============================================================================
export const handleGetResourceConsumption = async (
  adminSupabase: SupabaseAdminLike,
  _auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const now = new Date();
  const win = resolveDateWindow({ date_range: payload?.date_range || "30d", ...payload }, now);
  const orgFilter = String(payload?.organization_id || "").trim();
  const resourceFilter = String(payload?.resource_type || "").trim();
  const eventFilter = String(payload?.event_type || "").trim();

  const directory = await buildOrgDirectoryRows(adminSupabase, now);
  const orgRows = orgFilter
    ? directory.rows.filter((r) => r.organization_id === orgFilter)
    : directory.rows;
  const orgNameMap = new Map(directory.rows.map((r) => [r.organization_id, r.name]));

  let eventsQuery = adminSupabase
    .from("resource_consumption_events")
    .select("*")
    .order("occurred_at", { ascending: false })
    .limit(5000);
  if (win.startIso) eventsQuery = eventsQuery.gte("occurred_at", win.startIso);
  if (win.endIso) eventsQuery = eventsQuery.lte("occurred_at", win.endIso);
  if (orgFilter) eventsQuery = eventsQuery.eq("org_id", orgFilter);
  if (resourceFilter) eventsQuery = eventsQuery.eq("resource_type", resourceFilter);
  if (eventFilter) eventsQuery = eventsQuery.eq("event_type", eventFilter);

  let allTimeEventsPromise: Promise<{ data: any[] | null }>;
  if (win.dateRange === "all") {
    allTimeEventsPromise = Promise.resolve({ data: null });
  } else {
    let allTimeEventsQuery = adminSupabase
      .from("resource_consumption_events")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(10000);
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

  const dailyTimelineMap = new Map<
    string,
    {
      date_pt: string;
      gtmos_created: number;
      leads_created: number;
      pipeline_created: number;
      ve_created: number;
      archived_or_deleted: number;
      status_changed: number;
      total_events: number;
    }
  >();

  const resourceDaysAnchor =
    win.dateRange === "custom" ? new Date(`${win.endDatePt}T12:00:00-08:00`) : now;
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

  const byTypeMap = new Map<
    string,
    { resource_type: string; created: number; status_changed: number; archived: number; restored: number; deleted: number; net_delta: number }
  >();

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

  type ResourceTimelinePoint = {
    date_pt: string;
    gtmos_created: number;
    leads_created: number;
    pipeline_created: number;
    ve_created: number;
    archived_or_deleted: number;
    status_changed: number;
    total_events: number;
  };
  const allTimeSourceEvents = win.dateRange === "all" ? (events || []) : (allTimeEventsRaw || []);
  const allTimeTimelineMap = new Map<string, ResourceTimelinePoint>();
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
  let timelineDailyAllTime: ResourceTimelinePoint[] = allTimeEventDates.map((d) => allTimeTimelineMap.get(d)!);
  if (allTimeEventDates.length >= 2) {
    const firstMs = Date.parse(`${allTimeEventDates[0]}T12:00:00Z`);
    const lastMs = Date.parse(`${allTimeEventDates[allTimeEventDates.length - 1]}T12:00:00Z`);
    const spanDays = Number.isFinite(firstMs) && Number.isFinite(lastMs)
      ? Math.round((lastMs - firstMs) / 86_400_000) + 1
      : 0;
    if (spanDays >= 2 && spanDays <= 730) {
      const filled: ResourceTimelinePoint[] = [];
      for (let i = 0; i < spanDays; i++) {
        const dt = new Date(firstMs + i * 86_400_000).toISOString().slice(0, 10);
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

  const highUtilizationOrgs = orgRows
    .filter(
      (r) =>
        r.gtmos.pct >= 80 ||
        r.leads.pct >= 80 ||
        r.pipeline.pct >= 80 ||
        r.ve.pct >= 80 ||
        (r.org_type === "Enterprise" && r.seats.pct >= 80)
    )
    .sort((a, b) => Math.max(b.gtmos.pct, b.leads.pct, b.pipeline.pct, b.ve.pct) - Math.max(a.gtmos.pct, a.leads.pct, a.pipeline.pct, a.ve.pct));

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
      recent_events: (events || []).slice(0, 60).map((ev: any) => {
        const user = ev?.user_id ? directory.userMap.get(String(ev.user_id)) : undefined;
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

// =============================================================================
// 4. LIST-ORG-USAGE
// =============================================================================
export const handleListOrgUsage = async (
  adminSupabase: SupabaseAdminLike,
  _auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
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

// =============================================================================
// 5. GET-ORG-USAGE-DETAIL
// =============================================================================
export const handleGetOrgUsageDetail = async (
  adminSupabase: SupabaseAdminLike,
  _auth: MonitoringAuthContext,
  payload: Record<string, any> = {}
): Promise<MonitoringHandlerResult> => {
  const organizationId = String(payload?.organization_id || "").trim();
  if (!organizationId) {
    return {
      ok: false,
      status: 400,
      code: "MONITORING_INVALID_INPUT",
      message: "organization_id is required."
    };
  }

  const now = new Date();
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
    adminSupabase
      .from("gemini_usage_logs")
      .select("*")
      .eq("org_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(500),
    adminSupabase
      .from("resource_consumption_events")
      .select("*")
      .eq("org_id", organizationId)
      .order("occurred_at", { ascending: false })
      .limit(200),
    adminSupabase
      .from("ai_credit_period_summaries")
      .select("*")
      .eq("organization_id", organizationId)
      .order("period_month", { ascending: true }),
    adminSupabase
      .from("org_storage_snapshots")
      .select("*")
      .eq("organization_id", organizationId)
      .order("snapshot_date", { ascending: false })
      .limit(30),
    adminSupabase.from("role_entitlement_matrix").select("*").eq("role", baselineRole),
    adminSupabase.from("entitlement_catalog").select("id, entitlement_key, seat_scalable"),
    adminSupabase
      .from("entitlement_reconciliation_logs")
      .select("*")
      .eq("organization_id", organizationId)
      .order("detected_at", { ascending: false })
      .limit(25)
  ]);

  const catById = new Map((entCatalog || []).map((c: any) => [String(c.id), c]));
  const matrixBaseline: Record<string, number | null> = {};
  for (const row of matrixRows || []) {
    const cat = catById.get(String(row.entitlement_id));
    if (!cat?.entitlement_key) continue;
    const baseNum = row.numeric_value !== null && row.numeric_value !== undefined ? Number(row.numeric_value) : null;
    matrixBaseline[String(cat.entitlement_key)] =
      baseNum !== null && cat.seat_scalable ? baseNum * seatMultiplier : baseNum;
  }

  // Member attribution
  const orgMemberships = directory.rawMemberships.filter((m: any) => String(m.organization_id) === organizationId);
  const orgAllocsByMem = new Map<string, any>();
  for (const a of directory.rawAllocations) {
    if (String(a.organization_id) === organizationId && a.membership_id) {
      orgAllocsByMem.set(String(a.membership_id), a);
    }
  }

  const userAiStats = new Map<string, { calls: number; input_tokens: number; output_tokens: number; credits_consumed: number; cost_usd: number }>();
  const dailyMap = new Map<string, { date_pt: string; calls: number; input_tokens: number; output_tokens: number; credits_consumed: number; cost_usd: number }>();
  const detailDaysAnchor =
    win.dateRange === "custom" ? new Date(`${win.endDatePt}T12:00:00-08:00`) : now;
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
      const b = dailyMap.get(dPt)!;
      b.calls += 1;
      b.input_tokens += Math.max(0, Number(log?.input_tokens || 0));
      b.output_tokens += Math.max(0, Number(log?.output_tokens || 0));
      b.credits_consumed = Number((b.credits_consumed + metrics.credits_consumed).toFixed(4));
      b.cost_usd = Number((b.cost_usd + metrics.total_cost_usd).toFixed(6));
    }
  }

  const userCreatedCounts = new Map<string, number>();
  for (const ev of orgEvents || []) {
    if (ev?.event_type === "created" && ev?.user_id) {
      const uid = String(ev.user_id);
      userCreatedCounts.set(uid, (userCreatedCounts.get(uid) || 0) + 1);
    }
  }

  const members = orgMemberships.map((m: any) => {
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
      recent_ai_logs: (orgLogs || []).slice(0, 50).map((l: any) => ({
        ...l,
        ...resolveLogPricingMetrics(l, directory.sortedDefs),
        user_email: directory.userMap.get(String(l.user_id))?.email || ""
      })),
      recent_resource_events: (orgEvents || []).slice(0, 50).map((ev: any) => ({
        ...ev,
        user_email: ev?.user_id ? directory.userMap.get(String(ev.user_id))?.email || "" : ""
      })),
      storage_snapshot: latestOrgStorage,
      storage_history: [...(orgStorageSnaps || [])].reverse(),
      reconciliation_alerts: orgReconLogs || []
    }
  };
};
