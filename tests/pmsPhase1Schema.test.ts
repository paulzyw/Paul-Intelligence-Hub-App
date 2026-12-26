import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PHASE1_SQL_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261231_pms_phase1_schema.sql'
);

test('PMS Phase 1 migration creates all required pms_* tables with Post-May 2026 grants and zero anon access', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  const requiredTables = [
    'pms_governance_settings',
    'pms_account_plans',
    'pms_pricing_versions',
    'pms_plan_version_configs',
    'pms_pricing_offers',
    'pms_enterprise_pricing_configs',
    'pms_plan_benefit_profiles',
    'pms_feature_categories',
    'pms_plan_feature_presentations',
    'pms_plan_entitlement_presentations',
    'pms_enterprise_capability_presentations',
    'pms_pricing_page_contents',
    'pms_pricing_publications',
    'pms_pricing_reconciliation_logs',
    'pms_audit_events'
  ];

  for (const tbl of requiredTables) {
    assert.match(
      sql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`),
      `Expected table public.${tbl} to be defined`
    );
    assert.ok(
      sql.includes(`'${tbl}'`),
      `Expected table ${tbl} to be included in grant/RLS enforcement loop`
    );
  }

  assert.match(sql, /REVOKE ALL ON TABLE public\.%I FROM anon, authenticated/);
  assert.match(sql, /GRANT SELECT ON TABLE public\.%I TO authenticated/);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.%I TO service_role/);
  assert.match(sql, /ALTER TABLE public\.%I ENABLE ROW LEVEL SECURITY/);
});

test('PMS Phase 1 enforces commercial invariants, lifecycle state transitions, and published immutability triggers', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  // Commercial offer invariants
  assert.match(sql, /chk_pms_offer_free_invariant/);
  assert.match(sql, /chk_pms_offer_subscription_invariant/);
  assert.match(sql, /chk_pms_offer_prepaid_invariant/);
  assert.match(sql, /chk_pms_offer_enterprise_invariant/);

  // Single published version & single active publication guards
  assert.match(sql, /uq_pms_single_published_version/);
  assert.match(sql, /uq_pms_single_active_publication/);

  // Internal feature & rate-limit visibility exclusions
  assert.match(sql, /chk_pms_exclude_internal_admin_features/);
  assert.match(sql, /feature_id NOT IN \('PA-001', 'PA-002'\)/);
  assert.match(sql, /chk_pms_entitlement_internal_only_hidden/);
  assert.match(sql, /chk_pms_verified_uoams_before_visible/);

  // Lifecycle & immutability triggers
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.pms_enforce_version_lifecycle_transition\(\)/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.pms_prevent_non_draft_version_delete\(\)/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.pms_enforce_immutable_version_children\(\)/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.pms_enforce_append_only_audit\(\)/);
  assert.match(sql, /trg_pms_version_lifecycle/);
  assert.match(sql, /trg_pms_prevent_non_draft_delete/);
  assert.match(sql, /trg_pms_immutable_children/);
  assert.match(sql, /trg_pms_audit_append_only/);
});

test('PMS Phase 1 integrates granular RBAC permissions, single super_admin policy, and confirmed USD seed configuration', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  const pmsPerms = [
    'pms.view',
    'pms.create_version',
    'pms.edit_draft',
    'pms.validate',
    'pms.approve',
    'pms.publish',
    'pms.withdraw',
    'pms.view_history',
    'pms.view_audit',
    'pms.manage_content',
    'pms.reconcile',
    'pms.manage_settings'
  ];

  for (const perm of pmsPerms) {
    assert.match(sql, new RegExp(`'${perm}'`), `Expected permission ${perm} seeded for super_admin`);
  }

  // Hybrid real-time EFME sync + single super_admin maker-checker policy enabled in governance settings
  assert.match(sql, /require_maker_checker BOOLEAN NOT NULL DEFAULT false/);
  assert.match(sql, /allow_live_efme_matrix_sync BOOLEAN NOT NULL DEFAULT true/);

  // Confirmed plan public names, CTAs & seed prices
  assert.match(sql, /'Professional'/);
  assert.match(sql, /'Elite'/);
  assert.match(sql, /'\/auth\?mode=signup'/);
  assert.match(sql, /'\/about\/contact'/);
  assert.match(sql, /'PAID_MONTHLY'[\s\S]*?49\.99/);
  assert.match(sql, /'PAID_ANNUAL_AUTO'[\s\S]*?555\.00[\s\S]*?7\.50/);
  assert.match(sql, /'PAID_ANNUAL_MANUAL'[\s\S]*?555\.00[\s\S]*?7\.50/);
  assert.match(sql, /'SUPER_PAID_MONTHLY'[\s\S]*?69\.99/);
  assert.match(sql, /'SUPER_PAID_ANNUAL_AUTO'[\s\S]*?777\.00[\s\S]*?7\.50/);
  assert.match(sql, /'SUPER_PAID_ANNUAL_MANUAL'[\s\S]*?777\.00[\s\S]*?7\.50/);
  assert.match(sql, /399\.00,\s*'USD',\s*'MONTH',\s*24,\s*true/);

  // Initial draft seed RPC & DB validation helper locked down to service_role
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.seed_pms_initial_draft\(/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.seed_pms_initial_draft\(UUID, TEXT\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.seed_pms_initial_draft\(UUID, TEXT\) TO service_role/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.pms_validate_pricing_version_db\(UUID\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.pms_validate_pricing_version_db\(UUID\) TO service_role/);
});
