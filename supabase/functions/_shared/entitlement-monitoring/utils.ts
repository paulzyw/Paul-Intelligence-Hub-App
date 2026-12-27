import type { SupabaseAdminLike } from "./types.ts";

export const PT_TIMEZONE = "America/Los_Angeles";

export const getPtTodayDateStr = (now: Date = new Date()): string => {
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

export const getPtMonthStr = (now: Date = new Date()): string => {
  return getPtTodayDateStr(now).slice(0, 7);
};

export const toPtDateStr = (isoOrDate: string | Date | null | undefined): string => {
  if (!isoOrDate) return "";
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(String(isoOrDate));
  if (Number.isNaN(dt.getTime())) return "";
  return getPtTodayDateStr(dt);
};

export const toPtMonthStr = (isoOrDate: string | Date | null | undefined): string => {
  const dateStr = toPtDateStr(isoOrDate);
  return dateStr ? dateStr.slice(0, 7) : "";
};

export const getRecentPtMonths = (count = 6, now: Date = new Date()): string[] => {
  const currentMonth = getPtMonthStr(now);
  const [yrStr, moStr] = currentMonth.split("-");
  const baseYear = Number(yrStr);
  const baseMonthIdx = Number(moStr) - 1;
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(baseYear, baseMonthIdx - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    result.push(`${y}-${m}`);
  }
  return result;
};

export const getRecentPtDays = (days = 14, now: Date = new Date()): string[] => {
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    result.push(getPtTodayDateStr(d));
  }
  return result;
};

export const resolveDateWindow = (
  payload: Record<string, any> = {},
  now: Date = new Date()
): {
  dateRange: string;
  startDatePt: string | null;
  endDatePt: string;
  startIso: string | null;
  endIso: string;
  currentPtMonth: string;
  daysInWindow: number;
} => {
  const currentPtMonth = getPtMonthStr(now);
  const todayPt = getPtTodayDateStr(now);
  const rawRange = String(payload?.date_range || "30d").trim().toLowerCase();
  const explicitStart = String(payload?.start_date || "").trim().slice(0, 10);
  const explicitEnd = String(payload?.end_date || "").trim().slice(0, 10);

  if (rawRange === "custom" || /^\d{4}-\d{2}-\d{2}$/.test(explicitStart)) {
    let startDatePt = /^\d{4}-\d{2}-\d{2}$/.test(explicitStart) ? explicitStart : todayPt;
    let endDatePt = /^\d{4}-\d{2}-\d{2}$/.test(explicitEnd) ? explicitEnd : todayPt;
    if (startDatePt > endDatePt) {
      const tmp = startDatePt;
      startDatePt = endDatePt;
      endDatePt = tmp;
    }
    const startMs = Date.parse(`${startDatePt}T00:00:00-08:00`);
    const endMs = Date.parse(`${endDatePt}T23:59:59.999-08:00`);
    const diffDays = Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(1, Math.min(365, Math.ceil((endMs - startMs) / 86_400_000)))
      : 30;
    return {
      dateRange: "custom",
      startDatePt,
      endDatePt,
      startIso: new Date(Number.isFinite(startMs) ? startMs : now.getTime() - 30 * 86_400_000).toISOString(),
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
    const diffDays = Math.max(1, Math.ceil((now.getTime() - startMs) / 86_400_000));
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
  const startDt = new Date(now.getTime() - (days - 1) * 86_400_000);
  const startDatePt = getPtTodayDateStr(startDt);
  return {
    dateRange: rawRange === "7d" || rawRange === "90d" ? rawRange : "30d",
    startDatePt,
    endDatePt: todayPt,
    startIso: new Date(startDt.getTime() - 8 * 3_600_000).toISOString(),
    endIso: now.toISOString(),
    currentPtMonth,
    daysInWindow: days
  };
};

export const sortCreditDefinitionsAdminPriority = (
  creditDefs: any[],
  revosProfiles: any[]
): any[] => {
  const roleByUserId = new Map<string, string>();
  for (const rp of revosProfiles || []) {
    if (rp?.id && rp?.role) {
      roleByUserId.set(String(rp.id), String(rp.role).toLowerCase());
    }
  }
  return [...(creditDefs || [])].sort((a, b) => {
    const aRole = roleByUserId.get(String(a?.created_by || "")) || "";
    const bRole = roleByUserId.get(String(b?.created_by || "")) || "";
    const aAdmin = aRole === "super_admin" || aRole === "revos_admin" ? 0 : 1;
    const bAdmin = bRole === "super_admin" || bRole === "revos_admin" ? 0 : 1;
    if (aAdmin !== bAdmin) return aAdmin - bAdmin;
    return new Date(b?.updated_at || 0).getTime() - new Date(a?.updated_at || 0).getTime();
  });
};

export const calculateOrgMonthlyAiCreditConsumption = (
  sub: any,
  sortedCreditDefs: any[],
  currentPtMonth: string
): {
  input_token_per_month: number;
  output_token_per_month: number;
  ai_credits_consumed: number;
  estimated_cost_usd: number;
  is_stale_month: boolean;
} => {
  const isStaleMonth = Boolean(
    sub?.ai_credit_reset_month && String(sub.ai_credit_reset_month) !== currentPtMonth
  );
  const inputTokens = isStaleMonth ? 0 : Math.max(0, Number(sub?.input_token_per_month || 0));
  const outputTokens = isStaleMonth ? 0 : Math.max(0, Number(sub?.output_token_per_month || 0));

  const activeDef = (sortedCreditDefs || []).find(
    (d: any) => Number(d?.one_unit_credit_equivalent || 0) > 0
  );

  if (activeDef && (inputTokens > 0 || outputTokens > 0)) {
    const inPrice = Math.max(0, Number(activeDef.input_token_price_per_million || 0));
    const outPrice = Math.max(0, Number(activeDef.output_token_price_per_million || 0));
    const oneUnitEq = Number(activeDef.one_unit_credit_equivalent);
    const totalCost = (inPrice * inputTokens) / 1_000_000 + (outPrice * outputTokens) / 1_000_000;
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

export const matchCreditDefForModel = (sortedDefs: any[], model: string): any | null => {
  const normalized = String(model || "").trim().toLowerCase();
  if (!sortedDefs || sortedDefs.length === 0) return null;
  if (normalized) {
    const exact = sortedDefs.find((d) => String(d?.ai_model || "").trim().toLowerCase() === normalized);
    if (exact) return exact;
  }
  return sortedDefs[0] || null;
};

export const resolveLogPricingMetrics = (log: any, sortedDefs: any[]): {
  credits_consumed: number;
  input_cost_usd: number;
  output_cost_usd: number;
  total_cost_usd: number;
  reservation_status: string;
} => {
  const status = String(log?.request_status || "success");
  const countsTowardQuota = log?.counts_toward_quota !== false;
  const reservationStatus = String(
    log?.reservation_status ||
      (status === "blocked_by_quota"
        ? "blocked_no_charge"
        : !countsTowardQuota
          ? "error_unbilled"
          : "post_settled")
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
  const inCost = (inTok * inPrice) / 1_000_000;
  const outCost = (outTok * outPrice) / 1_000_000;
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

export type RiskBand = "healthy" | "warning" | "critical" | "exhausted" | "unlimited";

export const computeUtilization = (
  used: number,
  limit: number | null | undefined
): { used: number; limit: number; pct: number; band: RiskBand } => {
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
  const pct = Number(((safeUsed / safeLimit) * 100).toFixed(2));
  const band: RiskBand =
    pct >= 100 ? "exhausted" : pct >= 90 ? "critical" : pct >= 80 ? "warning" : "healthy";
  return { used: safeUsed, limit: safeLimit, pct, band };
};

const BAND_RANK: Record<RiskBand, number> = {
  unlimited: 0,
  healthy: 1,
  warning: 2,
  critical: 3,
  exhausted: 4
};

export const maxRiskBand = (bands: RiskBand[]): RiskBand => {
  let worst: RiskBand = "healthy";
  for (const b of bands) {
    if (BAND_RANK[b] > BAND_RANK[worst]) worst = b;
  }
  return worst;
};

/**
 * Escapes a single CSV cell safely, neutralizing formula-injection prefixes
 * (=, +, -, @, tab, CR) as required for administrative financial/usage exports.
 */
export const escapeCsvCell = (raw: unknown): string => {
  if (raw === null || raw === undefined) return "";
  let str = typeof raw === "object" ? JSON.stringify(raw) : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const toCsvString = (headers: string[], rows: Array<Record<string, unknown>>): string => {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(",");
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeCsvCell(row[h])).join(",")
  );
  return [headerLine, ...dataLines].join("\n");
};

export const recordMonitoringAudit = async (
  adminSupabase: SupabaseAdminLike,
  params: {
    actorUserId: string | null;
    action: string;
    targetUserId?: string | null;
    details?: Record<string, unknown>;
  }
): Promise<void> => {
  try {
    await adminSupabase.from("revos_auth_audit_logs").insert({
      actor_user_id: params.actorUserId,
      target_user_id: params.targetUserId ?? null,
      action: params.action,
      details: params.details ?? {}
    });
  } catch {
    // Non-blocking audit logging
  }
};
