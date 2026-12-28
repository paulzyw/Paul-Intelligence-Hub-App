import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readText = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

const FUIM_FUNCTIONS = [
  'feature-usage-monitoring',
  'gtmos-api',
  'lead-qualification',
  'pipeline-assessment',
  'revenue-intelligence',
  'value-engineering'
];

const ENGINE_FUNCTIONS = FUIM_FUNCTIONS.filter((name) => name !== 'feature-usage-monitoring');

test('WP7: all 6 FUIM/engine Edge Functions exist and have zero relative imports', () => {
  for (const fn of FUIM_FUNCTIONS) {
    const filePath = path.join(root, 'supabase', 'functions', fn, 'index.ts');
    assert.ok(fs.existsSync(filePath), `Missing Edge Function bundle: ${fn}`);
    const content = fs.readFileSync(filePath, 'utf8');
    const relativeImportMatch = content.match(/from\s+['"]\.\.?\//);
    assert.equal(
      relativeImportMatch,
      null,
      `Edge Function ${fn} must be self-contained with zero relative imports`
    );
  }
});

test('WP7: all 5 engine Edge Functions wrap FUIM telemetry in non-blocking try/catch', () => {
  for (const fn of ENGINE_FUNCTIONS) {
    const content = readText(`supabase/functions/${fn}/index.ts`);
    assert.ok(
      content.includes('record_fuim_feature_event'),
      `${fn} must invoke record_fuim_feature_event`
    );
    const fnIdx = content.indexOf('record_fuim_feature_event');
    const preceding = content.slice(Math.max(0, fnIdx - 1400), fnIdx);
    const following = content.slice(fnIdx, Math.min(content.length, fnIdx + 1800));
    assert.match(preceding, /\btry\s*\{/, `${fn} FUIM logger must start with try {`);
    assert.match(following, /\}\s*catch\b/, `${fn} FUIM logger must catch errors non-blockingly`);
  }
});

test('WP7: client telemetry tracker is strictly non-blocking and Express server has zero FUIM routes', () => {
  const tracker = readText('src/apps/revos/services/fuimTelemetryService.ts');
  assert.match(tracker, /export const trackFeatureEvent[\s\S]*try\s*\{[\s\S]*\}\s*catch\s*\{/);
  assert.match(tracker, /invokeFuimTracker\(batch\)\.catch\(\(\) => \{/);

  const serverPath = path.join(root, 'server.ts');
  if (fs.existsSync(serverPath)) {
    const server = fs.readFileSync(serverPath, 'utf8');
    assert.doesNotMatch(server, /feature-usage-monitoring|fuim/i, 'server.ts must not host FUIM routes');
  }
});

test('WP7: foundation and backfill SQL migrations are fully idempotent', () => {
  const foundation = readText('supabase/migrations/20270104_fuim_foundation.sql');
  const lines = foundation.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!s || s.startsWith('--')) continue;

    if (/^CREATE\s+TABLE\b/i.test(s)) {
      assert.match(s, /IF\s+NOT\s+EXISTS/i, `Line ${i + 1}: ${s}`);
    }
    if (/^CREATE\s+(UNIQUE\s+)?INDEX\b/i.test(s)) {
      assert.match(s, /IF\s+NOT\s+EXISTS/i, `Line ${i + 1}: ${s}`);
    }
    if (/^CREATE\s+FUNCTION\b/i.test(s)) {
      assert.fail(`Line ${i + 1}: CREATE FUNCTION must use OR REPLACE: ${s}`);
    }
    if (/^ALTER\s+TABLE\b.*\bADD\s+COLUMN\b/i.test(s)) {
      assert.match(s, /IF\s+NOT\s+EXISTS/i, `Line ${i + 1}: ${s}`);
    }
    if (/^CREATE\s+TRIGGER\b/i.test(s)) {
      const prev = lines.slice(Math.max(0, i - 3), i).join('\n');
      assert.match(prev, /DROP\s+TRIGGER\s+IF\s+EXISTS/i, `Line ${i + 1}: missing DROP TRIGGER IF EXISTS`);
    }
    if (/^CREATE\s+POLICY\b/i.test(s)) {
      const prev = lines.slice(Math.max(0, i - 3), i).join('\n');
      assert.match(prev, /DROP\s+POLICY\s+IF\s+EXISTS/i, `Line ${i + 1}: missing DROP POLICY IF EXISTS`);
    }
  }

  const backfill = readText('supabase/migrations/20270105_fuim_historical_backfill.sql');
  assert.match(backfill, /ON\s+CONFLICT\s*\(source_ref\)\s+WHERE\s+source_ref\s+IS\s+NOT\s+NULL\s+DO\s+NOTHING/i);
  assert.match(backfill, /ON\s+CONFLICT\s*\(snapshot_key\)\s+DO\s+NOTHING/i);
  assert.match(backfill, /refresh_fuim_daily_rollups/i);
  assert.match(backfill, /capture_fuim_entitlement_daily_snapshot/i);
});

test('WP7: deployment runbook documents both migrations, all 6 functions, and tiered rollback', () => {
  const runbook = readText('docs/fuim_wp7_deployment_and_rollback.md');
  assert.match(runbook, /20270104_fuim_foundation\.sql/);
  assert.match(runbook, /20270105_fuim_historical_backfill\.sql/);
  for (const fn of FUIM_FUNCTIONS) {
    assert.ok(runbook.includes(fn), `Runbook missing Edge Function: ${fn}`);
  }
  assert.match(runbook, /activeTab === 'compliance'/);
  assert.match(runbook, /Tier 1|UI Isolation/);
  assert.match(runbook, /revos_auth_audit_logs/);
  assert.match(runbook, /America\/Los_Angeles/);
  assert.match(runbook, /PIPE-006/);
});

test('WP7: RevOSConsole isolates FUIM cleanly inside compliance tab', () => {
  const consolePage = readText('src/pages/RevOSConsole.tsx');
  assert.match(
    consolePage,
    /activeTab === 'compliance'\s*&&\s*\(\s*<FeatureUsageMonitoringWorkspace\s*\/>/
  );
});
