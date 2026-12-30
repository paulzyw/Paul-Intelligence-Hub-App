import { createClient } from '@supabase/supabase-js';
import { supabase, supabaseAnonKey, supabaseUrl } from '../../../lib/supabase';

export type FuimDateRange =
  | 'today'
  | '1d'
  | '7d'
  | '30d'
  | '90d'
  | 'current_month'
  | 'all'
  | 'custom';

export type FuimEventType = 'ACCESS' | 'VIEW' | 'EXECUTE' | 'EXPORT' | 'DENIED';
export type FuimExecutionStatus = 'success' | 'denied' | 'failed';
export type FuimSourceSurface = 'backend_edge' | 'client_verified' | 'db_trigger';

export type FuimExportDataset =
  | 'overview_features'
  | 'feature_analytics'
  | 'heatmap'
  | 'account_tiers'
  | 'organizations'
  | 'users'
  | 'event_ledger';

export type FuimPurgeDataset =
  | 'feature_usage_events'
  | 'fuim_daily_feature_rollups'
  | 'fuim_entitlement_daily_snapshots'
  | 'fuim_entitlement_change_history';

export interface FuimFeatureCatalogItem {
  id: string;
  feature_key: string;
  feature_name: string;
  category: string;
  display_order: number;
  is_internal_feature: boolean;
}

export interface FuimRoleCatalogOption {
  role: string;
  label: string;
  is_internal: boolean;
}

export interface FuimOrganizationOption {
  id: string;
  name: string;
  org_type: 'Enterprise' | 'Personal' | string;
  status: string;
}

export interface FuimOrganizationalUnitOption {
  id: string;
  organization_id: string;
  parent_unit_id: string | null;
  name: string;
  unit_type: string;
  status: string;
}

export interface FuimFilterMetadataData {
  timezone: string;
  pt_today: string;
  features_count: number;
  features: FuimFeatureCatalogItem[];
  categories: string[];
  roles: FuimRoleCatalogOption[];
  internal_roles: string[];
  organizations: FuimOrganizationOption[];
  organizational_units: FuimOrganizationalUnitOption[];
}

export interface FuimOverviewFeatureItem {
  feature_id: string;
  feature_key: string;
  feature_name: string;
  category: string;
  display_order: number;
  total_events: number;
  execute_events: number;
  denied_events: number;
  active_users: number;
  entitled_users: number;
  adoption_rate_pct: number;
}

export interface FuimOverviewDailyTrendItem {
  pt_date: string;
  total_events: number;
  execute_events: number;
  view_access_events: number;
  export_events: number;
  denied_events: number;
  unique_users: number;
}

export interface FuimOverviewCategoryBreakdownItem {
  category: string;
  catalog_features: number;
  total_events: number;
  unique_users: number;
}

export interface FuimRecentAnomalyItem {
  id: string;
  event_ts: string;
  pt_date: string;
  feature_id: string;
  feature_name: string;
  event_type: FuimEventType;
  execution_status: FuimExecutionStatus;
  denial_reason: string | null;
  action_name: string;
  user_id: string | null;
  user_email: string;
  user_role: string;
  organization_id: string | null;
  organization_name: string;
}

export interface FuimOverviewData {
  date_range: string;
  window: {
    start_date_pt: string;
    end_date_pt: string;
    prev_start_date_pt: string;
    prev_end_date_pt: string;
    timezone: string;
    include_internal: boolean;
  };
  kpis: {
    total_events: number;
    prev_total_events: number;
    execute_events: number;
    denied_events: number;
    failed_events: number;
    denial_rate_pct: number;
    active_users: number;
    prev_active_users: number;
    active_organizations: number;
    features_used: number;
    catalog_features_count: number;
    avg_adoption_rate_pct: number;
    total_ai_credits: number;
  };
  daily_trend: FuimOverviewDailyTrendItem[];
  top_features: FuimOverviewFeatureItem[];
  least_used_features: FuimOverviewFeatureItem[];
  category_breakdown: FuimOverviewCategoryBreakdownItem[];
  recent_anomalies: FuimRecentAnomalyItem[];
}

export interface FuimFeatureAnalyticsRow {
  feature_id: string;
  feature_key: string;
  feature_name: string;
  category: string;
  display_order: number;
  description: string | null;
  is_internal_feature: boolean;
  total_events: number;
  prev_events: number;
  access_count: number;
  view_count: number;
  execute_count: number;
  export_count: number;
  denied_count: number;
  failed_count: number;
  active_users: number;
  active_orgs: number;
  entitled_users: number;
  adoption_rate_pct: number;
  trend_delta_pct: number | null;
  avg_duration_ms: number | null;
  ai_credits_used: number;
  last_used_at: string | null;
}

export interface FuimFeatureAnalyticsData {
  start_date_pt: string;
  end_date_pt: string;
  date_range: string;
  include_internal: boolean;
  features_count: number;
  features: FuimFeatureAnalyticsRow[];
}

export interface FuimHeatmapMatrixData {
  start_date_pt: string;
  end_date_pt: string;
  date_range: string;
  timezone: string;
  include_internal: boolean;
  dates: string[];
  features: Array<{
    feature_id: string;
    feature_key: string;
    feature_name: string;
    category: string;
    display_order: number;
  }>;
  cells: Array<{
    feature_id: string;
    pt_date: string;
    events_count: number;
    unique_users: number;
  }>;
  hourly_pt: Array<{
    pt_hour: number;
    events_count: number;
    unique_users: number;
  }>;
  day_of_week_pt: Array<{
    pt_dow: number;
    events_count: number;
    unique_users: number;
  }>;
}

export interface FuimAccountTierRoleRow {
  role: string;
  display_order: number;
  is_internal: boolean;
  total_accounts: number;
  matrix_enabled_features: number;
  features_actually_used: number;
  active_using_users: number;
  total_events: number;
  execute_events: number;
  denied_events: number;
  total_ai_credits: number;
  account_activation_pct: number;
  feature_breadth_pct: number;
}

export interface FuimRoleMatrixUsageCell {
  feature_id: string;
  feature_key: string;
  feature_name: string;
  category: string;
  display_order: number;
  role: string;
  matrix_enabled: boolean;
  events_count: number;
  unique_users: number;
}

export interface FuimAccountTierAnalyticsData {
  start_date_pt: string;
  end_date_pt: string;
  date_range: string;
  include_internal: boolean;
  roles: FuimAccountTierRoleRow[];
  role_feature_matrix_usage: FuimRoleMatrixUsageCell[];
}

export interface FuimOrgUsageRow {
  organization_id: string;
  name: string;
  org_type: 'Enterprise' | 'Personal' | string;
  status: string;
  plan_code: string;
  purchased_licenses: number;
  active_members: number;
  total_events: number;
  execute_events: number;
  denied_events: number;
  active_using_users: number;
  features_used_count: number;
  total_ai_credits: number;
}

export interface FuimOrgUnitTreeRow {
  unit_id: string;
  parent_unit_id: string | null;
  name: string;
  unit_type: string;
  status: string;
  depth_from_root: number;
  direct_events: number;
  subtree_events: number;
  subtree_active_users: number;
}

export interface FuimOrganizationAnalyticsData {
  start_date_pt: string;
  end_date_pt: string;
  date_range: string;
  include_internal: boolean;
  organizations: FuimOrgUsageRow[];
  organizational_units: FuimOrgUnitTreeRow[];
}

export interface FuimUserLeaderboardRow {
  user_id: string;
  email: string;
  full_name: string;
  user_role: string;
  organization_id: string | null;
  organization_name: string;
  org_type: string;
  total_events: number;
  execute_events: number;
  denied_events: number;
  features_used_count: number;
  ai_credits_used: number;
  last_active_at: string | null;
}

export interface FuimUserAnalyticsData {
  start_date_pt: string;
  end_date_pt: string;
  date_range: string;
  include_internal: boolean;
  users: FuimUserLeaderboardRow[];
}

export interface FuimUserDetailData {
  found: boolean;
  start_date_pt: string;
  end_date_pt: string;
  date_range: string;
  profile: {
    id: string;
    email: string;
    full_name: string;
    role: string;
    org_id: string | null;
    organization_name: string;
    org_type: string;
    account_status: string;
  };
  features: Array<{
    feature_id: string;
    feature_key: string;
    feature_name: string;
    category: string;
    display_order: number;
    is_entitled: boolean;
    total_events: number;
    execute_events: number;
    denied_events: number;
    last_used_at: string | null;
  }>;
  recent_events: Array<{
    id: string;
    event_ts: string;
    pt_date: string;
    feature_id: string;
    feature_name: string;
    event_type: FuimEventType;
    source_surface: FuimSourceSurface;
    execution_status: FuimExecutionStatus;
    denial_reason: string | null;
    action_name: string;
  }>;
}

export interface FuimEventLedgerRow {
  id: string;
  event_ts: string;
  pt_date: string;
  pt_hour: number;
  feature_id: string;
  feature_key: string;
  feature_name: string;
  category: string;
  event_type: FuimEventType;
  source_surface: FuimSourceSurface;
  execution_status: FuimExecutionStatus;
  denial_reason: string | null;
  action_name: string;
  trace_id: string | null;
  resource_id: string | null;
  duration_ms: number | null;
  ai_credits_used: number;
  user_id: string | null;
  user_email: string;
  user_role: string;
  organization_id: string | null;
  organization_name: string;
  org_type: string;
  organizational_unit_id: string | null;
  is_internal_actor: boolean;
  metadata: Record<string, unknown>;
}

export interface FuimAuditEventsData {
  start_date_pt: string;
  end_date_pt: string;
  date_range: string;
  include_internal: boolean;
  page: number;
  page_size: number;
  total_count: number;
  items: FuimEventLedgerRow[];
}

export interface FuimExportReportData {
  dataset: FuimExportDataset;
  format: 'csv' | 'json';
  filename: string;
  mime_type: string;
  row_count: number;
  content: string;
}

export interface FuimReconcileRollupsData {
  timezone: string;
  reconciled_window_pt: {
    start_date_pt: string;
    end_date_pt: string;
  };
  rollup_result: any;
  snapshot_result: any;
  health_counts: {
    feature_catalog_rows: number;
    feature_usage_events_rows: number;
    daily_feature_rollups_rows: number;
    entitlement_snapshots_rows: number;
    entitlement_change_history_rows: number;
  };
}

export interface FuimPurgeCounts {
  feature_usage_events: number;
  fuim_daily_feature_rollups: number;
  fuim_entitlement_daily_snapshots: number;
  fuim_entitlement_change_history: number;
}

export interface FuimPurgeResult {
  dry_run: boolean;
  start_date_pt: string;
  end_date_pt: string;
  pt_today: string;
  current_pt_month: string;
  touches_current_month: boolean;
  today_snapshot_preserved: boolean;
  datasets: FuimPurgeDataset[];
  counts: FuimPurgeCounts;
  total_rows: number;
}

export interface FuimCommonQueryParams {
  date_range?: FuimDateRange;
  start_date?: string;
  end_date?: string;
  organization_id?: string;
  organizational_unit_id?: string;
  role?: string;
  category?: string;
  feature_id?: string;
  include_internal?: boolean;
}

export class FuimMonitoringServiceError extends Error {
  code: string;
  details: unknown[];

  constructor(message: string, code = 'FUIM_INTERNAL_ERROR', details: unknown[] = []) {
    super(message);
    this.name = 'FuimMonitoringServiceError';
    this.code = code;
    this.details = details;
  }
}

type FuimInvokeFn = (
  functionName: string,
  options: { body: { action: string; payload: Record<string, any> }; headers: Record<string, string> }
) => Promise<{ data?: any; error?: any }>;

type FuimGetTokenFn = () => Promise<string>;

let customFuimInvoker: FuimInvokeFn | null = null;
let customFuimTokenGetter: FuimGetTokenFn | null = null;

export const __setFuimMonitoringTransportForTests = (opts?: {
  invoke?: FuimInvokeFn | null;
  getToken?: FuimGetTokenFn | null;
}) => {
  customFuimInvoker = opts?.invoke ?? null;
  customFuimTokenGetter = opts?.getToken ?? null;
};

const resolveAccessToken = async (overrideAccessToken?: string): Promise<string> => {
  const manual = String(overrideAccessToken || '').trim();
  if (manual) return manual;
  if (customFuimTokenGetter) {
    return String((await customFuimTokenGetter()) || '').trim();
  }
  const {
    data: { session }
  } = await supabase.auth.getSession();
  return String(session?.access_token || '').trim();
};

const invokeFeatureUsageMonitoring = async <T = any>(
  action: string,
  payload: Record<string, any> = {},
  options: { overrideAccessToken?: string } = {}
): Promise<T> => {
  const token = await resolveAccessToken(options.overrideAccessToken);
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const invoker = customFuimInvoker
    ? customFuimInvoker
    : (fn: string, opts: { body: { action: string; payload: Record<string, any> }; headers: Record<string, string> }) =>
        supabase.functions.invoke(fn, opts);

  const { data, error } = await invoker('feature-usage-monitoring', {
    body: { action, payload },
    headers
  });

  if (error) {
    let detailedMessage = error.message || 'Feature Usage Monitoring request failed.';
    let detailedCode = 'FUIM_INTERNAL_ERROR';
    let details: unknown[] = [];
    try {
      const ctx = (error as any)?.context;
      if (ctx && typeof ctx.json === 'function') {
        const errBody = await ctx.json();
        if (errBody?.error?.message) detailedMessage = String(errBody.error.message);
        else if (typeof errBody?.error === 'string') detailedMessage = errBody.error;
        if (errBody?.error?.code) detailedCode = String(errBody.error.code);
        if (Array.isArray(errBody?.error?.details)) details = errBody.error.details;
      }
    } catch {
      // Preserve default error message
    }
    throw new FuimMonitoringServiceError(detailedMessage, detailedCode, details);
  }

  if (data && typeof data === 'object' && 'success' in data && !data.success) {
    const errObj = (data as any).error;
    throw new FuimMonitoringServiceError(
      errObj?.message || 'Feature Usage Monitoring returned an error.',
      errObj?.code || 'FUIM_INTERNAL_ERROR',
      Array.isArray(errObj?.details) ? errObj.details : []
    );
  }

  if (data && typeof data === 'object' && 'data' in data) {
    return (data as any).data as T;
  }

  return data as T;
};

export const getFuimFilterMetadataBackend = (params: { organization_id?: string } = {}) =>
  invokeFeatureUsageMonitoring<FuimFilterMetadataData>('get-filter-metadata', params);

export const getFuimOverviewBackend = (params: FuimCommonQueryParams = {}) =>
  invokeFeatureUsageMonitoring<FuimOverviewData>('get-overview', params);

export const getFuimFeatureAnalyticsBackend = (params: FuimCommonQueryParams = {}) =>
  invokeFeatureUsageMonitoring<FuimFeatureAnalyticsData>('get-feature-analytics', params);

export const getFuimHeatmapMatrixBackend = (params: FuimCommonQueryParams = {}) =>
  invokeFeatureUsageMonitoring<FuimHeatmapMatrixData>('get-heatmap-matrix', params);

export const getFuimAccountTierAnalyticsBackend = (
  params: Pick<FuimCommonQueryParams, 'date_range' | 'start_date' | 'end_date' | 'include_internal'> = {}
) => invokeFeatureUsageMonitoring<FuimAccountTierAnalyticsData>('get-account-tier-analytics', params);

export const getFuimOrganizationAnalyticsBackend = (params: {
  date_range?: FuimDateRange;
  start_date?: string;
  end_date?: string;
  organization_id?: string;
  org_type?: string;
  include_internal?: boolean;
} = {}) => invokeFeatureUsageMonitoring<FuimOrganizationAnalyticsData>('get-organization-analytics', params);

export const getFuimUserAnalyticsBackend = (params: {
  date_range?: FuimDateRange;
  start_date?: string;
  end_date?: string;
  organization_id?: string;
  role?: string;
  search?: string;
  include_internal?: boolean;
  limit?: number;
} = {}) => invokeFeatureUsageMonitoring<FuimUserAnalyticsData>('get-user-analytics', params);

export const getFuimUserDetailBackend = (params: {
  user_id: string;
  date_range?: FuimDateRange;
  start_date?: string;
  end_date?: string;
}) => invokeFeatureUsageMonitoring<FuimUserDetailData>('get-user-detail', params);

export const listFuimAuditEventsBackend = (params: {
  date_range?: FuimDateRange;
  start_date?: string;
  end_date?: string;
  organization_id?: string;
  user_id?: string;
  feature_id?: string;
  event_type?: FuimEventType | string;
  role?: string;
  execution_status?: FuimExecutionStatus | string;
  search?: string;
  include_internal?: boolean;
  page?: number;
  page_size?: number;
} = {}) => invokeFeatureUsageMonitoring<FuimAuditEventsData>('list-audit-events', params);

export const exportFuimReportBackend = (params: {
  dataset: FuimExportDataset;
  format?: 'csv' | 'json';
  date_range?: FuimDateRange;
  start_date?: string;
  end_date?: string;
  organization_id?: string;
  organizational_unit_id?: string;
  role?: string;
  category?: string;
  org_type?: string;
  user_id?: string;
  feature_id?: string;
  event_type?: string;
  execution_status?: string;
  search?: string;
  include_internal?: boolean;
}) => invokeFeatureUsageMonitoring<FuimExportReportData>('export-fuim-report', params);

export const reconcileFuimRollupsBackend = (params: {
  date_range?: FuimDateRange;
  start_date?: string;
  end_date?: string;
  capture_snapshot?: boolean;
  snapshot_date?: string;
} = {}) => invokeFeatureUsageMonitoring<FuimReconcileRollupsData>('reconcile-rollups', params);

/**
 * Verifies the signed-in Super Admin's password directly against Supabase Auth
 * using an isolated ephemeral client so the active session is untouched, returning
 * a fresh password-authenticated JWT for server-side purge authorization.
 */
export const reauthenticateWithPasswordForFuimToken = async (
  email: string,
  password: string
): Promise<string> => {
  const normalizedEmail = String(email || '').trim();
  if (!normalizedEmail) {
    throw new FuimMonitoringServiceError(
      'Unable to determine your account email for password verification.',
      'FUIM_REAUTH_REQUIRED'
    );
  }
  if (!password) {
    throw new FuimMonitoringServiceError(
      'Please enter your account password to authorize deletion.',
      'FUIM_REAUTH_REQUIRED'
    );
  }

  const ephemeralClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'revos_fuim_reauth_ephemeral'
    }
  });

  const { data, error } = await ephemeralClient.auth.signInWithPassword({
    email: normalizedEmail,
    password
  });

  if (error || !data?.session?.access_token) {
    throw new FuimMonitoringServiceError(
      error?.message || 'Incorrect account password. Deletion was canceled.',
      'FUIM_REAUTH_REQUIRED'
    );
  }

  return data.session.access_token;
};

export const previewPurgeFuimDataBackend = (params: {
  start_date: string;
  end_date: string;
  datasets: FuimPurgeDataset[];
}) => invokeFeatureUsageMonitoring<FuimPurgeResult>('preview-purge-fuim-data', params);

export const purgeFuimDataBackend = (
  params: {
    start_date: string;
    end_date: string;
    datasets: FuimPurgeDataset[];
    confirmation_text: string;
    acknowledge_current_month: boolean;
  },
  freshAccessToken: string
) =>
  invokeFeatureUsageMonitoring<FuimPurgeResult>('purge-fuim-data', params, {
    overrideAccessToken: freshAccessToken
  });

export const escapeFuimCsvCell = (raw: unknown): string => {
  if (raw === null || raw === undefined) return '';
  let str = typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const serializeFuimRowsToCsv = (
  headers: string[],
  rows: Array<Record<string, unknown>>
): string => {
  const headerLine = headers.map((h) => escapeFuimCsvCell(h)).join(',');
  const dataLines = rows.map((row) => headers.map((h) => escapeFuimCsvCell(row[h])).join(','));
  return [headerLine, ...dataLines].join('\n');
};

export const serializeFuimRowsToJson = (rows: Array<Record<string, unknown>>): string =>
  JSON.stringify(rows, null, 2);

export const triggerFuimFileDownload = (filename: string, mimeType: string, content: string): void => {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
