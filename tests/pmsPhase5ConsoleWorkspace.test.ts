import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  SUPPORTED_PMS_CURRENCIES,
  computeAnnualPreview,
  computeEnterpriseIndicativePreview,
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

