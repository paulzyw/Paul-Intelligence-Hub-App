export type MonitoringPermissionKey =
  | "monitoring.view"
  | "monitoring.export"
  | "monitoring.reconcile"
  | "monitoring.capture_storage"
  | "monitoring.purge";

export const SUPER_ADMIN_MONITORING_PERMISSIONS: MonitoringPermissionKey[] = [
  "monitoring.view",
  "monitoring.export",
  "monitoring.reconcile",
  "monitoring.capture_storage",
  "monitoring.purge"
];

export const MONITORING_PERMISSION_ALIASES: Record<string, MonitoringPermissionKey> = {
  "monitoring.view": "monitoring.view",
  "monitoring.export": "monitoring.export",
  "monitoring.reconcile": "monitoring.reconcile",
  "monitoring.capture_storage": "monitoring.capture_storage",
  "monitoring.purge": "monitoring.purge",
  MONITORING_VIEW: "monitoring.view",
  MONITORING_EXPORT: "monitoring.export",
  MONITORING_RECONCILE: "monitoring.reconcile",
  MONITORING_CAPTURE_STORAGE: "monitoring.capture_storage",
  MONITORING_PURGE: "monitoring.purge"
};

export const MONITORING_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

export interface SupabaseQueryResult<T = any> {
  data: T | null;
  error: { message?: string; code?: string } | null;
  count?: number | null;
}

export interface SupabaseQueryBuilderLike extends PromiseLike<SupabaseQueryResult<any>> {
  select: (columns?: string, options?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) => SupabaseQueryBuilderLike;
  insert: (values: any) => SupabaseQueryBuilderLike;
  update: (values: any) => SupabaseQueryBuilderLike;
  delete: () => SupabaseQueryBuilderLike;
  eq: (column: string, value: any) => SupabaseQueryBuilderLike;
  neq: (column: string, value: any) => SupabaseQueryBuilderLike;
  in: (column: string, values: any[]) => SupabaseQueryBuilderLike;
  gte: (column: string, value: any) => SupabaseQueryBuilderLike;
  lte: (column: string, value: any) => SupabaseQueryBuilderLike;
  order: (column: string, options?: { ascending?: boolean }) => SupabaseQueryBuilderLike;
  range: (from: number, to: number) => SupabaseQueryBuilderLike;
  limit: (count: number) => SupabaseQueryBuilderLike;
  maybeSingle: () => Promise<SupabaseQueryResult<any>>;
}

export interface SupabaseAdminLike {
  auth: {
    getUser: (token: string) => Promise<{
      data: { user: { id: string; email?: string | null } | null };
      error: { message?: string } | null;
    }>;
  };
  from: (table: string) => SupabaseQueryBuilderLike;
  rpc?: (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: { message?: string } | null }>;
}

export interface MonitoringAuthContext {
  ok: true;
  userId: string;
  email: string;
  callerRole: string;
  orgId: string | null;
  scopeMode: "platform";
  grantedPermissions: MonitoringPermissionKey[];
}

export interface MonitoringAuthFailure {
  ok: false;
  status: number;
  code: string;
  message: string;
}

export interface MonitoringHandlerResult {
  ok: boolean;
  status: number;
  code?: string;
  message: string;
  data?: unknown;
  details?: string[];
}

export const jsonOk = (
  data: unknown,
  message = "Operation completed successfully",
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response =>
  new Response(
    JSON.stringify({
      success: true,
      data,
      message
    }),
    {
      status,
      headers: {
        ...MONITORING_CORS_HEADERS,
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...extraHeaders
      }
    }
  );

export const jsonErr = (
  code: string,
  message: string,
  status = 400,
  details: string[] = [],
  extraHeaders: Record<string, string> = {}
): Response =>
  new Response(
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
        ...MONITORING_CORS_HEADERS,
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...extraHeaders
      }
    }
  );

export const toHttpResponse = (res: MonitoringHandlerResult): Response => {
  if (res.ok) {
    return jsonOk(res.data ?? {}, res.message, res.status);
  }
  return jsonErr(res.code || "MONITORING_ERROR", res.message, res.status, res.details || []);
};
