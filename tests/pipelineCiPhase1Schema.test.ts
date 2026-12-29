import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import {
  CANONICAL_FEATURE_CATALOG,
  CANONICAL_ROLE_FEATURE_MATRIX
} from '../src/apps/revos/services/authAdminService.ts';

const ROOT = process.cwd();

const CI_TABLES = [
  'pipeline_ci_workspaces',
  'pipeline_ci_competitors',
  'pipeline_ci_evidence',
  'pipeline_ci_comparison_criteria',
  'pipeline_ci_comparison_scores',
  'pipeline_ci_battlecards',
  'pipeline_ci_win_strategies',
  'pipeline_ci_snapshots'
] as const;

const CANONICAL_SYNC_FILES = [
  'src/apps/revos/services/authAdminService.ts',
  'supabase/functions/revos-auth-admin/index.ts',
  'supabase/functions/pipeline-assessment/index.ts',
  'supabase/functions/gtmos-api/index.ts',
  'supabase/functions/lead-qualification/index.ts'
] as const;

test('WP1 CI SQL migration defines all 8 tables, UOAM RLS, zero anon grants, immutability, Assessment CI extensions, and PIPE-007 EFME registration', () => {
  const sqlPath = path.resolve(ROOT, 'supabase/migrations/20270106_pipeline_competitive_intelligence.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  // 1. All 8 tables created idempotently and covered by UOAM zero-anon RLS
  for (const tbl of CI_TABLES) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`, 'i'), `Missing CREATE TABLE for ${tbl}`);
    assert.ok(sql.includes(`'${tbl}'`) || sql.includes(`public.${tbl}`), `Missing RLS / grant coverage for ${tbl}`);
  }
  assert.match(sql, /REVOKE ALL ON TABLE public\.%I FROM PUBLIC, anon/i);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.%I TO authenticated, service_role/i);
  assert.match(sql, /ALTER TABLE public\.%I ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.pipeline_ci_snapshots FROM PUBLIC, anon/i);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.pipeline_ci_snapshots TO authenticated, service_role/i);
  assert.match(sql, /ALTER TABLE public\.pipeline_ci_snapshots ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /public\.uoam_can_access_pipeline\(pipeline_id, ''view''\)/i);
  assert.match(sql, /public\.uoam_can_access_pipeline\(pipeline_id, ''edit''\)/i);
  assert.match(sql, /public\.uoam_can_access_pipeline\(pipeline_id, ''delete''\)/i);
  assert.match(sql, /USING \(public\.uoam_can_access_pipeline\(pipeline_id, 'view'\)\)/i);

  // 2. Zero permissive USING (true) policies anywhere in migration
  assert.equal(/USING\s*\(\s*true\s*\)/i.test(sql), false, 'CI migration must never use permissive USING (true) RLS');

  // 3. Domain invariants: 6 competitor classifications, threat_priority_score 1..25, Unknown/N/A score invariants, immutable snapshots
  for (const classification of [
    'Direct Competitor',
    'Indirect / Substitute Solution',
    'Incumbent Vendor',
    'Status Quo / No Decision',
    'Internal / Build-in-House Alternative',
    'Emerging / Disruptive Entrant'
  ]) {
    assert.ok(sql.includes(`'${classification}'`), `Missing competitor classification: ${classification}`);
  }
  assert.match(sql, /threat_priority_score INTEGER GENERATED ALWAYS AS \([\s\S]*THEN likelihood_score \* impact_score[\s\S]*\) STORED CHECK \(threat_priority_score IS NULL OR \(threat_priority_score BETWEEN 1 AND 25\)\)/i);
  assert.match(sql, /score_value INTEGER CHECK \(score_value IS NULL OR \(score_value BETWEEN 1 AND 5\)\)/i);
  assert.match(sql, /\(score_state = 'Scored' AND score_value IS NOT NULL\)/i);
  assert.match(sql, /\(score_state IN \('Unknown', 'N\/A'\) AND score_value IS NULL\)/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.prevent_pipeline_ci_snapshot_mutation/i);
  assert.match(sql, /BEFORE UPDATE ON public\.pipeline_ci_snapshots/i);

  // 4. UOAM field derivation trigger
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.sync_pipeline_ci_record_fields/i);
  assert.match(sql, /SELECT po\.org_id, po\.owner_membership_id, po\.organizational_unit_id/i);

  // 5. Pipeline Assessments extensions & 4-mode reasoning_mode constraint (BCI + CI coexistence)
  assert.match(sql, /ADD COLUMN IF NOT EXISTS competitive_intelligence_used BOOLEAN NOT NULL DEFAULT false/i);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS ci_snapshot_id UUID/i);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS ci_provenance JSONB/i);
  assert.match(sql, /'standard'/i);
  assert.match(sql, /'business_case_enhanced'/i);
  assert.match(sql, /'competitive_enhanced'/i);
  assert.match(sql, /'bci_and_competitive_enhanced'/i);

  // 6. PIPE-007 EFME & PMS registration + display_order shift (29 -> PIPE-007, 30 -> T-VE-000, 31 -> PA-001, 32 -> PA-002)
  assert.match(sql, /'PIPE-007'[\s\S]*'pipe\.competitive_intelligence'/i);
  assert.match(sql, /\('free_user',\s*'PIPE-007',\s*false\)/i);
  for (const paidRole of [
    'paid_user',
    'super_paid_user',
    'enterprise_user',
    'strategic_partner',
    'revos_admin',
    'super_admin'
  ]) {
    assert.match(sql, new RegExp(`\\('${paidRole}',\\s*'PIPE-007',\\s*true\\)`, 'i'), `Missing PIPE-007 default for ${paidRole}`);
  }
  assert.match(sql, /WHEN 'T-VE-000' THEN 30/i);
  assert.match(sql, /WHEN 'PA-001' THEN 31/i);
  assert.match(sql, /WHEN 'PA-002' THEN 32/i);
  assert.match(sql, /pms_plan_feature_presentations/i);
  assert.match(sql, /status IN \('DRAFT', 'VALIDATED'\)/i);
});

test('WP1 PIPE-007 catalog & 7-role defaults stay synchronized across frontend and all 4 Edge Functions (32 features / 224 cells)', () => {
  assert.equal(CANONICAL_FEATURE_CATALOG.length, 32);

  const byId = new Map(CANONICAL_FEATURE_CATALOG.map((f) => [f.id, f]));
  assert.equal(byId.get('PIPE-007')?.feature_key, 'pipe.competitive_intelligence');
  assert.equal(byId.get('PIPE-007')?.display_order, 29);
  assert.equal(byId.get('T-VE-000')?.display_order, 30);
  assert.equal(byId.get('PA-001')?.display_order, 31);
  assert.equal(byId.get('PA-002')?.display_order, 32);

  assert.equal(CANONICAL_ROLE_FEATURE_MATRIX.free_user['PIPE-007'], false);
  for (const role of [
    'paid_user',
    'super_paid_user',
    'enterprise_user',
    'strategic_partner',
    'revos_admin',
    'super_admin'
  ]) {
    assert.equal(CANONICAL_ROLE_FEATURE_MATRIX[role]['PIPE-007'], true, `Expected ${role} PIPE-007=true`);
    assert.equal(Object.keys(CANONICAL_ROLE_FEATURE_MATRIX[role]).length, 32, `Expected 32 matrix cells for ${role}`);
  }

  for (const relPath of CANONICAL_SYNC_FILES) {
    const src = fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
    assert.match(src, /'PIPE-007'[\s\S]{0,90}'pipe\.competitive_intelligence'/, `Missing PIPE-007 catalog entry in ${relPath}`);
    assert.match(src, /'PIPE-006': false,\s*'PIPE-007': false/, `Expected free_user PIPE-007 false in ${relPath}`);
    assert.match(src, /'PIPE-006': true,\s*'PIPE-007': true/, `Expected paid+ PIPE-007 true in ${relPath}`);
  }
});

test('WP1 revos-auth-admin live handler authorizes PIPE-007 for Paid+ and blocks free_user via both Matrix ID and semantic key', async () => {
  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;
  const srcPath = path.resolve(ROOT, 'supabase/functions/revos-auth-admin/index.ts');
  const raw = fs.readFileSync(srcPath, 'utf8');
  const transformed = esbuild.transformSync(raw, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022'
  }).code;

  const db = {
    profiles: [
      { id: 'u-free', email: 'free@test.io', role: 'free_user' },
      { id: 'u-paid', email: 'paid@test.io', role: 'paid_user' },
      { id: 'u-super', email: 'super@test.io', role: 'super_admin' }
    ],
    revos_profiles: [
      { id: 'u-free', role: 'free_user', is_active: true, account_status: 'active', organization_type: 'Personal' },
      { id: 'u-paid', role: 'paid_user', is_active: true, account_status: 'active', organization_type: 'Personal' },
      { id: 'u-super', role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Personal' }
    ],
    role_feature_matrix: [] as any[],
    user_entitlements: [] as any[],
    revos_auth_audit_logs: [] as any[]
  };

  const makeChain = (table: string) => {
    const filters: Array<(r: any) => boolean> = [];
    let action: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select';
    let payload: any = null;
    if (!(db as any)[table]) (db as any)[table] = [];

    const execute = async (mode?: 'single' | 'maybeSingle') => {
      const rows = (db as any)[table] as any[];
      if (action === 'insert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: crypto.randomUUID(), ...r }));
        rows.push(...list);
        return mode ? { data: list[0] || null, error: null } : { data: list, error: null };
      }
      if (action === 'upsert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: crypto.randomUUID(), ...r }));
        rows.push(...list);
        return mode ? { data: list[0] || null, error: null } : { data: list, error: null };
      }
      const matched = rows.filter((r) => filters.every((f) => f(r)));
      return mode ? { data: matched[0] || null, error: null } : { data: matched, error: null };
    };

    const chain: any = {
      select: () => chain,
      insert: (v: any) => { action = 'insert'; payload = v; return chain; },
      upsert: (v: any) => { action = 'upsert'; payload = v; return chain; },
      update: (v: any) => { action = 'update'; payload = v; return chain; },
      delete: () => { action = 'delete'; return chain; },
      eq: (col: string, val: any) => { filters.push((r) => r?.[col] === val); return chain; },
      ilike: (col: string, val: any) => { filters.push((r) => String(r?.[col] || '').toLowerCase() === String(val).toLowerCase()); return chain; },
      in: (col: string, vals: any[]) => { filters.push((r) => vals.includes(r?.[col])); return chain; },
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => execute('maybeSingle'),
      single: () => execute('single'),
      then: (resolve: any, reject: any) => execute().then(resolve, reject)
    };
    return chain;
  };

  const client = {
    auth: {
      getUser: async (tok: string) => {
        if (tok === 'hdr.payload.free') return { data: { user: { id: 'u-free', email: 'free@test.io' } }, error: null };
        if (tok === 'hdr.payload.paid') return { data: { user: { id: 'u-paid', email: 'paid@test.io' } }, error: null };
        if (tok === 'hdr.payload.super') return { data: { user: { id: 'u-super', email: 'super@test.io' } }, error: null };
        return { data: { user: null }, error: { message: 'Invalid' } };
      }
    },
    from: (table: string) => makeChain(table),
    rpc: async (fn: string, args: any) => {
      if (fn === 'verify_revos_authorization') {
        const profile = db.revos_profiles.find((p) => p.id === args.p_user_id);
        const feat = CANONICAL_FEATURE_CATALOG.find(
          (f) => f.id.toLowerCase() === String(args.p_feature_key).toLowerCase() ||
                 f.feature_key.toLowerCase() === String(args.p_feature_key).toLowerCase()
        );
        const rowOverride = db.role_feature_matrix.find((r) => r.role === profile?.role && r.feature_id === feat?.id);
        const userOverride = db.user_entitlements.find((u) => u.user_id === args.p_user_id && u.feature_key === feat?.feature_key);
        const base = feat ? Boolean(CANONICAL_ROLE_FEATURE_MATRIX[profile?.role || 'free_user']?.[feat.id]) : false;
        const allowed = userOverride ? Boolean(userOverride.is_enabled) : rowOverride ? Boolean(rowOverride.is_enabled) : base;
        return { data: [{ authorized: allowed, reason: allowed ? 'ok' : 'Feature disabled', role: profile?.role }], error: null };
      }
      return { data: null, error: null };
    }
  };

  vm.runInNewContext(transformed, {
    console, process, Buffer, URL, URLSearchParams, Request, Response, Headers, fetch, crypto,
    Deno: {
      env: { get: (k: string) => (k === 'SUPABASE_URL' ? 'https://mock.supabase.co' : 'srv-key') },
      serve: (fn: (req: Request) => Promise<Response>) => { capturedHandler = fn; }
    },
    require: (id: string) => {
      if (id.includes('/http/server')) return { serve: (fn: (req: Request) => Promise<Response>) => { capturedHandler = fn; } };
      if (id.includes('@supabase/supabase-js')) return { createClient: () => client };
      if (id === 'node:crypto' || id === 'crypto') return crypto;
      return {};
    },
    exports: {},
    module: { exports: {} }
  });

  assert.ok(capturedHandler, 'revos-auth-admin handler registered');
  const call = async (body: any, tok: string) => {
    const res = await capturedHandler!(new Request('https://mock/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }));
    return { status: res.status, data: await res.json() };
  };

  const freeId = await call({ action: 'verify-access', feature_key: 'PIPE-007' }, 'hdr.payload.free');
  assert.equal(freeId.status, 403);
  assert.equal(freeId.data.authorized, false);

  const paidSem = await call({ action: 'verify-access', feature_key: 'pipe.competitive_intelligence' }, 'hdr.payload.paid');
  assert.equal(paidSem.status, 200);
  assert.equal(paidSem.data.authorized, true);

  const restore = await call({ action: 'restore-canonical-feature-matrix' }, 'hdr.payload.super');
  assert.equal(restore.status, 200);
  assert.equal(restore.data.restored_count, 224);
});
