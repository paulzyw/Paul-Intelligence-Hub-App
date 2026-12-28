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

export const isValidIsoDateOnly = (raw: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
};

export const isValidUuid = (raw: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(raw || "").trim()
  );

export const resolveFuimDateWindow = (
  payload: Record<string, any> = {},
  now: Date = new Date()
): {
  dateRange: string;
  startDatePt: string | null;
  endDatePt: string;
  currentPtMonth: string;
  daysInWindow: number;
} => {
  const currentPtMonth = getPtMonthStr(now);
  const todayPt = getPtTodayDateStr(now);
  const rawRange = String(payload?.date_range || "30d").trim().toLowerCase();
  const explicitStart = String(payload?.start_date || "").trim().slice(0, 10);
  const explicitEnd = String(payload?.end_date || "").trim().slice(0, 10);

  if (rawRange === "custom" || isValidIsoDateOnly(explicitStart)) {
    let startDatePt = isValidIsoDateOnly(explicitStart) ? explicitStart : todayPt;
    let endDatePt = isValidIsoDateOnly(explicitEnd) ? explicitEnd : todayPt;
    if (startDatePt > endDatePt) {
      const tmp = startDatePt;
      startDatePt = endDatePt;
      endDatePt = tmp;
    }
    const startMs = Date.parse(`${startDatePt}T00:00:00Z`);
    const endMs = Date.parse(`${endDatePt}T00:00:00Z`);
    const diffDays = Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1)
      : 30;
    return {
      dateRange: "custom",
      startDatePt,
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
    const diffDays = Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1)
      : 30;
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
  const startDt = new Date(now.getTime() - (days - 1) * 86_400_000);
  const startDatePt = getPtTodayDateStr(startDt);
  return {
    dateRange: rawRange === "7d" || rawRange === "90d" ? rawRange : "30d",
    startDatePt,
    endDatePt: todayPt,
    currentPtMonth,
    daysInWindow: days
  };
};

export const cleanOptionalFilterText = (val: unknown): string | null => {
  const s = String(val ?? "").trim();
  if (!s || s.toLowerCase() === "all") return null;
  return s;
};

export const cleanOptionalUuid = (val: unknown): string | null => {
  const s = String(val ?? "").trim();
  if (!s || s.toLowerCase() === "all") return null;
  return isValidUuid(s) ? s : null;
};

/**
 * Escapes a single CSV cell safely, neutralizing formula-injection prefixes
 * (=, +, -, @, tab, CR) as required for administrative telemetry exports.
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

export const recordFuimAudit = async (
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
