import { supabase } from '../../../lib/supabase';

export type PmsVersionStatus =
  | 'DRAFT'
  | 'VALIDATED'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'SUPERSEDED'
  | 'WITHDRAWN'
  | 'ARCHIVED';

export type PmsValidationStatus = 'NOT_RUN' | 'PASSED' | 'FAILED' | 'STALE';
export type PmsReconciliationStatus = 'PENDING' | 'RECONCILED' | 'DISCREPANCIES' | 'FAILED';
export type PmsPlanCode = 'FREE' | 'PAID' | 'SUPER_PAID' | 'ENTERPRISE';
export type PmsOfferCode =
  | 'FREE_ACCESS'
  | 'PAID_MONTHLY'
  | 'PAID_ANNUAL_AUTO'
  | 'PAID_ANNUAL_MANUAL'
  | 'SUPER_PAID_MONTHLY'
  | 'SUPER_PAID_ANNUAL_AUTO'
  | 'SUPER_PAID_ANNUAL_MANUAL'
  | 'ENTERPRISE_PER_SEAT';

export interface PmsAccountPlan {
  id: string;
  plan_code: PmsPlanCode;
  internal_plan_name: string;
  efme_role_key: string;
  account_category: string;
  display_order: number;
}

export interface PmsPricingVersion {
  id: string;
  version_code: string;
  version_name: string;
  status: PmsVersionStatus;
  validation_status: PmsValidationStatus;
  validation_error_count: number;
  validation_warning_count: number;
  validation_summary: Record<string, any>;
  last_validated_at?: string | null;
  reconciliation_status: PmsReconciliationStatus;
  last_reconciled_at?: string | null;
  currency_code: string;
  effective_from?: string | null;
  effective_until?: string | null;
  change_summary?: string | null;
  source_version_id?: string | null;
  created_by: string;
  updated_by?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  scheduled_publish_at?: string | null;
  published_by?: string | null;
  published_at?: string | null;
  withdrawn_by?: string | null;
  withdrawn_at?: string | null;
  withdrawal_reason?: string | null;
  content_hash?: string | null;
  revision_number: number;
  created_at: string;
  updated_at: string;
}

export interface PmsPlanVersionConfig {
  id: string;
  pricing_version_id: string;
  plan_id: string;
  display_name: string;
  short_description?: string | null;
  long_description?: string | null;
  target_customer_description?: string | null;
  value_proposition?: string | null;
  display_badge?: string | null;
  highlighted: boolean;
  display_order: number;
  validity_days?: number | null;
  cta_label: string;
  cta_route: string;
  is_visible: boolean;
}

export interface PmsPricingOffer {
  id: string;
  pricing_version_id: string;
  plan_id: string;
  offer_code: PmsOfferCode;
  offer_name: string;
  billing_model: 'FREE' | 'SUBSCRIPTION' | 'PREPAID_TERM' | 'OFFLINE_CONTRACT';
  billing_interval: 'MONTHLY' | 'ANNUAL' | 'NONE';
  term_months?: number | null;
  renewal_mode: 'AUTO' | 'MANUAL' | 'NOT_APPLICABLE';
  price_amount: number;
  currency_code: string;
  price_unit: 'ACCOUNT' | 'SEAT' | 'NONE';
  price_reference_period: 'MONTH' | 'YEAR' | 'TERM' | 'NONE';
  reference_monthly_price?: number | null;
  discount_percentage: number;
  renewal_price_amount?: number | null;
  renewal_currency_code?: string | null;
  renewal_price_policy: 'SAME_AS_INITIAL' | 'CURRENT_PUBLISHED_PRICE' | 'FIXED_RENEWAL_PRICE' | 'NOT_APPLICABLE';
  is_online_checkout_allowed: boolean;
  is_available: boolean;
  display_order: number;
  commercial_notes?: string | null;
}

export interface PmsEnterprisePricingConfig {
  id: string;
  pricing_version_id: string;
  price_offer_id: string;
  indicative_price_per_seat: number;
  currency_code: string;
  reference_period: 'MONTH' | 'YEAR';
  minimum_term_months: number;
  prepaid_required: boolean;
  minimum_seats: number;
  default_seats: number;
  maximum_display_seats?: number | null;
  show_calculator: boolean;
  pricing_disclaimer?: string | null;
  contact_sales_label: string;
  contact_sales_route: string;
}

export interface PmsPlanBenefitProfile {
  id: string;
  pricing_version_id: string;
  plan_id: string;
  benefit_code: string;
  benefit_title: string;
  benefit_description: string;
  benefit_category: string;
  source_system: string;
  source_reference?: string | null;
  display_order: number;
  is_visible: boolean;
}

export interface PmsFeatureCategory {
  id: string;
  pricing_version_id: string;
  category_code: string;
  category_name: string;
  category_description?: string | null;
  display_order: number;
  is_visible: boolean;
}

export interface PmsFeaturePresentation {
  id: string;
  pricing_version_id: string;
  feature_id: string;
  category_id?: string | null;
  display_name: string;
  short_description?: string | null;
  detailed_description?: string | null;
  display_order: number;
  is_customer_facing: boolean;
  is_visible: boolean;
  source_verified: boolean;
}

export interface PmsEntitlementPresentation {
  id: string;
  pricing_version_id: string;
  entitlement_id: string;
  category_id?: string | null;
  display_name: string;
  short_description?: string | null;
  unit_display_label?: string | null;
  period_label?: string | null;
  enterprise_scaling_note?: string | null;
  display_order: number;
  is_internal_only: boolean;
  is_visible: boolean;
  source_verified: boolean;
}

export interface PmsEnterpriseCapabilityPresentation {
  id: string;
  pricing_version_id: string;
  plan_id: string;
  capability_code: string;
  capability_name: string;
  capability_description?: string | null;
  uoams_reference: string;
  implementation_status:
    | 'NOT_VERIFIED'
    | 'IN_DEVELOPMENT'
    | 'IMPLEMENTED'
    | 'VERIFIED'
    | 'DEPRECATED';
  source_verified: boolean;
  verified_by?: string | null;
  verified_at?: string | null;
  display_order: number;
  is_visible: boolean;
}

export interface PmsPageContentBlock {
  id: string;
  pricing_version_id: string;
  content_key: string;
  content_type: 'TEXT' | 'FAQ_LIST' | 'JSON' | string;
  content_title?: string | null;
  content_body: any;
  display_location: string;
  display_order: number;
  is_visible: boolean;
}

export interface PmsPricingPublication {
  id: string;
  pricing_version_id: string;
  publication_status: 'ACTIVE' | 'SUPERSEDED' | 'WITHDRAWN';
  published_at: string;
  published_by: string;
  superseded_at?: string | null;
  withdrawn_at?: string | null;
  withdrawn_by?: string | null;
  withdrawal_reason?: string | null;
  content_hash: string;
}

export interface PmsReconciliationFinding {
  code: string;
  source_system: 'EFME' | 'FEATURE_CATALOG' | 'UOAMS';
  severity: 'ERROR' | 'WARNING' | 'INFO';
  status: 'MATCH' | 'DIFFERENCE' | 'MISSING' | 'UNVERIFIED' | 'UNAVAILABLE';
  entity_type: string;
  entity_id: string;
  pms_value?: unknown;
  source_value?: unknown;
  message: string;
}

export interface PmsReconciliationLog {
  id: string;
  pricing_version_id: string;
  source_scope: 'EFME' | 'FEATURE_CATALOG' | 'UOAMS' | 'ALL';
  status: 'RECONCILED' | 'DISCREPANCIES' | 'FAILED';
  discrepancy_count: number;
  discrepancy_details: PmsReconciliationFinding[];
  reconciled_by: string;
  created_at: string;
}

export interface PmsAuditEvent {
  id: string;
  pricing_version_id?: string | null;
  actor_user_id: string;
  actor_role: string;
  action_type: string;
  entity_type: string;
  entity_id?: string | null;
  old_values?: Record<string, any> | null;
  new_values?: Record<string, any> | null;
  reason?: string | null;
  result: 'SUCCESS' | 'FAILED' | 'DENIED';
  created_at: string;
}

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

export interface LiveEfmeCatalogEntry {
  id: string;
  feature_key: string;
  feature_name: string;
  category: string;
  description: string | null;
  display_order: number;
  is_internal_admin_only: boolean;
  role_eligibility: Record<'free_user' | 'paid_user' | 'super_paid_user' | 'enterprise_user', boolean>;
}

export interface LiveEfmeEntitlementEntry {
  id: string;
  entitlement_key: string;
  entitlement_name: string;
  description: string | null;
  unit_label: string | null;
  value_type: string;
  reset_cadence: string | null;
  seat_scalable: boolean;
  display_order: number;
  is_internal_rate_limit: boolean;
  role_values: Record<
    'free_user' | 'paid_user' | 'super_paid_user' | 'enterprise_user',
    {
      value_numeric: number | null;
      value_text: string | null;
      is_unlimited: boolean;
      display_value: string;
    }
  >;
}

export interface LiveEfmeSnapshot {
  fetched_at: string;
  features: LiveEfmeCatalogEntry[];
  customer_features: LiveEfmeCatalogEntry[];
  entitlements: LiveEfmeEntitlementEntry[];
  customer_entitlements: LiveEfmeEntitlementEntry[];
  excluded_internal_feature_ids: string[];
  hidden_internal_entitlement_ids: string[];
}

export interface LiveUoamsInspection {
  inspected_at: string;
  source_available: boolean;
  tables: Array<{
    table: string;
    capability_codes: string[];
    reachable: boolean;
    row_count: number | null;
    error?: string;
  }>;
  implemented_by_capability_code: Record<string, boolean>;
}

export interface PmsVersionBundle {
  version: PmsPricingVersion;
  plan_configs: PmsPlanVersionConfig[];
  offers: PmsPricingOffer[];
  enterprise_config: PmsEnterprisePricingConfig | null;
  benefit_profiles: PmsPlanBenefitProfile[];
  feature_categories: PmsFeatureCategory[];
  feature_presentations: PmsFeaturePresentation[];
  entitlement_presentations: PmsEntitlementPresentation[];
  enterprise_capabilities: PmsEnterpriseCapabilityPresentation[];
  page_contents: PmsPageContentBlock[];
  reconciliation_logs: PmsReconciliationLog[];
  publications: PmsPricingPublication[];
}

export interface PmsAdminOverviewData {
  governance_settings: PmsGovernanceSettings;
  granted_permissions: string[];
  account_plans: PmsAccountPlan[];
  versions: PmsPricingVersion[];
  active_publication: PmsPricingPublication | null;
  selected_version_id: string | null;
  selected_bundle: PmsVersionBundle | null;
  live_efme: LiveEfmeSnapshot;
  live_uoams: LiveUoamsInspection;
}

export interface ValidationFinding {
  code: string;
  category: string;
  severity: 'ERROR' | 'WARNING' | 'INFO';
  entity: string;
  message: string;
}

export interface ValidationReportResult {
  pricing_version_id: string;
  version_code: string;
  validation_status: 'PASSED' | 'FAILED';
  can_approve: boolean;
  can_publish: boolean;
  summary: {
    errors: number;
    warnings: number;
    info: number;
    rule_version: string;
  };
  results: ValidationFinding[];
}

export interface ReconciliationReportResult {
  pricing_version_id: string;
  version_code: string;
  source_scope: string;
  reconciliation_status: 'RECONCILED' | 'DISCREPANCIES' | 'FAILED';
  reconciled_at: string;
  checked_count: number;
  discrepancy_count: number;
  error_count: number;
  warning_count: number;
  sources: {
    EFME: { status: string; discrepancies: PmsReconciliationFinding[] };
    FEATURE_CATALOG: { status: string; discrepancies: PmsReconciliationFinding[] };
    UOAMS: { status: string; discrepancies: PmsReconciliationFinding[] };
  };
  findings: PmsReconciliationFinding[];
}

export class PmsServiceError extends Error {
  code: string;
  details: unknown[];

  constructor(message: string, code = 'PMS_INTERNAL_ERROR', details: unknown[] = []) {
    super(message);
    this.name = 'PmsServiceError';
    this.code = code;
    this.details = details;
  }
}

const invokePmsAdmin = async <T = any>(
  action: string,
  payload: Record<string, any> = {}
): Promise<T> => {
  const {
    data: { session }
  } = await supabase.auth.getSession();

  const headers: Record<string, string> = {};
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const { data, error } = await supabase.functions.invoke('pms-admin', {
    body: { action, payload },
    headers
  });

  if (error) {
    let detailedMessage = error.message || 'PMS Edge Function invocation failed.';
    let detailedCode = 'PMS_INTERNAL_ERROR';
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
      // keep default error
    }
    throw new PmsServiceError(detailedMessage, detailedCode, details);
  }

  if (data && typeof data === 'object' && 'success' in data && !data.success) {
    const errObj = (data as any).error;
    throw new PmsServiceError(
      errObj?.message || 'PMS request returned an error.',
      errObj?.code || 'PMS_INTERNAL_ERROR',
      Array.isArray(errObj?.details) ? errObj.details : []
    );
  }

  if (data && typeof data === 'object' && 'data' in data) {
    return (data as any).data as T;
  }

  return data as T;
};

export const getPmsAdminDataBackend = async (
  pricingVersionId?: string | null,
  autoSeed = true
): Promise<PmsAdminOverviewData> => {
  return invokePmsAdmin<PmsAdminOverviewData>('get-pms-admin-data', {
    ...(pricingVersionId ? { pricing_version_id: pricingVersionId } : {}),
    auto_seed: autoSeed
  });
};

export const seedInitialDraftBackend = async (
  versionCode = 'PMS-1.0'
): Promise<PmsVersionBundle> => {
  return invokePmsAdmin<PmsVersionBundle>('seed-initial-draft', {
    version_code: versionCode
  });
};

export const createPricingVersionBackend = async (params: {
  version_code: string;
  version_name: string;
  currency_code: string;
  effective_from?: string | null;
  effective_until?: string | null;
  change_summary?: string | null;
  clone_from_version_id?: string | null;
}): Promise<{ version: PmsPricingVersion; bundle: PmsVersionBundle }> => {
  return invokePmsAdmin('create-pricing-version', params);
};

export const updateVersionMetadataBackend = async (params: {
  pricing_version_id: string;
  expected_revision_number?: number;
  version_name?: string;
  currency_code?: string;
  effective_from?: string | null;
  effective_until?: string | null;
  change_summary?: string | null;
}): Promise<PmsPricingVersion> => {
  return invokePmsAdmin('update-version-metadata', params);
};

export const deleteDraftVersionBackend = async (
  pricingVersionId: string
): Promise<{ deleted_version_id: string; version_code: string }> => {
  return invokePmsAdmin('delete-draft-version', {
    pricing_version_id: pricingVersionId
  });
};

export const initializeDraftScaffoldBackend = async (
  pricingVersionId: string
): Promise<{
  bundle: PmsVersionBundle;
  scaffold_summary: {
    added_plan_configs: number;
    added_offers: number;
    added_enterprise_config: boolean;
    added_feature_ids: string[];
    added_entitlement_ids: string[];
  };
}> => {
  return invokePmsAdmin('initialize-draft-scaffold', {
    pricing_version_id: pricingVersionId
  });
};

export const syncMissingCatalogPresentationsBackend = async (
  pricingVersionId: string
): Promise<{
  bundle: PmsVersionBundle;
  sync_summary: {
    added_feature_ids: string[];
    added_entitlement_ids: string[];
  };
}> => {
  return invokePmsAdmin('sync-missing-catalog-presentations', {
    pricing_version_id: pricingVersionId
  });
};

export type PmsMutableEntityType =
  | 'PLAN_PRESENTATION'
  | 'PRICE_OFFER'
  | 'ENTERPRISE_PRICING'
  | 'BENEFIT_PROFILE'
  | 'FEATURE_CATEGORY'
  | 'FEATURE_PRESENTATION'
  | 'ENTITLEMENT_PRESENTATION'
  | 'ORG_CAPABILITY'
  | 'PAGE_CONTENT';

export const mutatePricingConfigBackend = async (params: {
  pricing_version_id: string;
  expected_revision_number?: number;
  entity_type: PmsMutableEntityType;
  operation?: 'CREATE' | 'UPDATE' | 'DELETE';
  entity_id?: string;
  data?: Record<string, any>;
}): Promise<{ entity: any; version: PmsPricingVersion }> => {
  return invokePmsAdmin('update-pricing-configuration', params);
};

export const updateGovernanceSettingsBackend = async (
  patch: Partial<PmsGovernanceSettings>
): Promise<PmsGovernanceSettings> => {
  return invokePmsAdmin('update-governance-settings', patch);
};

export const reconcilePmsSourceDataBackend = async (
  pricingVersionId: string,
  sourceScope: 'EFME' | 'FEATURE_CATALOG' | 'UOAMS' | 'ALL' = 'ALL'
): Promise<ReconciliationReportResult> => {
  return invokePmsAdmin('reconcile-pms-source-data', {
    pricing_version_id: pricingVersionId,
    source_scope: sourceScope
  });
};

export const validatePricingVersionBackend = async (
  pricingVersionId: string,
  validationScope: 'PRE_APPROVAL' | 'PUBLICATION' = 'PRE_APPROVAL'
): Promise<ValidationReportResult> => {
  return invokePmsAdmin('validate-pricing-version', {
    pricing_version_id: pricingVersionId,
    validation_scope: validationScope
  });
};

export const approvePricingVersionBackend = async (
  pricingVersionId: string,
  approvalComment: string,
  expectedRevisionNumber?: number
): Promise<{ version: PmsPricingVersion; content_hash: string }> => {
  return invokePmsAdmin('approve-pricing-version', {
    pricing_version_id: pricingVersionId,
    approval_comment: approvalComment,
    ...(expectedRevisionNumber !== undefined ? { expected_revision_number: expectedRevisionNumber } : {})
  });
};

export const publishPricingVersionBackend = async (params: {
  pricing_version_id: string;
  effective_from?: string | null;
  schedule_only?: boolean;
  publication_comment?: string;
}): Promise<{
  version: PmsPricingVersion;
  publication: PmsPricingPublication | null;
  superseded_version_id?: string | null;
  scheduled: boolean;
}> => {
  return invokePmsAdmin('publish-pricing-version', params);
};

export const withdrawPricingPublicationBackend = async (params: {
  publication_id?: string | null;
  pricing_version_id?: string | null;
  withdrawal_reason: string;
}): Promise<{ publication: PmsPricingPublication; version: PmsPricingVersion }> => {
  return invokePmsAdmin('withdraw-pricing-publication', params);
};

export const revertVersionToDraftBackend = async (
  pricingVersionId: string,
  reason?: string
): Promise<PmsPricingVersion> => {
  return invokePmsAdmin('revert-version-to-draft', {
    pricing_version_id: pricingVersionId,
    reason
  });
};

export const archivePricingVersionBackend = async (
  pricingVersionId: string,
  reason?: string
): Promise<PmsPricingVersion> => {
  return invokePmsAdmin('archive-pricing-version', {
    pricing_version_id: pricingVersionId,
    reason
  });
};

export const restoreVersionAsDraftBackend = async (params: {
  pricing_version_id: string;
  new_version_code?: string;
  new_version_name?: string;
}): Promise<{ version: PmsPricingVersion; bundle: PmsVersionBundle }> => {
  return invokePmsAdmin('restore-version-as-draft', params);
};

export const getPricingVersionHistoryBackend = async (params: {
  include_archived?: boolean;
  base_version_id?: string | null;
  compare_version_id?: string | null;
} = {}): Promise<{
  versions: PmsPricingVersion[];
  publications: PmsPricingPublication[];
  comparison: Array<{
    offer_code: string;
    base: { price_amount: number; currency_code: string; discount_percentage: number; renewal_mode: string } | null;
    target: { price_amount: number; currency_code: string; discount_percentage: number; renewal_mode: string } | null;
  }> | null;
}> => {
  return invokePmsAdmin('get-pricing-version-history', params);
};

export const getPricingAuditLogsBackend = async (params: {
  pricing_version_id?: string | null;
  action_type?: string | null;
  page?: number;
  page_size?: number;
} = {}): Promise<{
  events: PmsAuditEvent[];
  page: number;
  page_size: number;
  total_count: number;
}> => {
  return invokePmsAdmin('get-pricing-audit-logs', params);
};

export const invalidatePublicCacheBackend = async (): Promise<{ invalidated: boolean }> => {
  return invokePmsAdmin('invalidate-public-cache', {});
};

// Monetary & preview helpers mirroring backend rules cleanly for live Console feedback
export const SUPPORTED_PMS_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY', 'CNY'] as const;

export const formatPmsMoney = (amount: number | null | undefined, currencyCode = 'USD'): string => {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) return '—';
  const cur = String(currencyCode || 'USD').toUpperCase();
  const zeroDec = cur === 'JPY';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: cur,
      minimumFractionDigits: zeroDec ? 0 : 2,
      maximumFractionDigits: zeroDec ? 0 : 2
    }).format(Number(amount));
  } catch {
    return `${cur} ${Number(amount).toFixed(zeroDec ? 0 : 2)}`;
  }
};

export const computeAnnualPreview = (monthlyPrice: number, annualPrice: number) => {
  const m = Number.isFinite(monthlyPrice) && monthlyPrice > 0 ? monthlyPrice : 0;
  const a = Number.isFinite(annualPrice) && annualPrice >= 0 ? annualPrice : 0;
  const annualReferenceTotal = Number((m * 12).toFixed(2));
  const annualSavings = Number(Math.max(0, annualReferenceTotal - a).toFixed(2));
  const effectiveMonthly = Number((a / 12).toFixed(2));
  const actualDiscountPct =
    annualReferenceTotal > 0
      ? Number((((annualReferenceTotal - a) / annualReferenceTotal) * 100).toFixed(2))
      : 0;
  return {
    annualReferenceTotal,
    annualSavings,
    effectiveMonthly,
    actualDiscountPct
  };
};

export const PMS_BENEFIT_CATEGORIES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'CORE_CAPABILITY', label: 'Core Capability' },
  { value: 'ADVANCED_CAPABILITY', label: 'Advanced Capability' },
  { value: 'AI_INTELLIGENCE', label: 'AI Intelligence' },
  { value: 'USAGE_ALLOWANCE', label: 'Usage Allowance' },
  { value: 'ORGANIZATIONAL_CAPABILITY', label: 'Organizational' },
  { value: 'SERVICE_AND_SUPPORT', label: 'Service & Support' },
  { value: 'ACCOUNT_VALIDITY', label: 'Account Validity' }
];

export const PMS_CAPABILITY_STATUSES: ReadonlyArray<
  PmsEnterpriseCapabilityPresentation['implementation_status']
> = ['NOT_VERIFIED', 'IN_DEVELOPMENT', 'IMPLEMENTED', 'VERIFIED', 'DEPRECATED'];

export const computeAnnualPriceFromDiscount = (
  monthlyPrice: number,
  discountPercentage: number,
  currencyCode = 'USD'
): number | null => {
  if (!Number.isFinite(monthlyPrice) || monthlyPrice <= 0) return null;
  if (!Number.isFinite(discountPercentage)) return null;
  const clampedPct = Math.min(95, Math.max(0, discountPercentage));
  const rawAnnual = monthlyPrice * 12 * (1 - clampedPct / 100);
  const decimals = String(currencyCode || 'USD').toUpperCase() === 'JPY' ? 0 : 2;
  const factor = Math.pow(10, decimals);
  return Math.round((rawAnnual + Number.EPSILON) * factor) / factor;
};

export const computeMonthlyPriceFromDiscount = (
  listMonthlyPrice: number,
  discountPercentage: number,
  currencyCode = 'USD'
): number | null => {
  if (!Number.isFinite(listMonthlyPrice) || listMonthlyPrice <= 0) return null;
  if (!Number.isFinite(discountPercentage)) return null;
  const clampedPct = Math.min(95, Math.max(0, discountPercentage));
  const rawMonthly = listMonthlyPrice * (1 - clampedPct / 100);
  const decimals = String(currencyCode || 'USD').toUpperCase() === 'JPY' ? 0 : 2;
  const factor = Math.pow(10, decimals);
  return Math.round((rawMonthly + Number.EPSILON) * factor) / factor;
};

export const computeMonthlyPromoDiscountPct = (
  listMonthlyPrice: number,
  promoMonthlyPrice: number
): number => {
  if (!Number.isFinite(listMonthlyPrice) || listMonthlyPrice <= 0) return 0;
  if (!Number.isFinite(promoMonthlyPrice) || promoMonthlyPrice < 0 || promoMonthlyPrice >= listMonthlyPrice) {
    return 0;
  }
  return Number((((listMonthlyPrice - promoMonthlyPrice) / listMonthlyPrice) * 100).toFixed(2));
};

export const computeEnterpriseIndicativePreview = (
  pricePerSeat: number,
  seats: number,
  referencePeriod: 'MONTH' | 'YEAR',
  minimumTermMonths: number
) => {
  const unit = Math.max(0, Number(pricePerSeat || 0));
  const qty = Math.max(1, Math.round(Number(seats || 1)));
  const minMonths = Math.max(1, Math.round(Number(minimumTermMonths || 24)));
  const perPeriodTotal = Number((unit * qty).toFixed(2));
  const multiplier = referencePeriod === 'YEAR' ? Math.max(1, Math.ceil(minMonths / 12)) : minMonths;
  const minCommitmentTotal = Number((perPeriodTotal * multiplier).toFixed(2));
  return {
    perPeriodTotal,
    minCommitmentTotal,
    multiplier
  };
};
