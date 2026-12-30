export type PublicPlanCode = 'FREE' | 'PAID' | 'SUPER_PAID' | 'ENTERPRISE';

export type PublicBillingSelection = 'MONTHLY' | 'ANNUAL_AUTO' | 'ANNUAL_MANUAL';

export type PublicRenewalMode = 'NONE' | 'AUTO' | 'MANUAL';

export type PublicBillingModel = 'FREE' | 'SUBSCRIPTION' | 'PREPAID_TERM' | 'OFFLINE_CONTRACT';

export type PublicUsagePresentationType =
  | 'FIXED_QUANTITY'
  | 'CONFIGURED_QUANTITY'
  | 'UNLIMITED'
  | 'CONTRACT_BASED';

export interface PublicPricingMetadata {
  pricing_version_id: string;
  version_code: string;
  version_name: string;
  publication_id: string;
  publication_status: 'PUBLISHED';
  published_at: string;
  effective_from: string | null;
  effective_until: string | null;
  currency_code: string;
  requested_currency: string;
  currency_fallback_applied: boolean;
  locale: string;
  requested_locale: string;
  locale_fallback_applied: boolean;
  tax_display: 'EXCLUSIVE';
  live_efme_sync_enabled: boolean;
  cache_ttl_seconds: number;
  generated_at: string;
}

export interface PublicPlanBenefit {
  benefit_code: string;
  benefit_title: string;
  benefit_description: string | null;
  benefit_category: string;
  display_order: number;
}

export interface PublicPricingPlan {
  plan_code: PublicPlanCode;
  efme_role_key: string | null;
  display_name: string;
  short_description: string;
  long_description: string | null;
  target_customer_description: string | null;
  value_proposition: string | null;
  display_badge: string | null;
  highlighted: boolean;
  display_order: number;
  validity_days: number | null;
  cta_label: string;
  cta_route: string;
  benefits: PublicPlanBenefit[];
}

export interface PublicCommercialOffer {
  offer_code: string;
  plan_code: PublicPlanCode;
  entitlement_profile: string | null;
  offer_name: string;
  billing_model: PublicBillingModel;
  billing_interval: 'NONE' | 'MONTHLY' | 'MONTH' | 'ANNUAL' | 'CUSTOM';
  term_months: number | null;
  renewal_mode: PublicRenewalMode;
  renewal_period_months: number | null;
  price_amount: number;
  original_price_amount?: number | null;
  currency_code: string;
  tax_display: 'EXCLUSIVE';
  price_unit: 'PLAN' | 'ACCOUNT' | 'SEAT' | 'NONE';
  price_reference_period: 'NONE' | 'MONTH' | 'TERM' | 'YEAR';
  discount_percentage: number;
  effective_monthly_equivalent: number | null;
  annual_reference_total: number | null;
  annual_savings: number | null;
  renewal_price_policy: string | null;
  renewal_disclosure: string;
  online_checkout_allowed: boolean;
  display_order: number;
}

export interface PublicEnterpriseIndicativeTotal {
  seats: number;
  monthly_total: number;
  annual_total: number;
  minimum_contract_total: number;
  minimum_term_months: number;
  currency_code: string;
}

export interface PublicEnterprisePricingPerSeat {
  pricing_model: 'PER_SEAT';
  commercial_model: 'OFFLINE_CONTRACT';
  indicative_pricing_available: true;
  online_checkout: false;
  indicative_price_per_seat: number;
  currency_code: string;
  tax_display: 'EXCLUSIVE';
  reference_period: 'MONTH' | 'YEAR';
  minimum_term_months: number;
  prepaid_required: boolean;
  minimum_seats: number;
  default_seats: number;
  maximum_display_seats: number | null;
  show_calculator: boolean;
  indicative_total: PublicEnterpriseIndicativeTotal;
  pricing_disclaimer: string | null;
  cta_label: string;
  cta_route: string;
}

export interface PublicEnterprisePricingContactOnly {
  pricing_model: 'CONTACT_SALES_ONLY';
  commercial_model: 'OFFLINE_CONTRACT';
  indicative_pricing_available: false;
  online_checkout: false;
  pricing_disclaimer: string | null;
  cta_label: string;
  cta_route: string;
}

export type PublicEnterprisePricing =
  | PublicEnterprisePricingPerSeat
  | PublicEnterprisePricingContactOnly;

export interface PublicEnterpriseCapability {
  capability_code: string;
  capability_name: string;
  capability_description: string;
  source_system: 'UOAMS';
  verification_status: 'VERIFIED';
  display_order: number;
}

export interface PublicFeatureItem {
  feature_id: string;
  feature_key: string;
  display_name: string;
  short_description: string | null;
  detailed_description: string | null;
  display_order: number;
  eligibility: Record<PublicPlanCode, boolean>;
}

export interface PublicFeatureCategory {
  category_code: string;
  category_name: string;
  category_description: string | null;
  display_order: number;
  features: PublicFeatureItem[];
}

export interface PublicUsageCell {
  value_numeric: number | null;
  value_text: string | null;
  is_unlimited: boolean;
  display_value: string;
  presentation_type: PublicUsagePresentationType;
}

export interface PublicUsageEntitlement {
  entitlement_id: string;
  entitlement_key: string;
  display_name: string;
  short_description: string | null;
  unit_display_label: string | null;
  period_label: string | null;
  presentation_type: PublicUsagePresentationType;
  seat_scalable: boolean;
  enterprise_scaling_note: string | null;
  display_order: number;
  values: Record<PublicPlanCode, PublicUsageCell>;
}

export interface PublicFaqItem {
  question: string;
  answer: string;
}

export interface PublicPageContentItem {
  content_key: string;
  content_type: string;
  content_title: string | null;
  content_body: unknown;
  display_location: string;
  display_order: number;
}

export interface PublicLegalDisclosures {
  tax_display: 'EXCLUSIVE';
  free_validity_days: number;
  annual_discount_notice: string | null;
  renewal_notice: string | null;
  enterprise_disclaimer: string | null;
  terms_notice: string | null;
  legal_links: {
    terms_of_service: string;
    privacy_policy: string;
    refund_policy: string;
    contact_sales: string;
  };
}

export interface PublicPricingPayload {
  metadata: PublicPricingMetadata;
  pricing_plans?: PublicPricingPlan[];
  commercial_offers?: PublicCommercialOffer[];
  enterprise_pricing?: PublicEnterprisePricing;
  enterprise_capabilities?: {
    capabilities: PublicEnterpriseCapability[];
  };
  feature_comparison?: {
    categories: PublicFeatureCategory[];
  };
  usage_comparison?: {
    entitlements: PublicUsageEntitlement[];
  };
  page_content?: {
    items: PublicPageContentItem[];
    by_key: Record<string, PublicPageContentItem>;
  };
  legal_disclosures?: PublicLegalDisclosures;
}

export type PublicPricingErrorCode =
  | 'PMS_NO_ACTIVE_PUBLICATION'
  | 'PMS_PUBLIC_DATA_INCOMPLETE'
  | 'PMS_DATA_RETRIEVAL_FAILED'
  | 'PMS_INVALID_INPUT'
  | 'PMS_NOT_CONFIGURED'
  | 'PMS_NETWORK_ERROR'
  | 'PMS_INTERNAL_ERROR';

export class PublicPricingError extends Error {
  code: PublicPricingErrorCode;
  status: number;
  contactSalesRoute: string;

  constructor(
    message: string,
    code: PublicPricingErrorCode = 'PMS_INTERNAL_ERROR',
    status = 500,
    contactSalesRoute = '/about/contact'
  ) {
    super(message);
    this.name = 'PublicPricingError';
    this.code = code;
    this.status = status;
    this.contactSalesRoute = contactSalesRoute;
  }
}

const getSupabaseEnvConfig = (): { url: string; anonKey: string } => {
  const envUrl =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
    (typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_URL : undefined) ||
    '';
  const envKey =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
    (typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_ANON_KEY : undefined) ||
    '';

  return {
    url: String(envUrl).trim().replace(/\/+$/, ''),
    anonKey: String(envKey).trim()
  };
};

export interface FetchPublicPricingOptions {
  currency?: string;
  locale?: string;
  include?: string[];
  refresh?: boolean;
  signal?: AbortSignal;
}

/**
 * Fetches active PUBLISHED pricing configuration strictly from the `get-public-pricing`
 * backend Edge Function. Never queries PMS/EFME database tables directly and never
 * supplies hardcoded commercial fallback data.
 */
export async function fetchPublicPricing(
  options: FetchPublicPricingOptions = {}
): Promise<PublicPricingPayload> {
  const { url, anonKey } = getSupabaseEnvConfig();
  if (!url || !anonKey || anonKey === 'placeholder-key') {
    throw new PublicPricingError(
      'Pricing service endpoint is not configured for this environment.',
      'PMS_NOT_CONFIGURED',
      503,
      '/about/contact'
    );
  }

  const search = new URLSearchParams();
  if (options.currency) search.set('currency', options.currency);
  if (options.locale) search.set('locale', options.locale);
  if (options.include && options.include.length > 0) {
    search.set('include', options.include.join(','));
  }
  if (options.refresh) search.set('refresh', 'true');

  const queryString = search.toString();
  const endpoint = `${url}/functions/v1/get-public-pricing${queryString ? `?${queryString}` : ''}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json'
      },
      cache: options.refresh ? 'no-store' : 'default',
      signal: options.signal
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new PublicPricingError(
      'Unable to reach the pricing service right now. Please retry or contact RevOS Sales.',
      'PMS_NETWORK_ERROR',
      0,
      '/about/contact'
    );
  }

  let body: any = null;
  try {
    body = await response.json();
  } catch {
    throw new PublicPricingError(
      'Received an unreadable response from the pricing service.',
      'PMS_INTERNAL_ERROR',
      response.status || 500,
      '/about/contact'
    );
  }

  if (!response.ok || !body?.success || !body?.data) {
    const errCode = (body?.error?.code as PublicPricingErrorCode) || 'PMS_INTERNAL_ERROR';
    const errMessage =
      body?.error?.message ||
      body?.message ||
      'Pricing information is temporarily unavailable. Please try again shortly.';
    const detailContact = Array.isArray(body?.error?.details)
      ? body.error.details.find((d: any) => typeof d?.contact_sales_route === 'string')
          ?.contact_sales_route
      : undefined;

    throw new PublicPricingError(
      errMessage,
      errCode,
      response.status || 500,
      detailContact || '/about/contact'
    );
  }

  return body.data as PublicPricingPayload;
}

const roundMoney2 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export function formatPricingMoney(
  amount: number | null | undefined,
  currencyCode = 'USD'
): string {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return '—';
  }
  const num = Number(amount);
  const hasFraction = Math.abs(num - Math.round(num)) > 0.004;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode.toUpperCase() || 'USD',
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2
    }).format(num);
  } catch {
    return `${currencyCode.toUpperCase()} ${hasFraction ? num.toFixed(2) : Math.round(num)}`;
  }
}

export function getOfferForPlanAndSelection(
  offers: PublicCommercialOffer[],
  planCode: PublicPlanCode,
  selection: PublicBillingSelection
): PublicCommercialOffer | null {
  const planOffers = offers.filter((o) => o.plan_code === planCode);
  if (planOffers.length === 0) return null;

  if (planCode === 'FREE') {
    return (
      planOffers.find((o) => o.offer_code === 'FREE_ACCESS' || o.billing_model === 'FREE') ||
      planOffers[0]
    );
  }

  if (planCode === 'ENTERPRISE') {
    return (
      planOffers.find(
        (o) => o.offer_code === 'ENTERPRISE_PER_SEAT' || o.billing_model === 'OFFLINE_CONTRACT'
      ) || planOffers[0]
    );
  }

  if (selection === 'MONTHLY') {
    return (
      planOffers.find(
        (o) =>
          (o.billing_interval === 'MONTHLY' || o.billing_interval === 'MONTH') &&
          o.billing_model === 'SUBSCRIPTION'
      ) || null
    );
  }

  if (selection === 'ANNUAL_AUTO') {
    return (
      planOffers.find(
        (o) =>
          o.billing_interval === 'ANNUAL' &&
          o.billing_model === 'PREPAID_TERM' &&
          o.renewal_mode === 'AUTO'
      ) || null
    );
  }

  return (
    planOffers.find(
      (o) =>
        o.billing_interval === 'ANNUAL' &&
        o.billing_model === 'PREPAID_TERM' &&
        o.renewal_mode === 'MANUAL'
    ) || null
  );
}

export function computeEnterpriseSeatEstimate(
  enterprise: PublicEnterprisePricingPerSeat,
  requestedSeats: number
): PublicEnterpriseIndicativeTotal {
  const minSeats = Math.max(1, Number(enterprise.minimum_seats) || 1);
  const maxSeats =
    enterprise.maximum_display_seats !== null && enterprise.maximum_display_seats !== undefined
      ? Math.max(minSeats, Number(enterprise.maximum_display_seats))
      : null;

  const clampedSeats =
    maxSeats !== null
      ? Math.min(maxSeats, Math.max(minSeats, Math.round(requestedSeats)))
      : Math.max(minSeats, Math.round(requestedSeats));

  const perSeatRate = Number(enterprise.indicative_price_per_seat) || 0;
  const termMonths = Math.max(1, Number(enterprise.minimum_term_months) || 12);

  const monthlyRatePerSeat =
    enterprise.reference_period === 'YEAR' ? perSeatRate / 12 : perSeatRate;
  const monthlyTotal = roundMoney2(monthlyRatePerSeat * clampedSeats);
  const annualTotal = roundMoney2(monthlyRatePerSeat * 12 * clampedSeats);
  const minimumContractTotal = roundMoney2(monthlyRatePerSeat * termMonths * clampedSeats);

  return {
    seats: clampedSeats,
    monthly_total: monthlyTotal,
    annual_total: annualTotal,
    minimum_contract_total: minimumContractTotal,
    minimum_term_months: termMonths,
    currency_code: enterprise.currency_code
  };
}

export function extractContentText(item: PublicPageContentItem | undefined | null): string | null {
  if (!item) return null;
  const body = item.content_body;
  if (typeof body === 'string') {
    const trimmed = body.trim();
    return trimmed || null;
  }
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const text = (body as Record<string, unknown>).text;
    if (typeof text === 'string' && text.trim()) {
      return text.trim();
    }
  }
  return null;
}

export function extractFaqItems(
  item: PublicPageContentItem | undefined | null
): PublicFaqItem[] {
  if (!item || !Array.isArray(item.content_body)) return [];
  return item.content_body
    .filter(
      (entry: any) =>
        entry &&
        typeof entry === 'object' &&
        typeof entry.question === 'string' &&
        entry.question.trim() &&
        typeof entry.answer === 'string' &&
        entry.answer.trim()
    )
    .map((entry: any) => ({
      question: entry.question.trim(),
      answer: entry.answer.trim()
    }));
}

export function sanitizeSafePublicRoute(
  rawRoute: string | null | undefined,
  fallbackRoute: string
): string {
  const trimmed = String(rawRoute ?? '').trim();
  if (!trimmed) return fallbackRoute;
  if (/^\s*(javascript|data|vbscript|file):/i.test(trimmed)) return fallbackRoute;
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? fallbackRoute : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed URLs
  }
  return fallbackRoute;
}

