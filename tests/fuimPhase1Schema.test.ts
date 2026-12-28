import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const FOUNDATION_SQL_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20270104_fuim_foundation.sql'
);

const BACKFILL_SQL_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20270105_fuim_historical_backfill.sql'
);

test('FUIM Phase 1 Foundation creates all 4 schema tables with Post-May 2026 explicit GRANTs, zero anon access, and strict RLS', () => {
  const sql = fs.readFileSync(FOUNDATION_SQL_PATH, 'utf8');

  const tables = [
    'feature_usage_events',
    'fuim_daily_feature_rollups',
    'fuim_entitlement_daily_snapshots',
    'fuim_entitlement_change_history'
  ];

  for (const tbl of tables) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`));
    assert.match(sql, new RegExp(`REVOKE ALL ON TABLE public\\.${tbl} FROM anon`));
    assert.match(sql, new RegExp(`GRANT .* TO service_role;`));
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY;`));
  }

  // feature_usage_events allows authenticated users to SELECT only their own rows (strict user isolation)
  assert.match(sql, /GRANT SELECT ON TABLE public\.feature_usage_events TO authenticated;/);
  assert.match(sql, /USING \(user_id = auth\.uid\(\)\)/);

  // Analytics rollups, snapshots, and change history lock out anon & authenticated direct access
  for (const restrictedTbl of [
    'fuim_daily_feature_rollups',
    'fuim_entitlement_daily_snapshots',
    'fuim_entitlement_change_history'
  ]) {
    assert.match(sql, new RegExp(`REVOKE ALL ON TABLE public\\.${restrictedTbl} FROM anon, authenticated;`));
  }
});

test('FUIM Phase 1 Foundation supports Hybrid Server-Verified telemetry, all 31 dynamic features, PT timezone, and internal-scope isolation', () => {
  const sql = fs.readFileSync(FOUNDATION_SQL_PATH, 'utf8');

  // Dynamic FK against public.feature_catalog(id) rather than hardcoded 30-item enum
  assert.match(sql, /feature_id TEXT NOT NULL REFERENCES public\.feature_catalog\(id\) ON DELETE RESTRICT/);

  // 5 event verbs & 3 hybrid capture surfaces
  assert.match(sql, /CHECK \(event_type IN \('ACCESS', 'VIEW', 'EXECUTE', 'EXPORT', 'DENIED'\)\)/);
  assert.match(sql, /CHECK \(source_surface IN \('backend_edge', 'client_verified', 'db_trigger'\)\)/);
  assert.match(sql, /CHECK \(execution_status IN \('success', 'denied', 'failed'\)\)/);

  // Pacific Time timezone enforcement
  assert.match(sql, /AT TIME ZONE 'America\/Los_Angeles'/);

  // Internal/Admin isolation toggle across analytics RPCs
  assert.match(sql, /p_include_internal BOOLEAN DEFAULT false/);
  assert.match(sql, /v_role IN \('super_admin', 'revos_admin', 'strategic_partner'\)/);
  assert.match(sql, /'PA-001', 'PA-002'/);

  // Granular permissions for super_admin + client tracking
  for (const perm of ['fuim.view', 'fuim.export', 'fuim.reconcile', 'fuim.purge']) {
    assert.match(sql, new RegExp(`\\('super_admin', '${perm}'`));
  }
  assert.match(sql, /'fuim\.track_client'/);
});

test('FUIM Phase 1 Foundation wires non-blocking entitlement history audit triggers and service_role-only analytics & purge RPCs', () => {
  const sql = fs.readFileSync(FOUNDATION_SQL_PATH, 'utf8');

  // Audit triggers on role_feature_matrix, user_entitlements, organization_engine_entitlements
  for (const trg of [
    'trg_fuim_audit_role_feature_matrix',
    'trg_fuim_audit_user_entitlements',
    'trg_fuim_audit_org_engine_entitlements',
    'trg_sync_fuim_event_pt_fields'
  ]) {
    assert.match(sql, new RegExp(`CREATE TRIGGER ${trg}\\b`));
  }

  // Required RPCs strictly restricted to service_role
  const rpcs: Array<{ name: string; grantSig: string }> = [
    { name: 'capture_fuim_entitlement_daily_snapshot', grantSig: 'capture_fuim_entitlement_daily_snapshot\\(DATE\\)' },
    { name: 'refresh_fuim_daily_rollups', grantSig: 'refresh_fuim_daily_rollups\\(DATE, DATE\\)' },
    {
      name: 'record_fuim_feature_event',
      grantSig: 'record_fuim_feature_event\\(\\s*UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, INTEGER, NUMERIC, JSONB\\s*\\)'
    },
    { name: 'get_fuim_overview', grantSig: 'get_fuim_overview\\(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN\\)' },
    { name: 'get_fuim_feature_analytics', grantSig: 'get_fuim_feature_analytics\\(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN\\)' },
    { name: 'get_fuim_heatmap_matrix', grantSig: 'get_fuim_heatmap_matrix\\(DATE, DATE, UUID, UUID, TEXT, TEXT, BOOLEAN\\)' },
    { name: 'get_fuim_account_tier_comparison', grantSig: 'get_fuim_account_tier_comparison\\(DATE, DATE, BOOLEAN\\)' },
    { name: 'get_fuim_org_usage_tree', grantSig: 'get_fuim_org_usage_tree\\(DATE, DATE, UUID, TEXT, BOOLEAN\\)' },
    { name: 'get_fuim_user_leaderboard', grantSig: 'get_fuim_user_leaderboard\\(DATE, DATE, UUID, TEXT, TEXT, BOOLEAN, INTEGER\\)' },
    { name: 'get_fuim_user_detail', grantSig: 'get_fuim_user_detail\\(UUID, DATE, DATE\\)' },
    {
      name: 'get_fuim_event_ledger',
      grantSig: 'get_fuim_event_ledger\\(\\s*DATE, DATE, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER\\s*\\)'
    },
    { name: 'purge_revos_fuim_data', grantSig: 'purge_revos_fuim_data\\(DATE, DATE, TEXT\\[\\], BOOLEAN, UUID\\)' }
  ];

  for (const rpc of rpcs) {
    assert.match(sql, new RegExp(`CREATE OR REPLACE FUNCTION public\\.${rpc.name}\\(`));
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${rpc.grantSig} FROM PUBLIC, anon, authenticated;`));
    assert.match(sql, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${rpc.grantSig} TO service_role;`));
  }

  // Purge RPC protects revos_auth_audit_logs, matrices, catalog, and today's snapshot
  assert.doesNotMatch(sql, /DELETE FROM public\.revos_auth_audit_logs/i);
  assert.doesNotMatch(sql, /DELETE FROM public\.feature_catalog/i);
  assert.doesNotMatch(sql, /DELETE FROM public\.role_feature_matrix/i);
  assert.doesNotMatch(sql, /DELETE FROM public\.user_entitlements/i);
  assert.match(sql, /AND snapshot_date <> v_pt_now_date/);
  assert.match(sql, /'fuim_purge_data'/);
  assert.match(sql, /INSERT INTO public\.revos_auth_audit_logs/);
});

test('FUIM Historical Backfill migration idempotently maps all engines including PIPE-006 and rebuilds rollups & snapshots', () => {
  const sql = fs.readFileSync(BACKFILL_SQL_PATH, 'utf8');

  // Idempotent duplicate protection
  assert.match(sql, /ON CONFLICT \(source_ref\) WHERE source_ref IS NOT NULL DO NOTHING/);

  // Engine and 31-feature mappings including PIPE-006
  for (const fid of [
    'GTMOS-000',
    'GTMOS-001',
    'GTMOS-013',
    'LEAD-000',
    'LEAD-004',
    'PIPE-000',
    'PIPE-005',
    'PIPE-006',
    'REV-000',
    'T-VE-000',
    'PA-002'
  ]) {
    assert.match(sql, new RegExp(`'${fid}'`), `Expected backfill mapping for ${fid}`);
  }

  // Invokes rollup refresh + snapshot capture + historical snapshot seed
  assert.match(sql, /SELECT public\.refresh_fuim_daily_rollups\(NULL, NULL\);/);
  assert.match(sql, /SELECT public\.capture_fuim_entitlement_daily_snapshot\(NULL\);/);
  assert.match(sql, /INSERT INTO public\.fuim_entitlement_daily_snapshots/);
});
