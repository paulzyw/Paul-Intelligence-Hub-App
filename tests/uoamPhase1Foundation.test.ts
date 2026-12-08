import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PHASE1_SQL_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261210_uoam_phase1_foundation.sql'
);

test('Phase 1 migration establishes all required UOAMS tables, hierarchy closures, and non-recursive RLS with zero anon access', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  const requiredTables = [
    'platform_entitlement_settings',
    'organization_units',
    'organization_unit_closure',
    'membership_reporting_relationships',
    'membership_reporting_closure',
    'organization_subscriptions',
    'organization_engine_entitlements',
    'membership_license_allocations',
    'organization_roles',
    'permissions',
    'organization_role_permissions',
    'membership_role_assignments',
    'record_access_shares',
    'organization_audit_events'
  ];

  for (const tbl of requiredTables) {
    assert.match(
      sql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`),
      `Expected table public.${tbl} to be created`
    );
    assert.match(
      sql,
      new RegExp(`REVOKE ALL ON TABLE public\\.${tbl} FROM anon`),
      `Expected anon access revoked on public.${tbl}`
    );
    assert.match(
      sql,
      new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`),
      `Expected RLS enabled on public.${tbl}`
    );
  }
});

test('Phase 1 migration enforces 7-day configurable retention, V1 Manager read-only descendant permissions, and explicit project/opp shares', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  // 7-day configurable retention default
  assert.match(sql, /default_expiration_retention_days INTEGER NOT NULL DEFAULT 7/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS retention_days INTEGER NOT NULL DEFAULT 7/);
  assert.match(sql, /VALUES \('global_defaults', 7, true\)/);

  // 5 V1 organization role templates
  for (const roleKey of ['org_owner', 'org_admin', 'dept_admin', 'manager', 'member']) {
    assert.match(sql, new RegExp(`'${roleKey}'`), `Expected V1 role ${roleKey}`);
  }

  // Manager gets descendant view + reassign + explicit edit share support, NOT automatic update_all / delete_all
  const managerGrantBlock = sql.match(/-- 3\) manager:[\s\S]*?WHERE r\.organization_id IS NULL AND r\.role_key = 'manager'/);
  assert.ok(managerGrantBlock, 'Expected manager role permission seed block');
  assert.match(managerGrantBlock[0], /'revenue_record\.view'/);
  assert.match(managerGrantBlock[0], /'revenue_record\.reassign'/);
  assert.match(managerGrantBlock[0], /'revenue_record\.share'/);
  assert.doesNotMatch(managerGrantBlock[0], /'revenue_record\.update_all'/);
  assert.doesNotMatch(managerGrantBlock[0], /'revenue_record\.delete_all'/);

  // Explicit sharing table supports view and edit levels
  assert.match(sql, /access_level TEXT NOT NULL DEFAULT 'view' CHECK \(access_level IN \('view', 'edit'\)\)/);
});

test('Phase 1 migration backfills org_id & owner_membership_id on root business tables without weakening existing per-user RLS', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  const rootTables = [
    'revos_gtmos_strategies',
    'mql_campaigns',
    'mql_leads',
    'opportunities',
    'pipeline_opportunities',
    'pipeline_form_records',
    'pipeline_opportunity_handover_details',
    'ri_analysis_runs'
  ];

  for (const tbl of rootTables) {
    assert.match(sql, new RegExp(`'${tbl}'`), `Expected ${tbl} in Phase 1 ownership extension & trigger wiring`);
  }

  // Must NOT drop or alter existing Strict owner access policies in Phase 1
  assert.doesNotMatch(sql, /DROP POLICY IF EXISTS "Strict owner access/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.sync_revos_record_org_defaults\(\)/);

  // Must replace any legacy revos_orgs foreign keys on business/usage tables with public.organizations(id)
  assert.match(sql, /pg_get_constraintdef\(c\.oid\) ILIKE '%revos_orgs%'/);
  assert.match(sql, /DROP CONSTRAINT IF EXISTS %I/);
  assert.match(sql, /ADD CONSTRAINT %I FOREIGN KEY \(org_id\) REFERENCES public\.organizations\(id\) ON DELETE SET NULL/);
});
