import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PHASE1_SQL_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20270101_efme_monitoring_foundation.sql'
);

test('EFME Monitoring Phase 1 enforces zero double-recording and extends gemini_usage_logs cleanly', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  // Extends existing gemini_usage_logs rather than creating duplicate log table
  assert.match(sql, /ALTER TABLE public\.gemini_usage_logs/);
  for (const col of [
    'pricing_definition_id',
    'pricing_model_matched',
    'input_price_per_million_snapshot',
    'output_price_per_million_snapshot',
    'unit_credit_equivalent_snapshot',
    'input_cost_usd',
    'output_cost_usd',
    'total_cost_usd',
    'credits_consumed',
    'reservation_status'
  ]) {
    assert.match(sql, new RegExp(`ADD COLUMN IF NOT EXISTS ${col}\\b`), `Expected column ${col} on gemini_usage_logs`);
  }

  // Ensures no duplicate allowance/usage tables or duplicated live counter tables are created
  assert.doesNotMatch(sql, /CREATE TABLE IF NOT EXISTS public\.ai_credit_ledger\b/);
  assert.doesNotMatch(sql, /CREATE TABLE IF NOT EXISTS public\.ai_credit_balances\b/);
  assert.doesNotMatch(sql, /CREATE TABLE IF NOT EXISTS public\.ai_credit_reservations\b/);

  // Ensures check_gemini_quota_access and check_revos_quantity_quota are NOT altered/broken
  assert.doesNotMatch(sql, /CREATE OR REPLACE FUNCTION public\.check_gemini_quota_access\(/);
  assert.doesNotMatch(sql, /CREATE OR REPLACE FUNCTION public\.check_revos_quantity_quota\(/);
  assert.doesNotMatch(sql, /CREATE OR REPLACE FUNCTION public\.refresh_revos_engine_quantities_used\(/);
});

test('EFME Monitoring Phase 1 preserves exact 18-parameter record_gemini_usage() contract for AI Edge Functions', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  assert.match(
    sql,
    /DROP FUNCTION IF EXISTS public\.record_gemini_usage\(\s*UUID,\s*TEXT,\s*TEXT,\s*TEXT,\s*TEXT,\s*TEXT,\s*BOOLEAN,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*BOOLEAN,\s*INTEGER,\s*UUID,\s*UUID\s*\)/
  );
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.record_gemini_usage\(/);
  assert.match(sql, /PERFORM public\.archive_ai_credit_period_summary\(/);
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.record_gemini_usage\(\s*UUID,\s*TEXT,\s*TEXT,\s*TEXT,\s*TEXT,\s*TEXT,\s*BOOLEAN,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*BOOLEAN,\s*INTEGER,\s*UUID,\s*UUID\s*\) FROM PUBLIC, anon, authenticated;/
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.record_gemini_usage\(\s*UUID,\s*TEXT,\s*TEXT,\s*TEXT,\s*TEXT,\s*TEXT,\s*BOOLEAN,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*INTEGER,\s*BOOLEAN,\s*INTEGER,\s*UUID,\s*UUID\s*\) TO service_role;/
  );
});

test('EFME Monitoring Phase 1 creates required tables with strict Post-May 2026 grants and zero anon access', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  const tables = [
    'ai_credit_period_summaries',
    'resource_consumption_events',
    'storage_usage_snapshots',
    'org_storage_snapshots',
    'entitlement_reconciliation_logs'
  ];

  for (const tbl of tables) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`));
    assert.match(sql, new RegExp(`REVOKE ALL ON TABLE public\\.${tbl} FROM anon`));
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`));
    assert.match(sql, new RegExp(`TO service_role`));
  }

  // Ensure service-only internal tables also revoke authenticated direct access
  assert.match(sql, /REVOKE ALL ON TABLE public\.storage_usage_snapshots FROM anon, authenticated;/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.entitlement_reconciliation_logs FROM anon, authenticated;/);
});

test('EFME Monitoring Phase 1 defines service_role-only SECURITY DEFINER RPCs, non-blocking triggers, and super_admin permissions', () => {
  const sql = fs.readFileSync(PHASE1_SQL_PATH, 'utf8');

  const serviceRpcs = [
    'resolve_gemini_call_pricing_snapshot\\(TEXT, BIGINT, BIGINT\\)',
    'archive_ai_credit_period_summary\\(UUID, TEXT, TEXT\\)',
    'backfill_gemini_usage_snapshots\\(INTEGER\\)',
    'collect_revos_storage_snapshot\\(TEXT, BIGINT, BIGINT\\)',
    'run_efme_reconciliation_audit\\(BOOLEAN, UUID\\)',
    'reset_monthly_org_ai_credits\\(\\)'
  ];

  for (const sig of serviceRpcs) {
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${sig} FROM PUBLIC, anon, authenticated;`));
    assert.match(sql, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${sig} TO service_role;`));
  }

  // Resource event timeline triggers on all 4 engines + backfill
  for (const trg of [
    'trg_z_log_gtmos_resource_event',
    'trg_z_log_leads_resource_event',
    'trg_z_log_pipeline_resource_event',
    'trg_z_log_ve_bc_resource_event'
  ]) {
    assert.match(sql, new RegExp(`CREATE TRIGGER ${trg}\\b`));
  }

  // Granular permissions strictly seeded for super_admin
  for (const perm of ['monitoring.view', 'monitoring.export', 'monitoring.reconcile', 'monitoring.capture_storage']) {
    assert.match(sql, new RegExp(`\\('super_admin', '${perm}'`));
  }
});
