import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeEnterpriseSeatEstimate,
  extractContentText,
  extractFaqItems,
  formatPricingMoney,
  getOfferForPlanAndSelection,
  type PublicCommercialOffer,
  type PublicEnterprisePricingPerSeat
} from '../src/services/publicPricingService';

const SAMPLE_OFFERS: PublicCommercialOffer[] = [
  {
    offer_code: 'FREE_ACCESS',
    plan_code: 'FREE',
    entitlement_profile: 'free_user',
    offer_name: 'Free Evaluation',
    billing_model: 'FREE',
    billing_interval: 'NONE',
    term_months: null,
    renewal_mode: 'NONE',
    renewal_period_months: null,
    price_amount: 0,
    currency_code: 'USD',
    tax_display: 'EXCLUSIVE',
    price_unit: 'PLAN',
    price_reference_period: 'NONE',
    discount_percentage: 0,
    effective_monthly_equivalent: null,
    annual_reference_total: null,
    annual_savings: null,
    renewal_price_policy: 'NO_RENEWAL',
    renewal_disclosure: 'Free 7-day introductory evaluation. No payment required.',
    online_checkout_allowed: false,
    display_order: 1
  },
  {
    offer_code: 'PAID_MONTHLY',
    plan_code: 'PAID',
    entitlement_profile: 'paid_user',
    offer_name: 'Professional Monthly',
    billing_model: 'SUBSCRIPTION',
    billing_interval: 'MONTHLY',
    term_months: 1,
    renewal_mode: 'AUTO',
    renewal_period_months: 1,
    price_amount: 49.99,
    currency_code: 'USD',
    tax_display: 'EXCLUSIVE',
    price_unit: 'ACCOUNT',
    price_reference_period: 'MONTH',
    discount_percentage: 0,
    effective_monthly_equivalent: null,
    annual_reference_total: null,
    annual_savings: null,
    renewal_price_policy: 'STANDARD_RENEWAL',
    renewal_disclosure: 'Automatically renews every month until canceled.',
    online_checkout_allowed: true,
    display_order: 2
  },
  {
    offer_code: 'PAID_ANNUAL_AUTO',
    plan_code: 'PAID',
    entitlement_profile: 'paid_user',
    offer_name: 'Professional 12-Month Auto Renewal',
    billing_model: 'PREPAID_TERM',
    billing_interval: 'ANNUAL',
    term_months: 12,
    renewal_mode: 'AUTO',
    renewal_period_months: 12,
    price_amount: 555,
    currency_code: 'USD',
    tax_display: 'EXCLUSIVE',
    price_unit: 'PLAN',
    price_reference_period: 'TERM',
    discount_percentage: 7.5,
    effective_monthly_equivalent: 46.25,
    annual_reference_total: 599.88,
    annual_savings: 44.88,
    renewal_price_policy: 'STANDARD_RENEWAL',
    renewal_disclosure: '12-month prepaid term. Automatically renews.',
    online_checkout_allowed: true,
    display_order: 3
  },
  {
    offer_code: 'PAID_ANNUAL_MANUAL',
    plan_code: 'PAID',
    entitlement_profile: 'paid_user',
    offer_name: 'Professional 12-Month Manual Renewal',
    billing_model: 'PREPAID_TERM',
    billing_interval: 'ANNUAL',
    term_months: 12,
    renewal_mode: 'MANUAL',
    renewal_period_months: null,
    price_amount: 555,
    currency_code: 'USD',
    tax_display: 'EXCLUSIVE',
    price_unit: 'PLAN',
    price_reference_period: 'TERM',
    discount_percentage: 7.5,
    effective_monthly_equivalent: 46.25,
    annual_reference_total: 599.88,
    annual_savings: 44.88,
    renewal_price_policy: 'MANUAL_REPURCHASE',
    renewal_disclosure: '12-month prepaid term. Manual renewal — does not auto-renew.',
    online_checkout_allowed: true,
    display_order: 4
  }
];

test('Phase 6: getOfferForPlanAndSelection distinguishes Monthly, Annual Auto, and Annual Manual offers', () => {
  const monthly = getOfferForPlanAndSelection(SAMPLE_OFFERS, 'PAID', 'MONTHLY');
  const annualAuto = getOfferForPlanAndSelection(SAMPLE_OFFERS, 'PAID', 'ANNUAL_AUTO');
  const annualManual = getOfferForPlanAndSelection(SAMPLE_OFFERS, 'PAID', 'ANNUAL_MANUAL');
  const freeOffer = getOfferForPlanAndSelection(SAMPLE_OFFERS, 'FREE', 'ANNUAL_MANUAL');

  assert.equal(monthly?.offer_code, 'PAID_MONTHLY');
  assert.equal(annualAuto?.offer_code, 'PAID_ANNUAL_AUTO');
  assert.equal(annualAuto?.renewal_mode, 'AUTO');
  assert.equal(annualManual?.offer_code, 'PAID_ANNUAL_MANUAL');
  assert.equal(annualManual?.renewal_mode, 'MANUAL');
  assert.equal(freeOffer?.offer_code, 'FREE_ACCESS');
});

test('Phase 6: computeEnterpriseSeatEstimate clamps bounds and calculates prepaid totals accurately', () => {
  const enterpriseCfg: PublicEnterprisePricingPerSeat = {
    pricing_model: 'PER_SEAT',
    commercial_model: 'OFFLINE_CONTRACT',
    indicative_pricing_available: true,
    online_checkout: false,
    indicative_price_per_seat: 399,
    currency_code: 'USD',
    tax_display: 'EXCLUSIVE',
    reference_period: 'MONTH',
    minimum_term_months: 24,
    prepaid_required: true,
    minimum_seats: 5,
    default_seats: 10,
    maximum_display_seats: 200,
    show_calculator: true,
    indicative_total: {
      seats: 10,
      monthly_total: 3990,
      annual_total: 47880,
      minimum_contract_total: 95760,
      minimum_term_months: 24,
      currency_code: 'USD'
    },
    pricing_disclaimer: 'Indicative commercial estimate.',
    cta_label: 'Contact Sales',
    cta_route: '/about/contact'
  };

  // Below minimum seats clamps up to minimum_seats (5)
  const minEst = computeEnterpriseSeatEstimate(enterpriseCfg, 1);
  assert.equal(minEst.seats, 5);
  assert.equal(minEst.monthly_total, 1995);
  assert.equal(minEst.annual_total, 23940);
  assert.equal(minEst.minimum_contract_total, 47880);

  // Above maximum_display_seats clamps down cleanly (200)
  const maxEst = computeEnterpriseSeatEstimate(enterpriseCfg, 999);
  assert.equal(maxEst.seats, 200);
  assert.equal(maxEst.monthly_total, 79800);
});

test('Phase 6: money formatting and content extractors parse dynamic payloads safely', () => {
  assert.equal(formatPricingMoney(49.99, 'USD'), '$49.99');
  assert.equal(formatPricingMoney(555, 'USD'), '$555');
  assert.equal(formatPricingMoney(399, 'USD'), '$399');

  assert.equal(
    extractContentText({
      content_key: 'ANNUAL_DISCOUNT_EXPLANATION',
      content_type: 'DISCLOSURE',
      content_title: 'Discount',
      content_body: { text: 'Save with prepaid 12-month plans.' },
      display_location: 'SUBHEADER',
      display_order: 1
    }),
    'Save with prepaid 12-month plans.'
  );

  const faqs = extractFaqItems({
    content_key: 'PRICING_FAQ',
    content_type: 'FAQ',
    content_title: 'FAQ',
    content_body: [
      { question: 'Does Annual Manual auto-renew?', answer: 'No.' },
      { question: '   ', answer: 'Invalid empty question should be skipped' }
    ],
    display_location: 'FAQ',
    display_order: 2
  });
  assert.equal(faqs.length, 1);
  assert.equal(faqs[0].question, 'Does Annual Manual auto-renew?');
});

test('Phase 6: Pricing route, Navbar, Footer Product column, and DynamicTitle are properly wired without hardcoded commercial figures', () => {
  const root = process.cwd();
  const pricingPageSrc = fs.readFileSync(path.join(root, 'src/pages/Pricing.tsx'), 'utf8');
  const cardsGridSrc = fs.readFileSync(
    path.join(root, 'src/components/pricing/PricingPlanCardsGrid.tsx'),
    'utf8'
  );
  const navbarSrc = fs.readFileSync(path.join(root, 'src/components/Navbar.tsx'), 'utf8');
  const footerSrc = fs.readFileSync(path.join(root, 'src/components/Footer.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const titleSrc = fs.readFileSync(path.join(root, 'src/components/DynamicTitle.tsx'), 'utf8');

  // Verify zero hardcoded seed dollar values or internal admin feature IDs inside public UI files
  for (const snippet of ['49.99', '69.99', '555', '777', '399', 'PA-001', 'PA-002', 'ENT-008', 'ENT-009']) {
    assert.ok(!pricingPageSrc.includes(snippet), `Pricing.tsx should not hardcode ${snippet}`);
    assert.ok(!cardsGridSrc.includes(snippet), `PricingPlanCardsGrid.tsx should not hardcode ${snippet}`);
  }

  // Verify App.tsx, Navbar.tsx, Footer.tsx, and DynamicTitle.tsx wiring
  assert.ok(appSrc.includes('path="pricing"'), 'App.tsx must mount /pricing route');
  assert.ok(navbarSrc.includes('to="/pricing"'), 'Navbar.tsx must link Pricing to /pricing');
  assert.ok(!navbarSrc.includes('to="#"\n                onClick={(e) => e.preventDefault()}\n                className="text-sm font-medium transition-colors hover:text-accent text-text-secondary cursor-pointer"\n              >\n                Pricing'), 'Navbar desktop Pricing should no longer use to="#"');
  assert.ok(titleSrc.includes("if (path === '/pricing')"), 'DynamicTitle must handle /pricing');

  // Footer: Pricing appears inside Product column immediately after RevOS Workflow
  const workflowIdx = footerSrc.indexOf('RevOS Workflow');
  const pricingIdx = footerSrc.indexOf('to="/pricing"');
  const solutionsHeadingIdx = footerSrc.indexOf('Column 3: Solutions');
  assert.ok(workflowIdx > 0 && pricingIdx > workflowIdx && pricingIdx < solutionsHeadingIdx);

  // Public pricing service must pass both apikey and Authorization Bearer anonKey headers for Supabase Gateway compatibility
  const publicSvcSrc = fs.readFileSync(
    path.join(root, 'src/services/publicPricingService.ts'),
    'utf8'
  );
  assert.ok(
    publicSvcSrc.includes('Authorization: `Bearer ${anonKey}`'),
    'fetchPublicPricing must pass Authorization Bearer anonKey header'
  );

  // Verify section order: Usage Quotas & Entitlements -> Feature Availability Comparison -> Enterprise Seat & Term Estimator
  const matricesSrc = fs.readFileSync(
    path.join(root, 'src/components/pricing/PricingComparisonMatrices.tsx'),
    'utf8'
  );
  const usageIdx = matricesSrc.indexOf('Usage Quotas &amp; Entitlements');
  const featureIdx = matricesSrc.indexOf('Feature Availability Comparison');
  assert.ok(
    usageIdx > 0 && featureIdx > usageIdx,
    'Usage Quotas & Entitlements must appear before Feature Availability Comparison'
  );

  const compRenderIdx = pricingPageSrc.indexOf('<PricingComparisonMatrices');
  const entRenderIdx = pricingPageSrc.indexOf('<PricingEnterpriseShowcase');
  assert.ok(
    compRenderIdx > 0 && entRenderIdx > compRenderIdx,
    'PricingEnterpriseShowcase must appear after PricingComparisonMatrices'
  );

  // Verify Monthly promotional discount rendering (strikethrough original price + % OFF badge)
  assert.ok(
    cardsGridSrc.includes('activeOffer.original_price_amount') &&
      cardsGridSrc.includes('line-through') &&
      cardsGridSrc.includes('% OFF'),
    'PricingPlanCardsGrid must render strikethrough original_price_amount and % OFF badge for monthly promos'
  );
});

