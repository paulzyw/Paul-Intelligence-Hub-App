export type FuimPermissionKey =
  | "fuim.view"
  | "fuim.export"
  | "fuim.reconcile"
  | "fuim.purge"
  | "fuim.track_client";

export const SUPER_ADMIN_FUIM_PERMISSIONS: FuimPermissionKey[] = [
  "fuim.view",
  "fuim.export",
  "fuim.reconcile",
  "fuim.purge",
  "fuim.track_client"
];

export const FUIM_PERMISSION_ALIASES: Record<string, FuimPermissionKey> = {
  "fuim.view": "fuim.view",
  "fuim.export": "fuim.export",
  "fuim.reconcile": "fuim.reconcile",
  "fuim.purge": "fuim.purge",
  "fuim.track_client": "fuim.track_client",
  FUIM_VIEW: "fuim.view",
  FUIM_EXPORT: "fuim.export",
  FUIM_RECONCILE: "fuim.reconcile",
  FUIM_PURGE: "fuim.purge",
  FUIM_TRACK_CLIENT: "fuim.track_client"
};

export type FuimEventType = "ACCESS" | "VIEW" | "EXECUTE" | "EXPORT" | "DENIED";

export const ALL_FUIM_EVENT_TYPES: readonly FuimEventType[] = [
  "ACCESS",
  "VIEW",
  "EXECUTE",
  "EXPORT",
  "DENIED"
] as const;

export const CLIENT_ALLOWED_EVENT_TYPES: readonly FuimEventType[] = [
  "ACCESS",
  "VIEW",
  "EXPORT",
  "DENIED"
] as const;

export const INTERNAL_FUIM_ROLES = new Set<string>([
  "super_admin",
  "revos_admin",
  "strategic_partner"
]);

export const INTERNAL_FUIM_FEATURE_IDS = new Set<string>(["PA-001", "PA-002"]);

export const FUIM_CORS_HEADERS: Record<string, string> = {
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
  select: (
    columns?: string,
    options?: { count?: "exact" | "planned" | "estimated"; head?: boolean }
  ) => SupabaseQueryBuilderLike;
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
  rpc?: (
    fn: string,
    args?: Record<string, unknown>
  ) => Promise<{ data: any; error: { message?: string } | null }>;
}

export interface FuimAdminAuthContext {
  ok: true;
  userId: string;
  email: string;
  callerRole: string;
  orgId: string | null;
  scopeMode: "platform";
  grantedPermissions: FuimPermissionKey[];
}

export interface FuimTrackerAuthContext {
  ok: true;
  userId: string;
  email: string;
  callerRole: string;
  orgId: string | null;
  orgType: "Enterprise" | "Personal";
  membershipId: string | null;
  organizationalUnitId: string | null;
}

export interface FuimAuthFailure {
  ok: false;
  status: number;
  code: string;
  message: string;
}

export interface FuimHandlerResult {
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
        ...FUIM_CORS_HEADERS,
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
        ...FUIM_CORS_HEADERS,
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...extraHeaders
      }
    }
  );

export const toHttpResponse = (res: FuimHandlerResult): Response => {
  if (res.ok) {
    return jsonOk(res.data ?? {}, res.message, res.status);
  }
  return jsonErr(res.code || "FUIM_ERROR", res.message, res.status, res.details || []);
};
