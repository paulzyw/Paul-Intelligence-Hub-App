export type PmsVersionStatus =
  | "DRAFT"
  | "VALIDATED"
  | "APPROVED"
  | "SCHEDULED"
  | "PUBLISHED"
  | "SUPERSEDED"
  | "WITHDRAWN"
  | "ARCHIVED";

export type PmsValidationStatus = "NOT_RUN" | "PASSED" | "FAILED" | "STALE";
export type PmsReconciliationStatus = "PENDING" | "RECONCILED" | "DISCREPANCIES" | "FAILED";
export type PmsPlanCode = "FREE" | "PAID" | "SUPER_PAID" | "ENTERPRISE";
export type PmsOfferCode =
  | "FREE_ACCESS"
  | "PAID_MONTHLY"
  | "PAID_ANNUAL_AUTO"
  | "PAID_ANNUAL_MANUAL"
  | "SUPER_PAID_MONTHLY"
  | "SUPER_PAID_ANNUAL_AUTO"
  | "SUPER_PAID_ANNUAL_MANUAL"
  | "ENTERPRISE_PER_SEAT";

export type PmsBillingModel = "FREE" | "SUBSCRIPTION" | "PREPAID_TERM" | "OFFLINE_CONTRACT";
export type PmsBillingInterval = "MONTHLY" | "ANNUAL" | "NONE";
export type PmsRenewalMode = "AUTO" | "MANUAL" | "NOT_APPLICABLE";
export type PmsPriceUnit = "ACCOUNT" | "SEAT" | "NONE";
export type PmsPriceReferencePeriod = "MONTH" | "YEAR" | "TERM" | "NONE";
export type PmsRenewalPricePolicy =
  | "SAME_AS_INITIAL"
  | "CURRENT_PUBLISHED_PRICE"
  | "FIXED_RENEWAL_PRICE"
  | "NOT_APPLICABLE";

export type PmsPermissionKey =
  | "pms.view"
  | "pms.create_version"
  | "pms.edit_draft"
  | "pms.validate"
  | "pms.approve"
  | "pms.publish"
  | "pms.withdraw"
  | "pms.view_history"
  | "pms.view_audit"
  | "pms.manage_content"
  | "pms.reconcile"
  | "pms.manage_settings";

export const PMS_PERMISSION_ALIASES: Record<string, PmsPermissionKey> = {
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

export const SUPER_ADMIN_PMS_PERMISSIONS: readonly PmsPermissionKey[] = [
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

export type PmsErrorCode =
  | "PMS_UNAUTHORIZED"
  | "PMS_PERMISSION_DENIED"
  | "PMS_VERSION_NOT_FOUND"
  | "PMS_VERSION_IMMUTABLE"
  | "PMS_INVALID_STATE_TRANSITION"
  | "PMS_INVALID_CLONE_SOURCE"
  | "PMS_VERSION_CODE_CONFLICT"
  | "PMS_CONCURRENT_MODIFICATION"
  | "PMS_VALIDATION_FAILED"
  | "PMS_RECONCILIATION_FAILED"
  | "PMS_INVALID_INPUT"
  | "PMS_VERSION_CREATION_FAILED"
  | "PMS_DATA_RETRIEVAL_FAILED"
  | "PMS_AUDIT_FAILURE"
  | "PMS_NO_ACTIVE_PUBLICATION"
  | "PMS_PUBLIC_DATA_INCOMPLETE"
  | "PMS_INTERNAL_ERROR";

export const PMS_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, if-none-match",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "ETag, X-PMS-Version"
};

export interface PmsApiSuccess<T = unknown> {
  success: true;
  data: T;
  message: string;
}

export interface PmsApiError {
  success: false;
  error: {
    code: PmsErrorCode;
    message: string;
    details?: unknown[];
  };
}

export const jsonOk = <T>(
  data: T,
  message = "Operation completed successfully",
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response =>
  new Response(
    JSON.stringify({
      success: true,
      data,
      message
    } satisfies PmsApiSuccess<T>),
    {
      status,
      headers: { ...PMS_CORS_HEADERS, "Content-Type": "application/json", ...extraHeaders }
    }
  );

export const jsonErr = (
  code: PmsErrorCode,
  message: string,
  status = 400,
  details: unknown[] = [],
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
    } satisfies PmsApiError),
    {
      status,
      headers: { ...PMS_CORS_HEADERS, "Content-Type": "application/json", ...extraHeaders }
    }
  );

export interface PmsGovernanceSettings {
  setting_key: string;
  require_maker_checker: boolean;
  default_currency_code: string;
  allow_live_efme_matrix_sync: boolean;
  hide_internal_rate_limits: boolean;
  public_cache_ttl_seconds: number;
  updated_by?: string | null;
  updated_at?: string;
}

export interface PmsAuthContext {
  ok: true;
  userId: string;
  email: string;
  callerRole: string;
  orgId: string | null;
  grantedPermissions: PmsPermissionKey[];
  governanceSettings: PmsGovernanceSettings;
}

export interface PmsAuthFailure {
  ok: false;
  status: number;
  code: PmsErrorCode;
  message: string;
}

/**
 * Minimal structural Supabase admin client interface so _shared/pms modules
 * work identically in Supabase Deno Edge Functions and Node/tsx unit tests.
 */
export interface SupabaseQueryResult<T = any> {
  data: T | null;
  error: { message: string; code?: string; details?: string } | null;
  count?: number | null;
}

export interface SupabaseAdminLike {
  auth: {
    getUser: (token: string) => Promise<{ data: { user: any } | null; error: any }>;
  };
  from: (table: string) => any;
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<SupabaseQueryResult<any>>;
}
