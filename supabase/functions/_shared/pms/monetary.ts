import type {
  PmsBillingInterval,
  PmsBillingModel,
  PmsOfferCode,
  PmsPriceReferencePeriod,
  PmsPriceUnit,
  PmsRenewalMode,
  PmsRenewalPricePolicy
} from "./types.ts";

export const SUPPORTED_CURRENCIES = new Set([
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "SGD",
  "JPY",
  "CNY"
]);

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY"]);

export const getCurrencyExponent = (currencyCode: string): number => {
  const norm = String(currencyCode || "USD").trim().toUpperCase();
  return ZERO_DECIMAL_CURRENCIES.has(norm) ? 0 : 2;
};

export const normalizeCurrencyCode = (raw: unknown, fallback = "USD"): string | null => {
  const code = String(raw ?? fallback).trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || !SUPPORTED_CURRENCIES.has(code)) {
    return null;
  }
  return code;
};

/**
 * Converts a finite decimal monetary value into integer minor units (cents for USD/EUR)
 * to eliminate IEEE-754 floating-point drift during pricing arithmetic.
 */
export const toMinorUnits = (amount: unknown, currencyCode = "USD"): number | null => {
  if (amount === null || amount === undefined || amount === "") return null;
  const parsed = typeof amount === "number" ? amount : Number(String(amount).trim());
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const factor = Math.pow(10, getCurrencyExponent(currencyCode));
  return Math.round((parsed + Number.EPSILON) * factor);
};

export const fromMinorUnits = (minorUnits: number, currencyCode = "USD"): number => {
  const exp = getCurrencyExponent(currencyCode);
  const factor = Math.pow(10, exp);
  return Number((minorUnits / factor).toFixed(exp));
};

export interface AnnualPricingBreakdown {
  currency_code: string;
  monthly_reference_price: number;
  annual_reference_total: number;
  annual_prepaid_price: number;
  annual_savings: number;
  effective_monthly_equivalent: number;
  actual_discount_percentage: number;
  configured_discount_percentage: number;
  expected_discounted_price: number;
  rounding_delta: number;
}

/**
 * Authoritative backend annual prepaid calculation engine:
 *   Annual Reference Total = Monthly Reference Price * 12
 *   Annual Savings = Annual Reference Total - Annual Prepaid Price
 *   Effective Monthly Equivalent = Annual Prepaid Price / 12
 *   Actual Discount % = (1 - Annual Prepaid Price / Annual Reference Total) * 100
 */
export const calculateAnnualPricingBreakdown = (params: {
  monthlyPrice: number;
  annualPrice: number;
  configuredDiscountPercentage?: number | null;
  currencyCode?: string;
}): AnnualPricingBreakdown => {
  const currency = normalizeCurrencyCode(params.currencyCode || "USD") || "USD";
  const exp = getCurrencyExponent(currency);
  const factor = Math.pow(10, exp);

  const monthlyMinor = toMinorUnits(params.monthlyPrice, currency) ?? 0;
  const annualMinor = toMinorUnits(params.annualPrice, currency) ?? 0;
  const annualRefMinor = monthlyMinor * 12;
  const savingsMinor = Math.max(0, annualRefMinor - annualMinor);
  const monthlyEqMinor = Math.round(annualMinor / 12);

  const actualDiscountPct =
    annualRefMinor > 0 ? Number((((annualRefMinor - annualMinor) / annualRefMinor) * 100).toFixed(2)) : 0;

  const targetDiscountPct =
    params.configuredDiscountPercentage !== undefined && params.configuredDiscountPercentage !== null
      ? Number(Number(params.configuredDiscountPercentage).toFixed(2))
      : actualDiscountPct;

  const expectedDiscountedMinor =
    annualRefMinor > 0 ? Math.round(annualRefMinor * (1 - targetDiscountPct / 100)) : 0;

  const roundingDeltaMinor = Math.abs(annualMinor - expectedDiscountedMinor);

  return {
    currency_code: currency,
    monthly_reference_price: Number((monthlyMinor / factor).toFixed(exp)),
    annual_reference_total: Number((annualRefMinor / factor).toFixed(exp)),
    annual_prepaid_price: Number((annualMinor / factor).toFixed(exp)),
    annual_savings: Number((savingsMinor / factor).toFixed(exp)),
    effective_monthly_equivalent: Number((monthlyEqMinor / factor).toFixed(exp)),
    actual_discount_percentage: actualDiscountPct,
    configured_discount_percentage: targetDiscountPct,
    expected_discounted_price: Number((expectedDiscountedMinor / factor).toFixed(exp)),
    rounding_delta: Number((roundingDeltaMinor / factor).toFixed(exp))
  };
};

/**
 * Validates that an annual prepaid price agrees with its monthly reference price
 * and discount percentage within reasonable whole-dollar strategic rounding tolerance ($1.50)
 * while strictly blocking negative prices, discounts outside [0, 100], or annual prices
 * exceeding 12 * monthly reference price when a discount is claimed.
 */
export const validateAnnualOfferConsistency = (params: {
  monthlyPrice: number | null;
  annualPrice: number;
  discountPercentage: number;
  currencyCode?: string;
}): { valid: boolean; error?: string; breakdown?: AnnualPricingBreakdown } => {
  if (!Number.isFinite(params.annualPrice) || params.annualPrice <= 0) {
    return { valid: false, error: "Annual prepaid price must be greater than zero." };
  }
  if (!Number.isFinite(params.discountPercentage) || params.discountPercentage < 0 || params.discountPercentage > 100) {
    return { valid: false, error: "Discount percentage must be between 0 and 100." };
  }
  if (params.monthlyPrice === null || params.monthlyPrice === undefined) {
    if (params.discountPercentage > 0) {
      return { valid: false, error: "Monthly reference price is required when displaying an annual discount." };
    }
    return { valid: true };
  }
  if (!Number.isFinite(params.monthlyPrice) || params.monthlyPrice <= 0) {
    return { valid: false, error: "Monthly reference price must be positive." };
  }

  const breakdown = calculateAnnualPricingBreakdown({
    monthlyPrice: params.monthlyPrice,
    annualPrice: params.annualPrice,
    configuredDiscountPercentage: params.discountPercentage,
    currencyCode: params.currencyCode
  });

  if (breakdown.annual_prepaid_price > breakdown.annual_reference_total) {
    return {
      valid: false,
      error: `Annual prepaid price (${breakdown.annual_prepaid_price}) cannot exceed 12x monthly reference (${breakdown.annual_reference_total}).`
    };
  }

  // Allow up to $1.50 strategic rounding variance (e.g. $554.89 -> $555.00, $776.89 -> $777.00)
  if (breakdown.rounding_delta > 1.5 && params.discountPercentage > 0) {
    return {
      valid: false,
      error: `Annual price (${breakdown.annual_prepaid_price}) differs materially from monthly (${breakdown.monthly_reference_price}) x 12 with ${params.discountPercentage}% discount (expected ~${breakdown.expected_discounted_price}).`,
      breakdown
    };
  }

  return { valid: true, breakdown };
};

/**
 * Validates a monthly promotional discount against its separate list/original monthly price
 * (`reference_monthly_price`). Ensures the discounted monthly price is strictly below the
 * list price and matches the configured discount percentage within minor strategic rounding.
 */
export const validateMonthlyPromoConsistency = (params: {
  listMonthlyPrice: number | null;
  promoMonthlyPrice: number;
  discountPercentage: number;
  currencyCode?: string;
}): { valid: boolean; error?: string; actualDiscountPercentage?: number } => {
  const currency = normalizeCurrencyCode(params.currencyCode || "USD") || "USD";
  if (!Number.isFinite(params.promoMonthlyPrice) || params.promoMonthlyPrice <= 0) {
    return { valid: false, error: "Monthly price must be greater than zero." };
  }
  if (!Number.isFinite(params.discountPercentage) || params.discountPercentage < 0 || params.discountPercentage > 95) {
    return { valid: false, error: "Monthly discount percentage must be between 0 and 95." };
  }
  if (params.discountPercentage === 0) {
    return { valid: true, actualDiscountPercentage: 0 };
  }
  if (params.listMonthlyPrice === null || params.listMonthlyPrice === undefined || !Number.isFinite(params.listMonthlyPrice) || params.listMonthlyPrice <= 0) {
    return {
      valid: false,
      error: "List / Original Monthly Price is required when a monthly discount percentage is set."
    };
  }
  const exp = getCurrencyExponent(currency);
  const factor = Math.pow(10, exp);
  const listMinor = toMinorUnits(params.listMonthlyPrice, currency) ?? 0;
  const promoMinor = toMinorUnits(params.promoMonthlyPrice, currency) ?? 0;

  if (promoMinor >= listMinor) {
    return {
      valid: false,
      error: `Discounted monthly price (${params.promoMonthlyPrice}) must be less than the List / Original Monthly Price (${params.listMonthlyPrice}).`
    };
  }

  const expectedMinor = Math.round(listMinor * (1 - params.discountPercentage / 100));
  const delta = Math.abs(promoMinor - expectedMinor) / factor;
  const maxDelta = currency === "JPY" ? 50 : 0.5;
  if (delta > maxDelta) {
    const expectedPrice = Number((expectedMinor / factor).toFixed(exp));
    return {
      valid: false,
      error: `Monthly price (${params.promoMonthlyPrice}) differs from List Price (${params.listMonthlyPrice}) with ${params.discountPercentage}% discount (expected ~${expectedPrice}).`
    };
  }

  const actualPct = Number((((listMinor - promoMinor) / listMinor) * 100).toFixed(2));
  return { valid: true, actualDiscountPercentage: actualPct };
};

export interface EnterpriseIndicativeTotal {
  currency_code: string;
  indicative_price_per_seat: number;
  seats: number;
  reference_period: "MONTH" | "YEAR";
  minimum_term_months: number;
  per_period_total: number;
  minimum_commitment_total: number;
}

export const calculateEnterpriseIndicativeTotal = (params: {
  pricePerSeat: number;
  seats: number;
  referencePeriod: "MONTH" | "YEAR";
  minimumTermMonths?: number;
  currencyCode?: string;
}): EnterpriseIndicativeTotal => {
  const currency = normalizeCurrencyCode(params.currencyCode || "USD") || "USD";
  const exp = getCurrencyExponent(currency);
  const factor = Math.pow(10, exp);

  const seatPriceMinor = toMinorUnits(params.pricePerSeat, currency) ?? 0;
  const seats = Math.max(1, Math.round(params.seats));
  const minMonths = Math.max(1, Math.round(params.minimumTermMonths ?? 24));

  const perPeriodMinor = seatPriceMinor * seats;
  const termMultiplier =
    params.referencePeriod === "YEAR" ? Math.max(1, Math.ceil(minMonths / 12)) : minMonths;
  const minCommitmentMinor = perPeriodMinor * termMultiplier;

  return {
    currency_code: currency,
    indicative_price_per_seat: Number((seatPriceMinor / factor).toFixed(exp)),
    seats,
    reference_period: params.referencePeriod,
    minimum_term_months: minMonths,
    per_period_total: Number((perPeriodMinor / factor).toFixed(exp)),
    minimum_commitment_total: Number((minCommitmentMinor / factor).toFixed(exp))
  };
};

export interface OfferRuleValidationResult {
  valid: boolean;
  error?: string;
  normalizedPrice?: number;
  normalizedDiscount?: number;
  normalizedRenewalPrice?: number | null;
}

export const validateOfferCommercialRules = (offer: {
  offer_code: PmsOfferCode | string;
  billing_model: PmsBillingModel | string;
  billing_interval: PmsBillingInterval | string;
  term_months: number | null;
  renewal_mode: PmsRenewalMode | string;
  price_amount: number;
  currency_code: string;
  price_unit: PmsPriceUnit | string;
  price_reference_period: PmsPriceReferencePeriod | string;
  reference_monthly_price?: number | null;
  discount_percentage?: number | null;
  renewal_price_amount?: number | null;
  renewal_price_policy?: PmsRenewalPricePolicy | string | null;
  is_online_checkout_allowed?: boolean;
}): OfferRuleValidationResult => {
  const currency = normalizeCurrencyCode(offer.currency_code);
  if (!currency) {
    return { valid: false, error: `Unsupported or invalid currency code "${offer.currency_code}".` };
  }

  const priceMinor = toMinorUnits(offer.price_amount, currency);
  if (priceMinor === null || priceMinor < 0) {
    return { valid: false, error: "Price amount must be a valid non-negative number." };
  }
  const normalizedPrice = fromMinorUnits(priceMinor, currency);

  const discount = Number(offer.discount_percentage ?? 0);
  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    return { valid: false, error: "Discount percentage must be between 0 and 100." };
  }

  let normalizedRenewalPrice: number | null = null;
  if (offer.renewal_price_amount !== undefined && offer.renewal_price_amount !== null) {
    const renewMinor = toMinorUnits(offer.renewal_price_amount, currency);
    if (renewMinor === null || renewMinor < 0) {
      return { valid: false, error: "Renewal price amount must be non-negative." };
    }
    normalizedRenewalPrice = fromMinorUnits(renewMinor, currency);
  }

  if (offer.offer_code === "FREE_ACCESS" || offer.billing_model === "FREE") {
    if (
      normalizedPrice !== 0 ||
      offer.billing_model !== "FREE" ||
      offer.billing_interval !== "NONE" ||
      offer.renewal_mode !== "NOT_APPLICABLE" ||
      offer.price_unit !== "NONE" ||
      offer.is_online_checkout_allowed === true
    ) {
      return {
        valid: false,
        error: "FREE_ACCESS offer must be zero-price with billing_model=FREE, renewal=NOT_APPLICABLE, and no online checkout."
      };
    }
    return { valid: true, normalizedPrice: 0, normalizedDiscount: 0, normalizedRenewalPrice: null };
  }

  if (offer.offer_code === "ENTERPRISE_PER_SEAT" || offer.billing_model === "OFFLINE_CONTRACT") {
    if (
      offer.billing_model !== "OFFLINE_CONTRACT" ||
      offer.price_unit !== "SEAT" ||
      offer.renewal_mode !== "NOT_APPLICABLE" ||
      offer.is_online_checkout_allowed === true
    ) {
      return {
        valid: false,
        error: "ENTERPRISE_PER_SEAT offer must use billing_model=OFFLINE_CONTRACT, price_unit=SEAT, renewal_mode=NOT_APPLICABLE, and no online checkout."
      };
    }
    return { valid: true, normalizedPrice, normalizedDiscount: 0, normalizedRenewalPrice: null };
  }

  if (offer.billing_model === "SUBSCRIPTION") {
    if (
      offer.billing_interval !== "MONTHLY" ||
      offer.renewal_mode !== "AUTO" ||
      offer.price_unit !== "ACCOUNT" ||
      normalizedPrice <= 0
    ) {
      return {
        valid: false,
        error: "Monthly subscription offers require billing_interval=MONTHLY, renewal_mode=AUTO, price_unit=ACCOUNT, and positive price."
      };
    }
    const refListMonthly =
      offer.reference_monthly_price !== undefined && offer.reference_monthly_price !== null
        ? Number(offer.reference_monthly_price)
        : null;
    const monthlyCheck = validateMonthlyPromoConsistency({
      listMonthlyPrice: refListMonthly,
      promoMonthlyPrice: normalizedPrice,
      discountPercentage: Number(discount.toFixed(2)),
      currencyCode: currency
    });
    if (!monthlyCheck.valid) {
      return { valid: false, error: monthlyCheck.error };
    }
    if (normalizedRenewalPrice === null && offer.renewal_price_policy === "SAME_AS_INITIAL") {
      normalizedRenewalPrice = normalizedPrice;
    }
    return {
      valid: true,
      normalizedPrice,
      normalizedDiscount: Number(discount.toFixed(2)),
      normalizedRenewalPrice
    };
  }

  if (offer.billing_model === "PREPAID_TERM") {
    if (
      offer.billing_interval !== "ANNUAL" ||
      offer.term_months !== 12 ||
      (offer.renewal_mode !== "AUTO" && offer.renewal_mode !== "MANUAL") ||
      offer.price_unit !== "ACCOUNT"
    ) {
      return {
        valid: false,
        error: "Prepaid annual offers require billing_interval=ANNUAL, term_months=12, renewal_mode=AUTO|MANUAL, and price_unit=ACCOUNT."
      };
    }

    const refMonthly =
      offer.reference_monthly_price !== undefined && offer.reference_monthly_price !== null
        ? Number(offer.reference_monthly_price)
        : null;
    const annualCheck = validateAnnualOfferConsistency({
      monthlyPrice: refMonthly,
      annualPrice: normalizedPrice,
      discountPercentage: Number(discount.toFixed(2)),
      currencyCode: currency
    });
    if (!annualCheck.valid) {
      return { valid: false, error: annualCheck.error };
    }

    if (
      offer.renewal_mode === "AUTO" &&
      normalizedRenewalPrice === null &&
      offer.renewal_price_policy === "SAME_AS_INITIAL"
    ) {
      normalizedRenewalPrice = normalizedPrice;
    }
    return {
      valid: true,
      normalizedPrice,
      normalizedDiscount: Number(discount.toFixed(2)),
      normalizedRenewalPrice
    };
  }

  return { valid: false, error: `Unsupported billing_model "${offer.billing_model}".` };
};
