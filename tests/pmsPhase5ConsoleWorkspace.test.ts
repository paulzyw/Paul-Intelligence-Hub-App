import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  PMS_BENEFIT_CATEGORIES,
  PMS_CAPABILITY_STATUSES,
  SUPPORTED_PMS_CURRENCIES,
  computeAnnualPreview,
  computeAnnualPriceFromDiscount,
  computeEnterpriseIndicativePreview,
  computeMonthlyPriceFromDiscount,
  computeMonthlyPromoDiscountPct,
  formatPmsMoney
} from '../src/apps/revos/services/pmsAdminService';
import { SUPER_ADMIN_PMS_PERMISSIONS } from '../supabase/functions/_shared/pms/types.ts';

test('Phase 5: annual pricing preview computes exact savings and effective monthly rate', () => {
  const paidPreview = computeAnnualPreview(49.99, 555);
  assert.equal(paidPreview.annualReferenceTotal, 599.88);
  assert.equal(paidPreview.annualSavings, 44.88);
  assert.equal(paidPreview.effectiveMonthly, 46.25);
  assert.ok(paidPreview.actualDiscountPct > 7.4 && paidPreview.actualDiscountPct < 7.6);

  const elitePreview = computeAnnualPreview(69.99, 777);
  assert.equal(elitePreview.annualReferenceTotal, 839.88);
  assert.equal(elitePreview.annualSavings, 62.88);
  assert.equal(elitePreview.effectiveMonthly, 64.75);
  assert.ok(elitePreview.actualDiscountPct > 7.4 && elitePreview.actualDiscountPct < 7.6);
});

test('Phase 5: enterprise indicative seat preview respects minimum prepaid term', () => {
  const monthlySeats = computeEnterpriseIndicativePreview(399, 5, 'MONTH', 24);
  assert.equal(monthlySeats.perPeriodTotal, 1995);
  assert.equal(monthlySeats.multiplier, 24);
  assert.equal(monthlySeats.minCommitmentTotal, 47880);

  const annualSeats = computeEnterpriseIndicativePreview(4500, 10, 'YEAR', 24);
  assert.equal(annualSeats.perPeriodTotal, 45000);
  assert.equal(annualSeats.multiplier, 2);
  assert.equal(annualSeats.minCommitmentTotal, 90000);
});

test('Phase 5: currency formatting handles USD, JPY, and unsupported fallbacks cleanly', () => {
  assert.equal(formatPmsMoney(49.99, 'USD'), '$49.99');
  assert.equal(formatPmsMoney(555, 'USD'), '$555.00');
  assert.equal(formatPmsMoney(7800, 'JPY'), '¥7,800');
  assert.equal(formatPmsMoney(null, 'USD'), '—');
  assert.ok(SUPPORTED_PMS_CURRENCIES.includes('USD'));
});

test('Phase 5: PricingManagementWorkspace permission checks match backend canonical PMS permission keys', () => {
  const workspaceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/pms/PricingManagementWorkspace.tsx'),
    'utf8'
  );
  const matches = [...workspaceSrc.matchAll(/hasPerm\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
  assert.ok(matches.length >= 9, 'Expected workspace permission checks');
  const backendPerms = new Set<string>(SUPER_ADMIN_PMS_PERMISSIONS);
  for (const key of matches) {
    assert.ok(backendPerms.has(key), `Workspace checked unknown PMS permission key "${key}"`);
  }
});

test('Phase 5: draft delete audit guard, PIPE-007 backfill migration, scaffold UI & primary scrollbar', () => {
  const migrationSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20270109_fix_pms_draft_delete_and_pipe007_sync.sql'),
    'utf8'
  );
  assert.ok(migrationSrc.includes('OLD.pricing_version_id IS NOT NULL'));
  assert.ok(migrationSrc.includes('NEW.pricing_version_id IS NULL'));
  assert.ok(migrationSrc.includes('NOT EXISTS'));
  assert.ok(migrationSrc.includes("TG_OP = 'UPDATE'"));
  assert.ok(migrationSrc.includes("WHERE status IN ('DRAFT', 'VALIDATED')"));
  assert.ok(migrationSrc.includes("WHERE id = 'PIPE-007'"));

  const efmePanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/pms/PmsEfmeReconciliationPreviewPanel.tsx'),
    'utf8'
  );
  assert.ok(efmePanelSrc.includes('custom-scrollbar-vertical'));
  assert.ok(efmePanelSrc.includes('custom-scrollbar-horizontal-neutral'));
  assert.ok(efmePanelSrc.includes('Sync Missing Features'));

  const offersPanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/pms/PmsOffersMonetaryPanel.tsx'),
    'utf8'
  );
  assert.ok(offersPanelSrc.includes('Initialize Default Offers'));
});

test('Phase 5: benefit categories, capability statuses match SQL CHECK constraints & Enter calculates annual price', () => {
  const schemaSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261231_pms_phase1_schema.sql'),
    'utf8'
  );

  for (const cat of PMS_BENEFIT_CATEGORIES) {
    assert.ok(
      schemaSrc.includes(`'${cat.value}'`),
      `Benefit category "${cat.value}" is not allowed by SQL CHECK constraint`
    );
  }
  assert.equal(PMS_BENEFIT_CATEGORIES.length, 7);

  for (const status of PMS_CAPABILITY_STATUSES) {
    assert.ok(
      schemaSrc.includes(`'${status}'`),
      `Capability status "${status}" is not allowed by SQL CHECK constraint`
    );
  }
  assert.equal(PMS_CAPABILITY_STATUSES.length, 5);

  // Discount % -> annual price calculation
  assert.equal(computeAnnualPriceFromDiscount(100, 10, 'USD'), 1080);
  assert.equal(computeAnnualPriceFromDiscount(49.99, 7.5, 'USD'), 554.89);
  assert.equal(computeAnnualPriceFromDiscount(5000, 15, 'JPY'), 51000);
  assert.equal(computeAnnualPriceFromDiscount(100, 120, 'USD'), 60); // clamped to max 95%
  assert.equal(computeAnnualPriceFromDiscount(100, -5, 'USD'), 1200); // clamped to min 0%
  assert.equal(computeAnnualPriceFromDiscount(0, 10, 'USD'), null);

  // Verify panel wiring
  const copyPanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/pms/PmsCopyBenefitsContentPanel.tsx'),
    'utf8'
  );
  assert.ok(copyPanelSrc.includes('PMS_BENEFIT_CATEGORIES'));
  assert.ok(!copyPanelSrc.includes('AI_USAGE'));
  assert.ok(!copyPanelSrc.includes('COMMERCIAL_TERMS'));
  assert.ok(!copyPanelSrc.includes('SECURITY_GOVERNANCE'));
  assert.ok(copyPanelSrc.includes('const faqReadOnly = !isEditable || !canManageFaqs;'));

  const uoamsPanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/pms/PmsEnterpriseUoamsPanel.tsx'),
    'utf8'
  );
  assert.ok(uoamsPanelSrc.includes('PMS_CAPABILITY_STATUSES'));
  assert.ok(!uoamsPanelSrc.includes('value="PARTIAL"'));
  assert.ok(!uoamsPanelSrc.includes('value="UNAVAILABLE"'));

  const offersPanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/pms/PmsOffersMonetaryPanel.tsx'),
    'utf8'
  );
  // Monthly promo discount % <-> price calculation
  assert.equal(computeMonthlyPriceFromDiscount(49.99, 20, 'USD'), 39.99);
  assert.equal(computeMonthlyPriceFromDiscount(5000, 15, 'JPY'), 4250);
  assert.equal(computeMonthlyPriceFromDiscount(49.99, 120, 'USD'), 2.5); // clamped to max 95%
  assert.equal(computeMonthlyPriceFromDiscount(49.99, -5, 'USD'), 49.99); // clamped to min 0%
  assert.equal(computeMonthlyPriceFromDiscount(0, 20, 'USD'), null);
  assert.equal(computeMonthlyPromoDiscountPct(49.99, 39.99), 20);
  assert.equal(computeMonthlyPromoDiscountPct(49.99, 59.99), 0);
  assert.equal(computeMonthlyPromoDiscountPct(0, 39.99), 0);

  assert.ok(offersPanelSrc.includes('computeAnnualPriceFromDiscount'));
  assert.ok(offersPanelSrc.includes('computeMonthlyPriceFromDiscount'));
  assert.ok(offersPanelSrc.includes('computeMonthlyPromoDiscountPct'));
  assert.ok(offersPanelSrc.includes('reference_monthly_price'));
  assert.ok(offersPanelSrc.includes("e.key !== 'Enter'"));
  assert.ok(offersPanelSrc.includes('List / Original'));
  assert.ok(offersPanelSrc.includes('Does not change the 12-month prepaid baseline'));

  const previewPanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/pms/PmsEfmeReconciliationPreviewPanel.tsx'),
    'utf8'
  );
  assert.ok(previewPanelSrc.includes('const monthlyBaseline ='));
  assert.ok(previewPanelSrc.includes('monthly.reference_monthly_price'));
  assert.ok(previewPanelSrc.includes('computeAnnualPreview(monthlyBaseline, Number(targetOffer.price_amount))'));
  assert.ok(previewPanelSrc.includes('hasMonthlyPromo'));
  assert.ok(previewPanelSrc.includes('line-through'));
  assert.ok(previewPanelSrc.includes('% OFF'));
  assert.ok(previewPanelSrc.includes('reference_period === \'YEAR\''));
  assert.ok(previewPanelSrc.includes('prepaid_required === false'));
  assert.ok(previewPanelSrc.includes('o.is_available !== false'));
  assert.ok(previewPanelSrc.includes('.sort((a, b) => Number(a.display_order) - Number(b.display_order))'));
});


