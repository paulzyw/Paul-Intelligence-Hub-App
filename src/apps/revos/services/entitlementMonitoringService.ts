import { createClient } from '@supabase/supabase-js';
import { supabase, supabaseAnonKey, supabaseUrl } from '../../../lib/supabase';

export type MonitoringDateRange = '7d' | '30d' | '90d' | 'current_month' | 'all' | 'custom';
export type MonitoringRiskBand = 'healthy' | 'warning' | 'critical' | 'exhausted' | 'unlimited';
export type MonitoringLedgerType = 'ai_calls' | 'resource_events' | 'reconciliation' | 'admin_audit';
export type MonitoringExportDataset =
  | 'transactions'
  | 'organizations'
  | 'reconciliation'
  | 'storage'
  | 'ai_analytics'
  | 'resource_events';

export interface UtilizationGauge {
  used: number;
  limit: number;
  pct: number;
  band: MonitoringRiskBand;
}

export interface NormalizedOrgUsageRow {
  organization_id: string;
  name: string;
  org_type: 'Enterprise' | 'Personal';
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
  ai_credit_band: MonitoringRiskBand;
  input_token_per_month: number;
  output_token_per_month: number;
  estimated_ai_cost_usd_month: number;
  ai_credit_reset_month: string;
  is_stale_month: boolean;
  gtmos: UtilizationGauge;
  leads: UtilizationGauge;
  pipeline: UtilizationGauge;
  ve: UtilizationGauge;
  seats: UtilizationGauge;
  retention_days: number;
  expires_at: string | null;
  days_until_expiry: number | null;
  storage_estimated_db_bytes: number;
  storage_object_bytes: number;
  storage_total_bytes: number;
  storage_records_count: number;
  highest_risk_band: MonitoringRiskBand;
  created_at: string;
}

export interface MonitoringOverviewData {
  current_pt_month: string;
  date_window: {
    date_range: string;
    start_date_pt: string | null;
    end_date_pt: string;
  };
  kpis: {
    total_organizations: number;
    enterprise_organizations: number;
    personal_organizations: number;
    active_organizations: number;
    suspended_organizations: number;
    total_users: number;
    active_licensed_users: number;
    total_ai_credits_entitled: number;
    total_ai_credits_consumed: number;
    ai_credit_utilization_pct: number;
    ai_credit_band: MonitoringRiskBand;
    total_input_tokens_month: number;
    total_output_tokens_month: number;
    total_tokens_month: number;
    total_ai_cost_usd_month: number;
    requests_in_window: number;
    blocked_requests_in_window: number;
    error_requests_in_window: number;
    credits_logged_in_window: number;
    cost_logged_in_window_usd: number;
    high_risk_org_count: number;
    exhausted_org_count: number;
    active_alert_count: number;
    database_bytes: number;
    database_quota_bytes: number;
    database_pct: number;
    storage_bucket_bytes: number;
    storage_quota_bytes: number;
    storage_pct: number;
    latest_storage_snapshot_date: string | null;
  };
  resource_totals: {
    gtmos: UtilizationGauge;
    leads: UtilizationGauge;
    pipeline: UtilizationGauge;
    ve: UtilizationGauge;
    enterprise_seats: UtilizationGauge;
  };
  monthly_ai_trend: Array<{
    period_month: string;
    credits_consumed: number;
    ai_credit_limit: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    requests: number;
    is_live_current_month: boolean;
  }>;
  monthly_ai_trend_all_time?: Array<{
    period_month: string;
    credits_consumed: number;
    ai_credit_limit: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    requests: number;
    is_live_current_month: boolean;
  }>;
  daily_ai_trend: Array<{
    date_pt: string;
    requests: number;
    blocked_requests: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  daily_ai_trend_all_time?: Array<{
    date_pt: string;
    requests: number;
    blocked_requests: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  top_ai_orgs: NormalizedOrgUsageRow[];
  watchlist: NormalizedOrgUsageRow[];
  recent_alerts: Array<{
    id: string;
    run_id: string;
    organization_id: string | null;
    org_name: string;
    check_category: string;
    severity: 'info' | 'warning' | 'critical';
    discrepancy_type: string;
    expected_value: string | null;
    actual_value: string | null;
    auto_remediated: boolean;
    detected_at: string;
    resolved_at: string | null;
  }>;
}

export interface AiCreditAnalyticsData {
  current_pt_month: string;
  filters: {
    organization_id: string | null;
    model: string | null;
    engine: string | null;
    request_status: string | null;
    date_range: string;
    start_date_pt: string | null;
    end_date_pt: string;
  };
  summary: {
    total_calls: number;
    successful_calls: number;
    blocked_calls: number;
    rate_limited_calls: number;
    error_calls: number;
    total_input_tokens: number;
    total_output_tokens: number;
    total_cached_tokens: number;
    total_tokens: number;
    total_credits_consumed: number;
    total_cost_usd: number;
    avg_latency_ms: number;
  };
  daily_series: Array<{
    date_pt: string;
    requests: number;
    successful_requests: number;
    failed_requests: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  daily_series_all_time?: Array<{
    date_pt: string;
    requests: number;
    successful_requests: number;
    failed_requests: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  monthly_history: Array<{
    period_month: string;
    credits_consumed: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    requests: number;
    is_live_current_month: boolean;
  }>;
  by_model: Array<{
    model: string;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    credits_consumed: number;
    cost_usd: number;
    avg_latency_ms: number;
  }>;
  by_engine: Array<{
    engine: string;
    calls: number;
    error_calls: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  by_status: Array<{
    request_status: string;
    calls: number;
    credits_consumed: number;
  }>;
  top_organizations: Array<{
    organization_id: string;
    org_name: string;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  top_users: Array<{
    user_id: string;
    email: string;
    full_name: string;
    role: string;
    org_name: string;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  active_rate_cards: Array<{
    id: string;
    ai_model: string;
    input_token_price_per_million: number;
    output_token_price_per_million: number;
    credit_input_tokens: number;
    credit_output_tokens: number;
    one_unit_credit_equivalent: number;
    equivalent_currency: string;
    updated_at: string;
  }>;
}

export interface ResourceConsumptionData {
  authoritative_quotas: Record<
    'gtmos_campaign' | 'lead_record' | 'pipeline_opportunity' | 've_business_case' | 'enterprise_seat',
    { label: string; entitlement_id: string } & UtilizationGauge
  >;
  by_resource_type: Array<{
    resource_type: string;
    created: number;
    status_changed: number;
    archived: number;
    restored: number;
    deleted: number;
    net_delta: number;
  }>;
  timeline_daily: Array<{
    date_pt: string;
    gtmos_created: number;
    leads_created: number;
    pipeline_created: number;
    ve_created: number;
    archived_or_deleted: number;
    status_changed: number;
    total_events: number;
  }>;
  timeline_daily_all_time?: Array<{
    date_pt: string;
    gtmos_created: number;
    leads_created: number;
    pipeline_created: number;
    ve_created: number;
    archived_or_deleted: number;
    status_changed: number;
    total_events: number;
  }>;
  high_utilization_orgs: NormalizedOrgUsageRow[];
  recent_events: Array<{
    id: string;
    org_id: string | null;
    org_name: string;
    user_id: string | null;
    user_email: string;
    user_name: string;
    resource_type: string;
    source_table: string;
    source_record_id: string;
    event_type: string;
    quantity_delta: number;
    record_label: string | null;
    occurred_at: string;
  }>;
}

export interface OrgUsageDirectoryData {
  items: NormalizedOrgUsageRow[];
  total: number;
  page: number;
  page_size: number;
  summary: {
    total_orgs: number;
    enterprise_count: number;
    personal_count: number;
    warning_or_higher: number;
    exhausted_count: number;
  };
}

export interface OrgUsageDetailData {
  organization: NormalizedOrgUsageRow;
  matrix_baseline: {
    compared_role: string;
    seat_multiplier: number;
    expected: Record<string, number | null>;
  };
  members: Array<{
    membership_id: string;
    user_id: string;
    email: string;
    full_name: string;
    platform_role: string;
    membership_role: string;
    membership_status: string;
    license_status: string;
    records_created: number;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  daily_ai_trend: Array<{
    date_pt: string;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    credits_consumed: number;
    cost_usd: number;
  }>;
  monthly_history: Array<{
    period_month: string;
    ai_credit_limit_snapshot: number;
    ai_credits_consumed_snapshot: number;
    input_tokens_snapshot: number;
    output_tokens_snapshot: number;
    total_requests_snapshot: number;
    total_cost_usd_snapshot: number;
  }>;
  recent_ai_logs: any[];
  recent_resource_events: any[];
  storage_snapshot: {
    snapshot_date: string;
    estimated_db_bytes: number;
    storage_object_bytes: number;
    storage_object_count: number;
    total_footprint_bytes: number;
    total_records_count: number;
    module_breakdown: Record<string, number>;
  } | null;
  storage_history: Array<{
    snapshot_date: string;
    estimated_db_bytes: number;
    storage_object_bytes: number;
    total_footprint_bytes: number;
  }>;
  reconciliation_alerts: any[];
}

export interface StorageMetricsData {
  latest_snapshot: {
    id: string;
    snapshot_date: string;
    captured_at: string;
    capture_source: string;
    total_database_bytes: number;
    public_schema_bytes: number;
    total_storage_bucket_bytes: number;
    total_storage_objects: number;
    configured_db_quota_bytes: number;
    configured_storage_quota_bytes: number;
    db_utilization: UtilizationGauge;
    storage_utilization: UtilizationGauge;
  } | null;
  history: Array<{
    snapshot_date: string;
    capture_source: string;
    total_database_bytes: number;
    public_schema_bytes: number;
    total_storage_bucket_bytes: number;
    total_storage_objects: number;
  }>;
  top_tables: Array<{
    table_name: string;
    row_estimate: number;
    total_bytes: number;
    table_bytes: number;
    index_bytes: number;
    toast_bytes: number;
  }>;
  buckets: Array<{
    bucket_id: string;
    object_count: number;
    total_bytes: number;
  }>;
  organization_footprints: Array<{
    organization_id: string;
    org_name: string;
    org_type: string;
    org_status: string;
    estimated_db_bytes: number;
    storage_object_bytes: number;
    storage_object_count: number;
    total_footprint_bytes: number;
    total_records_count: number;
    share_of_platform_pct: number;
    module_breakdown: Record<string, number>;
  }>;
}

export interface TransactionsLedgerData {
  ledger_type: MonitoringLedgerType;
  items: any[];
  total: number;
  page: number;
  page_size: number;
  summary?: {
    total_credits: number;
    total_cost_usd: number;
    total_tokens: number;
  };
}

export interface ReconciliationRunData {
  audit_result: {
    status: string;
    run_id: string;
    pt_month: string;
    auto_remediate: boolean;
    findings_count: number;
    critical_count: number;
    warning_count: number;
    remediated_count: number;
    executed_at: string;
  };
  run_findings: any[];
  recent_logs: any[];
}

export interface ExportReportData {
  dataset: MonitoringExportDataset;
  format: 'csv' | 'json';
  filename: string;
  mime_type: string;
  row_count: number;
  content: string;
}

export class EntitlementMonitoringServiceError extends Error {
  code: string;
  details: unknown[];

  constructor(message: string, code = 'MONITORING_INTERNAL_ERROR', details: unknown[] = []) {
    super(message);
    this.name = 'EntitlementMonitoringServiceError';
    this.code = code;
    this.details = details;
  }
}

const invokeEntitlementMonitoring = async <T = any>(
  action: string,
  payload: Record<string, any> = {},
  options: { overrideAccessToken?: string } = {}
): Promise<T> => {
  let token = options.overrideAccessToken?.trim() || '';
  if (!token) {
    const {
      data: { session }
    } = await supabase.auth.getSession();
    token = session?.access_token || '';
  }

  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const { data, error } = await supabase.functions.invoke('entitlement-monitoring', {
    body: { action, payload },
    headers
  });

  if (error) {
    let detailedMessage = error.message || 'Entitlement Monitoring request failed.';
    let detailedCode = 'MONITORING_INTERNAL_ERROR';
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
      // Keep default error message
    }
    throw new EntitlementMonitoringServiceError(detailedMessage, detailedCode, details);
  }

  if (data && typeof data === 'object' && 'success' in data && !data.success) {
    const errObj = (data as any).error;
    throw new EntitlementMonitoringServiceError(
      errObj?.message || 'Entitlement Monitoring returned an error.',
      errObj?.code || 'MONITORING_INTERNAL_ERROR',
      Array.isArray(errObj?.details) ? errObj.details : []
    );
  }

  if (data && typeof data === 'object' && 'data' in data) {
    return (data as any).data as T;
  }

  return data as T;
};

export const getMonitoringOverviewBackend = (params: {
  date_range?: MonitoringDateRange;
  start_date?: string;
  end_date?: string;
  organization_id?: string;
} = {}) => invokeEntitlementMonitoring<MonitoringOverviewData>('get-overview', params);

export const getMonitoringAiAnalyticsBackend = (params: {
  date_range?: MonitoringDateRange;
  start_date?: string;
  end_date?: string;
  organization_id?: string;
  model?: string;
  engine?: string;
  request_status?: string;
} = {}) => invokeEntitlementMonitoring<AiCreditAnalyticsData>('get-ai-credit-analytics', params);

export const getMonitoringResourceConsumptionBackend = (params: {
  date_range?: MonitoringDateRange;
  start_date?: string;
  end_date?: string;
  organization_id?: string;
  resource_type?: string;
  event_type?: string;
} = {}) => invokeEntitlementMonitoring<ResourceConsumptionData>('get-resource-consumption', params);

export const listMonitoringOrgUsageBackend = (params: {
  search?: string;
  org_type?: string;
  status?: string;
  risk_level?: string;
  sort_by?: string;
  sort_dir?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
} = {}) => invokeEntitlementMonitoring<OrgUsageDirectoryData>('list-org-usage', params);

export const getMonitoringOrgDetailBackend = (params: {
  organization_id: string;
  date_range?: MonitoringDateRange;
  start_date?: string;
  end_date?: string;
}) => invokeEntitlementMonitoring<OrgUsageDetailData>('get-org-usage-detail', params);

export const getMonitoringStorageMetricsBackend = () =>
  invokeEntitlementMonitoring<StorageMetricsData>('get-storage-metrics', {});

export const captureMonitoringStorageSnapshotBackend = (params: {
  db_quota_bytes?: number;
  storage_quota_bytes?: number;
} = {}) =>
  invokeEntitlementMonitoring<{ snapshot_result: any; storage_metrics: StorageMetricsData | null }>(
    'capture-storage-snapshot',
    params
  );

export const updateMonitoringStorageQuotasBackend = (params: {
  db_quota_bytes?: number;
  storage_quota_bytes?: number;
}) =>
  invokeEntitlementMonitoring<{
    configured_db_quota_bytes: number;
    configured_storage_quota_bytes: number;
    storage_metrics: StorageMetricsData | null;
  }>('update-storage-quotas', params);

export const listMonitoringTransactionsBackend = (params: {
  ledger_type?: MonitoringLedgerType;
  organization_id?: string;
  user_id?: string;
  engine?: string;
  model?: string;
  request_status?: string;
  reservation_status?: string;
  resource_type?: string;
  event_type?: string;
  severity?: string;
  search?: string;
  date_range?: MonitoringDateRange;
  start_date?: string;
  end_date?: string;
  page?: number;
  page_size?: number;
} = {}) => invokeEntitlementMonitoring<TransactionsLedgerData>('list-transactions', params);

export const runMonitoringReconciliationBackend = (params: {
  auto_remediate?: boolean;
} = {}) => invokeEntitlementMonitoring<ReconciliationRunData>('run-reconciliation', params);

export const exportMonitoringReportBackend = (params: {
  dataset: MonitoringExportDataset;
  format?: 'csv' | 'json';
  organization_id?: string;
  date_range?: MonitoringDateRange;
  start_date?: string;
  end_date?: string;
  engine?: string;
  model?: string;
  request_status?: string;
  search?: string;
}) => invokeEntitlementMonitoring<ExportReportData>('export-report', params);

export type PurgeMonitoringDataset =
  | 'gemini_usage_logs'
  | 'resource_consumption_events'
  | 'storage_usage_snapshots'
  | 'entitlement_reconciliation_logs'
  | 'ai_credit_period_summaries';

export interface PurgeMonitoringCounts {
  gemini_usage_logs: number;
  resource_consumption_events: number;
  storage_usage_snapshots: number;
  org_storage_snapshots_cascaded: number;
  entitlement_reconciliation_logs: number;
  ai_credit_period_summaries: number;
}

export interface PurgeMonitoringResult {
  dry_run: boolean;
  start_date_pt: string;
  end_date_pt: string;
  pt_today: string;
  current_pt_month: string;
  touches_current_month: boolean;
  datasets: PurgeMonitoringDataset[];
  covered_summary_months: string[];
  latest_snapshot_preserved: boolean;
  latest_snapshot_date: string | null;
  counts: PurgeMonitoringCounts;
  total_rows: number;
}

/**
 * Verifies the signed-in Super Admin's password directly against Supabase Auth
 * using a non-persistent ephemeral client so the active session is never disrupted,
 * returning a freshly minted password-authenticated JWT for server-side verification.
 */
export const reauthenticateWithPasswordForFreshToken = async (
  email: string,
  password: string
): Promise<string> => {
  const normalizedEmail = String(email || '').trim();
  if (!normalizedEmail) {
    throw new EntitlementMonitoringServiceError(
      'Unable to determine your account email for password verification.',
      'MONITORING_REAUTH_REQUIRED'
    );
  }
  if (!password) {
    throw new EntitlementMonitoringServiceError(
      'Please enter your account password to authorize deletion.',
      'MONITORING_REAUTH_REQUIRED'
    );
  }

  const ephemeralClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'revos_monitoring_reauth_ephemeral'
    }
  });

  const { data, error } = await ephemeralClient.auth.signInWithPassword({
    email: normalizedEmail,
    password
  });

  if (error || !data?.session?.access_token) {
    throw new EntitlementMonitoringServiceError(
      error?.message || 'Incorrect account password. Deletion was canceled.',
      'MONITORING_REAUTH_REQUIRED'
    );
  }

  return data.session.access_token;
};

export const previewPurgeMonitoringDataBackend = (params: {
  start_date: string;
  end_date: string;
  datasets: PurgeMonitoringDataset[];
}) =>
  invokeEntitlementMonitoring<PurgeMonitoringResult>('preview-purge-monitoring-data', params);

export const purgeMonitoringDataBackend = (
  params: {
    start_date: string;
    end_date: string;
    datasets: PurgeMonitoringDataset[];
    confirmation_text: string;
    acknowledge_current_month: boolean;
  },
  freshAccessToken: string
) =>
  invokeEntitlementMonitoring<PurgeMonitoringResult>('purge-monitoring-data', params, {
    overrideAccessToken: freshAccessToken
  });

export const triggerMonitoringFileDownload = (filename: string, mimeType: string, content: string) => {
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
