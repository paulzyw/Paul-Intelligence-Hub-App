import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('Migration 20261223_fix_lead_canvas_column_is_opportunity fixes column l.is_opportunity does not exist error', () => {
  const sql = readWorkspaceFile('supabase/migrations/20261223_fix_lead_canvas_column_is_opportunity.sql');

  // 1. Adds is_opportunity column to mql_leads if not existing
  assert.match(sql, /ALTER TABLE public\.mql_leads\s+ADD COLUMN IF NOT EXISTS is_opportunity BOOLEAN DEFAULT FALSE;/);

  // 2. Backfills existing opportunity leads
  assert.match(sql, /UPDATE public\.mql_leads\s+SET is_opportunity = TRUE/);

  // 3. Recreates compute_revos_lead_canvas_column_counts with resilient jsonb check
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.compute_revos_lead_canvas_column_counts/);
  assert.match(sql, /to_jsonb\(l\)->>'is_opportunity'/);
  assert.doesNotMatch(sql, /COALESCE\(l\.is_opportunity/);

  // 4. Grants explicit Post-May 2026 permissions
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON public\.mql_leads TO anon;/);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON public\.mql_leads TO authenticated;/);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON public\.mql_leads TO service_role;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.compute_revos_lead_canvas_column_counts\(UUID, UUID\) TO authenticated, service_role;/);

  // 5. Verifies refresh_revos_engine_quantities_used test call
  assert.match(sql, /PERFORM public\.refresh_revos_engine_quantities_used/);
});

test('Migration 20261221_lead_canvas_column_quotas has prerequisite column creation and safe jsonb check', () => {
  const sql = readWorkspaceFile('supabase/migrations/20261221_lead_canvas_column_quotas.sql');

  assert.match(sql, /ALTER TABLE public\.mql_leads ADD COLUMN IF NOT EXISTS is_opportunity BOOLEAN DEFAULT FALSE;/);
  assert.match(sql, /to_jsonb\(l\)->>'is_opportunity'/);
  assert.doesNotMatch(sql, /COALESCE\(l\.is_opportunity/);
});
