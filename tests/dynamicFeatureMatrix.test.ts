import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

type Row = Record<string, any>;

function createMatrixHarness(
  edgeFileRelPath: string,
  options: {
    db?: Record<string, Row[]>;
    authUsers?: Record<string, { id: string; email: string; user_metadata?: Record<string, any> }>;
    geminiImpl?: (params: any) => Promise<any>;
  } = {}
) {
  const source = fs.readFileSync(path.resolve(process.cwd(), edgeFileRelPath), 'utf8');
  const transformed = esbuild.transformSync(source, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022'
  });

  const db: Record<string, Row[]> = {
    profiles: [],
    revos_profiles: [],
    organizations: [],
    organization_memberships: [],
    organization_subscriptions: [],
    organization_engine_entitlements: [],
    membership_license_allocations: [],
    role_permissions: [],
    user_entitlements: [],
    feature_catalog: [],
    role_feature_matrix: [],
    revos_auth_audit_logs: [],
    revos_gtmos_strategies: [],
    mql_campaigns: [],
    mql_leads: [],
    opportunities: [],
    pipeline_opportunities: [],
    gemini_usage_logs: [],
    gemini_usage_buckets: [],
    ...(options.db || {})
  };

  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: any = null;
    let onConflictCols: string[] = ['id'];
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitCount: number | null = null;
    if (!db[table]) db[table] = [];

    const run = async (singleMode?: 'single' | 'maybeSingle') => {
      const rows = db[table];
      if (action === 'insert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((r) => ({
          id: r.id || crypto.randomUUID(),
          created_at: r.created_at || new Date().toISOString(),
          ...r
        }));
        rows.push(...list);
        return singleMode
          ? { data: list[0] || null, error: null }
          : { data: list, error: null };
      }
      if (action === 'upsert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((r) => ({
          id: r.id || crypto.randomUUID(),
          created_at: r.created_at || new Date().toISOString(),
          ...r
        }));
        for (const item of list) {
          const existingIdx = rows.findIndex((existing) =>
            onConflictCols.every((col) => existing[col] !== undefined && existing[col] === item[col])
          );
          if (existingIdx >= 0) {
            rows[existingIdx] = { ...rows[existingIdx], ...item };
          } else {
            rows.push(item);
          }
        }
        return singleMode
          ? { data: list[0] || null, error: null }
          : { data: list, error: null };
      }
      if (action === 'update') {
        const matched = rows.filter((r) => filters.every((f) => f(r)));
        matched.forEach((r) => Object.assign(r, payload));
        return singleMode
          ? { data: matched[0] || null, error: null }
          : { data: matched, error: null };
      }
      if (action === 'delete') {
        db[table] = rows.filter((r) => !filters.every((f) => f(r)));
        return { data: null, error: null };
      }

      let matched = rows.filter((r) => filters.every((f) => f(r)));
      if (orderCol) {
        matched = [...matched].sort((a, b) => {
          const av = a[orderCol!] ?? '';
          const bv = b[orderCol!] ?? '';
          if (av === bv) return 0;
          return orderAsc ? (av > bv ? 1 : -1) : av < bv ? 1 : -1;
        });
      }
      if (limitCount !== null) {
        matched = matched.slice(0, limitCount);
      }

      if (singleMode === 'single') {
        return matched[0]
          ? { data: matched[0], error: null }
          : { data: null, error: { message: 'Not found' } };
      }
      if (singleMode === 'maybeSingle') {
        return { data: matched[0] || null, error: null };
      }
      return { data: matched, error: null };
    };

    const builder: any = {
      select: () => builder,
      insert: (v: any) => {
        action = 'insert';
        payload = v;
        return builder;
      },
      update: (v: any) => {
        action = 'update';
        payload = v;
        return builder;
      },
      upsert: (v: any, opts?: { onConflict?: string }) => {
        action = 'upsert';
        payload = v;
        if (opts?.onConflict) {
          onConflictCols = opts.onConflict.split(',').map((s) => s.trim()).filter(Boolean);
        }
        return builder;
      },
      delete: () => {
        action = 'delete';
        return builder;
      },
      eq: (col: string, val: any) => {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq: (col: string, val: any) => {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in: (col: string, vals: any[]) => {
        const s = new Set(vals || []);
        filters.push((r) => s.has(r[col]));
        return builder;
      },
      gte: (col: string, val: any) => {
        filters.push((r) => r[col] >= val);
        return builder;
      },
      lte: (col: string, val: any) => {
        filters.push((r) => r[col] <= val);
        return builder;
      },
      order: (col?: string, opts?: { ascending?: boolean }) => {
        if (col) {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
        }
        return builder;
      },
      limit: (n?: number) => {
        if (typeof n === 'number') limitCount = n;
        return builder;
      },
      single: () => run('single'),
      maybeSingle: () => run('maybeSingle'),
      then: (res: any, rej: any) => run().then(res, rej)
    };
    return builder;
  };

  const mockSupabase = {
    from: (t: string) => makeBuilder(t),
    rpc: async () => ({ data: null, error: { message: 'rpc_mock_fallback' } }),
    auth: {
      getUser: async (token: string) => {
        const u = options.authUsers?.[token];
        if (!u) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user: u }, error: null };
      },
      resend: async () => ({ data: {}, error: null }),
      admin: {
        listUsers: async () => ({
          data: {
            users: Object.values(options.authUsers || {}).map((u) => ({
              id: u.id,
              email: u.email,
              email_confirmed_at: '2026-12-01T00:00:00Z',
              user_metadata: u.user_metadata || {}
            }))
          },
          error: null
        }),
        createUser: async ({ email, user_metadata }: any) => ({
          data: { user: { id: crypto.randomUUID(), email, user_metadata: user_metadata || {} } },
          error: null
        }),
        inviteUserByEmail: async (email: string, opts: any) => ({
          data: { user: { id: crypto.randomUUID(), email, user_metadata: opts?.data || {} } },
          error: null
        }),
        updateUserById: async (uid: string) => ({ data: { user: { id: uid } }, error: null }),
        deleteUser: async () => ({ data: {}, error: null })
      }
    }
  };

  const envMap: Record<string, string> = {
    SUPABASE_URL: 'https://test-project.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    GEMINI_API_KEY: 'test-gemini-key'
  };

  const customRequire = (id: string) => {
    if (id.includes('std@') || id.includes('/http/server.ts')) {
      return {
        serve: (handler: (req: Request) => Promise<Response>) => {
          capturedHandler = handler;
        }
      };
    }
    if (id.includes('@supabase/supabase-js')) {
      return { createClient: () => mockSupabase };
    }
    if (id.includes('@google/genai')) {
      return {
        Type: {
          OBJECT: 'object',
          ARRAY: 'array',
          STRING: 'string',
          NUMBER: 'number',
          INTEGER: 'integer',
          BOOLEAN: 'boolean'
        },
        GoogleGenAI: class {
          models = {
            generateContent: async (params: any) => {
              if (options.geminiImpl) return options.geminiImpl(params);
              return {
                text: '{}',
                usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 10, thoughtsTokenCount: 0, totalTokenCount: 30 }
              };
            }
          };
        }
      };
    }
    return {};
  };

  const moduleObj = { exports: {} };
  const context = vm.createContext({
    require: customRequire,
    module: moduleObj,
    exports: moduleObj.exports,
    Deno: { env: { get: (k: string) => envMap[k] || '' } },
    Request,
    Response,
    Headers,
    URL,
    TextEncoder,
    TextDecoder,
    Date,
    Math,
    JSON,
    Promise,
    AbortController,
    setTimeout,
    clearTimeout,
    Buffer,
    console,
    crypto,
    process
  });

  vm.runInContext(transformed.code, context);
  assert.ok(capturedHandler, `Expected serve() handler in ${edgeFileRelPath}`);

  return {
    handler: capturedHandler!,
    db,
    invoke: async (body: Record<string, any>, token?: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const req = new Request(`https://test/functions/v1/${edgeFileRelPath}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });
      const res = await capturedHandler!(req);
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data };
    }
  };
}

const ALL_30_FEATURE_IDS = [
  'GTMOS-000',
  'LEAD-000',
  'PIPE-000',
  'REV-000',
  'GTMOS-001',
  'GTMOS-002',
  'GTMOS-003',
  'GTMOS-004',
  'GTMOS-005',
  'GTMOS-006',
  'GTMOS-007',
  'GTMOS-008',
  'GTMOS-009',
  'GTMOS-010',
  'GTMOS-011',
  'GTMOS-012',
  'GTMOS-013',
  'GTMOS-014',
  'LEAD-001',
  'LEAD-002',
  'LEAD-003',
  'LEAD-004',
  'PIPE-001',
  'PIPE-002',
  'PIPE-003',
  'PIPE-004',
  'PIPE-005',
  'T-VE-000',
  'PA-001',
  'PA-002'
] as const;

test('SQL migration seeds all 30 features, confirmed matrix rules, dual-key verify_revos_authorization, and strict RLS', () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261219_dynamic_feature_matrix.sql'),
    'utf8'
  );

  // Table definitions & RLS hardening
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.feature_catalog/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.role_feature_matrix/i);
  assert.match(sql, /ALTER TABLE public\.feature_catalog ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /ALTER TABLE public\.role_feature_matrix ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.feature_catalog FROM anon/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.role_feature_matrix FROM anon/i);

  // Verify every single one of the 30 matrix feature IDs is present
  for (const id of ALL_30_FEATURE_IDS) {
    assert.ok(sql.includes(`'${id}'`), `Migration SQL must seed feature ID ${id}`);
  }

  // Confirmed cell rules:
  // Point 0 / T-VE-000 (Value Engineering): all 7 roles = 1
  assert.match(sql, /WHEN 'GTMOS-000', 'LEAD-000', 'PIPE-000', 'T-VE-000' THEN[\s\S]*v_free := true; v_paid := true; v_super_paid := true; v_enterprise := true;[\s\S]*v_strategic_partner := true; v_revos_admin := true; v_super_admin := true;/);
  // Point 1: PIPE-002 (0 for free_user, 1 for paid_user+)
  assert.match(sql, /'PIPE-001', 'PIPE-002' THEN[\s\S]*v_free := false; v_paid := true;/);
  // Point 2: REV-000 (0 for free_user & paid_user, 1 for super_paid_user+)
  assert.match(sql, /WHEN 'REV-000' THEN[\s\S]*v_free := false; v_paid := false; v_super_paid := true;/);
  // Point 3: PA-001 (revos_admin & super_admin = 1), PA-002 (super_admin ONLY = 1)
  assert.match(sql, /WHEN 'PA-001' THEN[\s\S]*v_strategic_partner := false; v_revos_admin := true; v_super_admin := true;/);
  assert.match(sql, /WHEN 'PA-002' THEN[\s\S]*v_strategic_partner := false; v_revos_admin := false; v_super_admin := true;/);

  // Point 4: Dual-key case-insensitive resolution in verify_revos_authorization
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.verify_revos_authorization/i);
  assert.match(sql, /WHERE\s+LOWER\(id\)\s*=\s*v_clean_feature[\s\S]*OR\s+LOWER\(feature_key\)\s*=\s*v_clean_feature/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.verify_revos_authorization\(UUID, TEXT, UUID\) FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.verify_revos_authorization\(UUID, TEXT, UUID\) TO service_role/i);
});

test('revos-auth-admin serves 32-feature matrix (including PIPE-006 and PIPE-007), dual-key verify-access, live matrix overrides, PA-001 vs PA-002, and sparse user_entitlements diffing', async () => {
  const harness = createMatrixHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      'hdr.payload.super': { id: 'u-super', email: 'super@revos.io' },
      'hdr.payload.revadmin': { id: 'u-revadmin', email: 'revadmin@revos.io' },
      'hdr.payload.free': { id: 'u-free', email: 'free@revos.io' },
      'hdr.payload.paid': { id: 'u-paid', email: 'paid@revos.io' }
    },
    db: {
      profiles: [
        { id: 'u-super', email: 'super@revos.io', role: 'super_admin' },
        { id: 'u-revadmin', email: 'revadmin@revos.io', role: 'revos_admin' },
        { id: 'u-free', email: 'free@revos.io', role: 'free_user' },
        { id: 'u-paid', email: 'paid@revos.io', role: 'paid_user' }
      ],
      revos_profiles: [
        { id: 'u-super', role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Personal' },
        { id: 'u-revadmin', role: 'revos_admin', is_active: true, account_status: 'active', organization_type: 'Personal' },
        { id: 'u-free', role: 'free_user', is_active: true, account_status: 'active', organization_type: 'Personal' },
        { id: 'u-paid', role: 'paid_user', is_active: true, account_status: 'active', organization_type: 'Personal' }
      ]
    }
  });

  // 1. Fetch canonical matrix -> 32 features covering all 7 roles & confirmed defaults
  const getRes = await harness.invoke({ action: 'get-feature-access-matrix' }, 'hdr.payload.revadmin');
  assert.equal(getRes.status, 200);
  assert.equal(getRes.data.features.length, 32);

  const byId = new Map<string, any>(getRes.data.features.map((f: any) => [f.id, f]));
  assert.equal(byId.get('PIPE-002').roles.free_user, false);
  assert.equal(byId.get('PIPE-002').roles.paid_user, true);
  assert.equal(byId.get('PIPE-006').feature_key, 'pipe.business_case_intelligence');
  assert.equal(byId.get('PIPE-006').roles.free_user, false);
  assert.equal(byId.get('PIPE-006').roles.paid_user, true);
  assert.equal(byId.get('PIPE-006').roles.super_paid_user, true);
  assert.equal(byId.get('PIPE-006').roles.enterprise_user, true);
  assert.equal(byId.get('PIPE-006').roles.strategic_partner, true);
  assert.equal(byId.get('PIPE-006').roles.revos_admin, true);
  assert.equal(byId.get('PIPE-006').roles.super_admin, true);
  assert.equal(byId.get('PIPE-007').feature_key, 'pipe.competitive_intelligence');
  assert.equal(byId.get('PIPE-007').roles.free_user, false);
  assert.equal(byId.get('PIPE-007').roles.paid_user, true);
  assert.equal(byId.get('PIPE-007').roles.super_paid_user, true);
  assert.equal(byId.get('PIPE-007').roles.enterprise_user, true);
  assert.equal(byId.get('PIPE-007').roles.strategic_partner, true);
  assert.equal(byId.get('PIPE-007').roles.revos_admin, true);
  assert.equal(byId.get('PIPE-007').roles.super_admin, true);
  assert.equal(byId.get('REV-000').roles.free_user, false);
  assert.equal(byId.get('REV-000').roles.paid_user, false);
  assert.equal(byId.get('REV-000').roles.super_paid_user, true);
  assert.equal(byId.get('PA-001').roles.revos_admin, true);
  assert.equal(byId.get('PA-001').roles.super_admin, true);
  assert.equal(byId.get('PA-002').roles.revos_admin, false);
  assert.equal(byId.get('PA-002').roles.super_admin, true);
  assert.equal(byId.get('T-VE-000').roles.free_user, true);

  // PIPE-006 & PIPE-007 dual-key verify-access: blocked for free_user, allowed for paid_user
  const freePipe006 = await harness.invoke({ action: 'verify-access', feature_key: 'PIPE-006' }, 'hdr.payload.free');
  assert.equal(freePipe006.status, 403);
  assert.equal(freePipe006.data.authorized, false);
  const paidPipe006 = await harness.invoke({ action: 'verify-access', feature_key: 'pipe.business_case_intelligence' }, 'hdr.payload.paid');
  assert.equal(paidPipe006.status, 200);
  assert.equal(paidPipe006.data.authorized, true);
  const freePipe007 = await harness.invoke({ action: 'verify-access', feature_key: 'PIPE-007' }, 'hdr.payload.free');
  assert.equal(freePipe007.status, 403);
  assert.equal(freePipe007.data.authorized, false);
  const paidPipe007 = await harness.invoke({ action: 'verify-access', feature_key: 'pipe.competitive_intelligence' }, 'hdr.payload.paid');
  assert.equal(paidPipe007.status, 200);
  assert.equal(paidPipe007.data.authorized, true);

  // 2. PA-001 vs PA-002 separation via verify-access (dual keys + case-insensitivity)
  const revPa001 = await harness.invoke({ action: 'verify-access', feature_key: 'PA-001' }, 'hdr.payload.revadmin');
  assert.equal(revPa001.status, 200);
  assert.equal(revPa001.data.authorized, true);

  const revPa002 = await harness.invoke({ action: 'verify-access', feature_key: 'platform.revos_console' }, 'hdr.payload.revadmin');
  assert.equal(revPa002.status, 403);
  assert.equal(revPa002.data.authorized, false);

  const superPa002 = await harness.invoke({ action: 'verify-access', feature_key: 'PA-002' }, 'hdr.payload.super');
  assert.equal(superPa002.status, 200);
  assert.equal(superPa002.data.authorized, true);

  // 3. Free user initially denied GTMOS-001 via BOTH Matrix ID and semantic key
  const freeDenyId = await harness.invoke({ action: 'verify-access', feature_key: 'GTMOS-001' }, 'hdr.payload.free');
  assert.equal(freeDenyId.status, 403);
  const freeDenySem = await harness.invoke({ action: 'verify-access', feature_key: 'gtmos.ai_auto_enrich' }, 'hdr.payload.free');
  assert.equal(freeDenySem.status, 403);

  // 4. Toggle GTMOS-001 -> 1 for free_user in role_feature_matrix; verify-access immediately allows BOTH keys case-insensitively
  const updateRes = await harness.invoke(
    {
      action: 'update-feature-access-matrix',
      updates: [{ role: 'free_user', feature_id: 'GTMOS-001', is_enabled: true }]
    },
    'hdr.payload.revadmin'
  );
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.data.updated_count, 1);

  const freeAllowId = await harness.invoke({ action: 'verify-access', feature_key: 'gtmos-001' }, 'hdr.payload.free');
  assert.equal(freeAllowId.status, 200);
  assert.equal(freeAllowId.data.authorized, true);

  const freeAllowSem = await harness.invoke({ action: 'verify-access', feature_key: 'gtmos.ai_auto_enrich' }, 'hdr.payload.free');
  assert.equal(freeAllowSem.status, 200);
  assert.equal(freeAllowSem.data.authorized, true);

  // 5. restore-canonical-feature-matrix: forbidden (403) for revos_admin, allowed (200) for super_admin
  const revRestore = await harness.invoke({ action: 'restore-canonical-feature-matrix' }, 'hdr.payload.revadmin');
  assert.equal(revRestore.status, 403);

  const superRestore = await harness.invoke({ action: 'restore-canonical-feature-matrix' }, 'hdr.payload.super');
  assert.equal(superRestore.status, 200);
  assert.equal(superRestore.data.restored_count, 224); // 32 features x 7 roles

  const freeReDenied = await harness.invoke({ action: 'verify-access', feature_key: 'GTMOS-001' }, 'hdr.payload.free');
  assert.equal(freeReDenied.status, 403);

  // 6. provision-identity sparse diffing: aligned role defaults do NOT bloat user_entitlements, only diverging overrides persist
  const provRes = await harness.invoke(
    {
      action: 'provision-identity',
      mode: 'create_with_password',
      email: 'customfree@revos.io',
      password: 'Password123!',
      role: 'free_user',
      organization_type: 'Personal',
      entitlement_overrides: {
        'GTMOS-000': true, // matches free_user default -> NOT stored in user_entitlements
        'PIPE-002': false, // matches free_user default -> NOT stored
        'GTMOS-001': true // diverges from free_user default (false) -> stored as gtmos.ai_auto_enrich=true
      }
    },
    'hdr.payload.super'
  );
  assert.equal(provRes.status, 200);
  const newUserId = provRes.data.user_id;
  const userOverrides = harness.db.user_entitlements.filter((e) => e.user_id === newUserId);
  assert.equal(userOverrides.length, 1);
  assert.equal(userOverrides[0].feature_key, 'gtmos.ai_auto_enrich');
  assert.equal(userOverrides[0].is_enabled, true);

  // Updating that override back to aligned default (false) removes it from user_entitlements cleanly
  const updUserRes = await harness.invoke(
    {
      action: 'update-identity',
      user_id: newUserId,
      role: 'free_user',
      entitlement_overrides: {
        'GTMOS-001': false
      }
    },
    'hdr.payload.super'
  );
  assert.equal(updUserRes.status, 200);
  const cleanedOverrides = harness.db.user_entitlements.filter((e) => e.user_id === newUserId);
  assert.equal(cleanedOverrides.length, 0);
});

test('gtmos-api, lead-qualification, pipeline-assessment, and revenue-intelligence enforce granular matrix cells before Gemini and honor dynamic DB/user overrides', async () => {
  const mkUsers = () => ({
    'hdr.payload.free': { id: 'u-free', email: 'free@revos.io' },
    'hdr.payload.paid': { id: 'u-paid', email: 'paid@revos.io' },
    'hdr.payload.superpaid': { id: 'u-spaid', email: 'spaid@revos.io' }
  });
  const mkProfiles = () => ({
    profiles: [
      { id: 'u-free', role: 'free_user' },
      { id: 'u-paid', role: 'paid_user' },
      { id: 'u-spaid', role: 'super_paid_user' }
    ],
    revos_profiles: [
      { id: 'u-free', role: 'free_user', is_active: true, account_status: 'active', organization_type: 'Personal' },
      { id: 'u-paid', role: 'paid_user', is_active: true, account_status: 'active', organization_type: 'Personal' },
      { id: 'u-spaid', role: 'super_paid_user', is_active: true, account_status: 'active', organization_type: 'Personal' }
    ]
  });

  // 1) GTMOS-API: enrich (GTMOS-001) & simulate-recommendations (GTMOS-012)
  {
    let geminiCalls = 0;
    const gtmos = createMatrixHarness('supabase/functions/gtmos-api/index.ts', {
      authUsers: mkUsers(),
      db: mkProfiles(),
      geminiImpl: async () => {
        geminiCalls += 1;
        return {
          text: JSON.stringify({
            bestStrategy: 'Focused ABM',
            alternativeStrategies: [],
            risks: [],
            tradeOffs: [],
            expectedOutcomes: 'Higher velocity',
            whySelected: 'Best ROI'
          }),
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 }
        };
      }
    });

    // free_user blocked on enrich (GTMOS-001) -> 0 Gemini calls
    const freeEnrich = await gtmos.invoke(
      { action: 'enrich', categoryId: 'company_info', companyName: 'Acme', currentFields: {} },
      'hdr.payload.free'
    );
    assert.equal(freeEnrich.status, 403);
    assert.equal(freeEnrich.data.code, 'FEATURE_ENTITLEMENT_DENIED');
    assert.equal(geminiCalls, 0);

    // paid_user allowed on enrich (GTMOS-001) -> calls Gemini (200)
    const paidEnrich = await gtmos.invoke(
      { action: 'enrich', categoryId: 'company_info', companyName: 'Acme', currentFields: {} },
      'hdr.payload.paid'
    );
    assert.equal(paidEnrich.status, 200);
    assert.equal(geminiCalls, 1);

    // paid_user blocked on simulate-recommendations (GTMOS-012) -> 0 additional Gemini calls
    const paidSim = await gtmos.invoke(
      { action: 'simulate-recommendations', activeScenario: 'Scale', activeParams: {} },
      'hdr.payload.paid'
    );
    assert.equal(paidSim.status, 403);
    assert.equal(paidSim.data.code, 'FEATURE_ENTITLEMENT_DENIED');
    assert.equal(geminiCalls, 1);

    // super_paid_user allowed on simulate-recommendations (GTMOS-012) -> 200
    const spaidSim = await gtmos.invoke(
      { action: 'simulate-recommendations', activeScenario: 'Scale', activeParams: {} },
      'hdr.payload.superpaid'
    );
    assert.equal(spaidSim.status, 200);
    assert.equal(geminiCalls, 2);

    // Dynamic role_feature_matrix override unlocks enrich for free_user immediately
    gtmos.db.role_feature_matrix.push({ role: 'free_user', feature_id: 'GTMOS-001', is_enabled: true });
    const freeEnrichUnlocked = await gtmos.invoke(
      { action: 'enrich', categoryId: 'company_info', companyName: 'Acme', currentFields: {} },
      'hdr.payload.free'
    );
    assert.equal(freeEnrichUnlocked.status, 200);
    assert.equal(geminiCalls, 3);
  }

  // 2) LEAD-QUALIFICATION: generate-qualification-intelligence (LEAD-004)
  {
    let geminiCalls = 0;
    const leadQual = createMatrixHarness('supabase/functions/lead-qualification/index.ts', {
      authUsers: mkUsers(),
      db: mkProfiles(),
      geminiImpl: async () => {
        geminiCalls += 1;
        return {
          text: JSON.stringify({
            executive_summary: 'Healthy funnel',
            key_findings: [],
            qualification_risks: [],
            recommended_actions: []
          }),
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 }
        };
      }
    });

    const qiBody = {
      action: 'generate-qualification-intelligence',
      analysis_scope: 'All Modules',
      analysis_metrics: { funnel_conversion_rates: { lead_to_mql_conversion_rate_pct: 40 } },
      qualification_results: {},
      supporting_evidence: [],
      data_coverage: {}
    };

    const paidQi = await leadQual.invoke(qiBody, 'hdr.payload.paid');
    assert.equal(paidQi.status, 403);
    assert.equal(paidQi.data.code, 'FEATURE_ENTITLEMENT_DENIED');
    assert.equal(geminiCalls, 0);

    const spaidQi = await leadQual.invoke(qiBody, 'hdr.payload.superpaid');
    assert.equal(spaidQi.status, 200);
    assert.equal(geminiCalls, 1);

    // User-level override via semantic key unlocks LEAD-004 for paid_user
    leadQual.db.user_entitlements.push({
      user_id: 'u-paid',
      feature_key: 'lead.executive_insights',
      is_enabled: true
    });
    const paidQiUnlocked = await leadQual.invoke(qiBody, 'hdr.payload.paid');
    assert.equal(paidQiUnlocked.status, 200);
    assert.equal(geminiCalls, 2);
  }

  // 3) PIPELINE-ASSESSMENT: generate-revenue-intelligence (PIPE-005)
  {
    let geminiCalls = 0;
    const pipe = createMatrixHarness('supabase/functions/pipeline-assessment/index.ts', {
      authUsers: mkUsers(),
      db: mkProfiles(),
      geminiImpl: async () => {
        geminiCalls += 1;
        return { text: '{}', usageMetadata: {} };
      }
    });

    const pipeRiBody = {
      action: 'generate-revenue-intelligence',
      portfolio_context: {
        portfolio_context: {
          included_opportunity_count: 0,
          assessed_opportunity_count: 0
        }
      }
    };

    const paidPipeRi = await pipe.invoke(pipeRiBody, 'hdr.payload.paid');
    assert.equal(paidPipeRi.status, 403);
    assert.equal(paidPipeRi.data.code, 'FEATURE_ENTITLEMENT_DENIED');
    assert.equal(geminiCalls, 0);

    const spaidPipeRi = await pipe.invoke(pipeRiBody, 'hdr.payload.superpaid');
    assert.equal(spaidPipeRi.status, 200);

    // Dual-key override using Matrix ID ('PIPE-005') unlocks for free_user
    pipe.db.user_entitlements.push({ user_id: 'u-free', feature_key: 'PIPE-005', is_enabled: true });
    const freePipeRiUnlocked = await pipe.invoke(pipeRiBody, 'hdr.payload.free');
    assert.equal(freePipeRiUnlocked.status, 200);
  }

  // 4) REVENUE-INTELLIGENCE: REV-000 blocks Free & Paid, unlocks Super Paid+, and obeys dynamic matrix overrides
  {
    const ri = createMatrixHarness('supabase/functions/revenue-intelligence/index.ts', {
      authUsers: mkUsers(),
      db: mkProfiles()
    });

    const freeRi = await ri.invoke({ action: 'evaluate_readiness' }, 'hdr.payload.free');
    assert.equal(freeRi.status, 403);
    assert.equal(freeRi.data.code, 'FEATURE_ENTITLEMENT_DENIED');

    const paidRi = await ri.invoke({ action: 'evaluate_readiness' }, 'hdr.payload.paid');
    assert.equal(paidRi.status, 403);
    assert.equal(paidRi.data.code, 'FEATURE_ENTITLEMENT_DENIED');

    const spaidRi = await ri.invoke({ action: 'evaluate_readiness' }, 'hdr.payload.superpaid');
    assert.equal(spaidRi.status, 200);

    // Dynamic role_feature_matrix change unlocks REV-000 for paid_user
    ri.db.role_feature_matrix.push({ role: 'paid_user', feature_id: 'REV-000', is_enabled: true });
    const paidRiUnlocked = await ri.invoke({ action: 'evaluate_readiness' }, 'hdr.payload.paid');
    assert.equal(paidRiUnlocked.status, 200);
  }
});

test('Provision Enterprise Org wires non-Platform-Admin Feature Matrix and Workspace Settings shows folded entitled categories only', async () => {
  // 1. Backend create-enterprise-organization derives engine_entitlements, syncs non-PA overrides, and blocks PA-001/PA-002 escalation
  const harness = createMatrixHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      'hdr.payload.super': { id: 'u-super', email: 'super@revos.io' }
    },
    db: {
      profiles: [{ id: 'u-super', email: 'super@revos.io', role: 'super_admin' }],
      revos_profiles: [
        { id: 'u-super', role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Personal' }
      ],
      organization_roles: [
        { id: 'role-owner', organization_id: null, role_key: 'org_owner' },
        { id: 'role-admin', organization_id: null, role_key: 'org_admin' }
      ]
    }
  });

  const createOrgRes = await harness.invoke(
    {
      action: 'create-enterprise-organization',
      name: 'Acme Global Enterprise',
      admin_email: 'entadmin@acme.io',
      admin_full_name: 'Jane Doe',
      admin_mode: 'invite',
      purchased_licenses: 15,
      entitlement_overrides: {
        'GTMOS-000': true,
        'LEAD-000': true,
        'PIPE-000': true,
        'REV-000': false, // disabled engine
        'T-VE-000': true,
        'GTMOS-011': false, // diverges from enterprise_user default (true) -> stored in user_entitlements
        'PA-001': true, // Platform Admin must be stripped/ignored
        'PA-002': true
      }
    },
    'hdr.payload.super'
  );
  assert.equal(createOrgRes.status, 200);
  const createdOrgId = createOrgRes.data.organization?.id;
  const createdAdminId = createOrgRes.data.initial_admin?.user_id;
  assert.ok(createdOrgId);
  assert.ok(createdAdminId);

  // Verify organization_engine_entitlements reflects REV-000 = false derived from overrides
  const orgEngineRows = harness.db.organization_engine_entitlements.filter(
    (r) => r.organization_id === createdOrgId
  );
  const revOrgRow = orgEngineRows.find((r) => r.engine_key === 'revenue_intelligence');
  const gtmosOrgRow = orgEngineRows.find((r) => r.engine_key === 'gtmos');
  assert.equal(revOrgRow?.is_enabled, false);
  assert.equal(gtmosOrgRow?.is_enabled, true);

  // Verify user_entitlements persisted GTMOS-011=false override, and NEVER stored PA-001 or PA-002
  const adminOverrides = harness.db.user_entitlements.filter((e) => e.user_id === createdAdminId);
  assert.equal(adminOverrides.some((e) => e.feature_key === 'gtmos.simulation' && e.is_enabled === false), true);
  assert.equal(
    adminOverrides.some((e) =>
      ['PA-001', 'PA-002', 'platform.admin_panel', 'platform.revos_console'].includes(e.feature_key)
    ),
    false
  );

  // 2. Static UI verification for FeatureEntitlementsSelector, RevOSConsole, and OrganizationWorkspaceSettings
  const selectorSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/FeatureEntitlementsSelector.tsx'),
    'utf8'
  );
  assert.match(selectorSrc, /excludeCategories\?:\s*FeatureCategory\[\]/);
  assert.match(selectorSrc, /CATEGORIES\.filter\(\(cat\)\s*=>\s*!excludeCategories\.includes\(cat\.key\)\)/);

  const consoleSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/RevOSConsole.tsx'),
    'utf8'
  );
  const provisionModalStart = consoleSrc.indexOf('PROVISION ENTERPRISE ORG MODAL');
  assert.ok(provisionModalStart > 0);
  const provisionModalSection = consoleSrc.slice(provisionModalStart);
  assert.equal(provisionModalSection.includes('Engine Entitlements'), false);
  assert.match(provisionModalSection, /<FeatureEntitlementsSelector[\s\S]*role="enterprise_user"[\s\S]*excludeCategories=\{\['Platform Admin'\]\}/);

  const settingsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/settings/OrganizationWorkspaceSettings.tsx'),
    'utf8'
  );
  assert.equal(settingsSrc.includes('ENGINE_LABELS'), false);
  assert.match(settingsSrc, /useState<Record<string,\s*boolean>>\(\{\}\)/);
  assert.match(settingsSrc, /CANONICAL_FEATURE_CATALOG\.filter\(/);
  assert.match(settingsSrc, /hasEntitlement\(feat\.id\)/);
  assert.match(settingsSrc, /\.filter\(\(group\)\s*=>\s*group\.items\.length\s*>\s*0\)/);
});

test('Phase 1 Pipeline BCI integration migration enforces zero-anon UOAMS RLS, snapshot immutability, customer_id alignment, and PIPE-006 defaults', () => {
  const bciSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261230_pipeline_business_case_intelligence_integration.sql'),
    'utf8'
  );

  // Customer alignment
  assert.match(bciSql, /ALTER TABLE public\.ve_projects[\s\S]*ADD COLUMN IF NOT EXISTS customer_id TEXT/i);
  assert.match(bciSql, /idx_ve_projects_org_customer_id/i);
  assert.match(bciSql, /idx_pipe_opps_org_customer_id/i);

  // New tables & pipeline_assessments provenance columns
  assert.match(bciSql, /CREATE TABLE IF NOT EXISTS public\.pipeline_business_case_integrations/i);
  assert.match(bciSql, /CREATE TABLE IF NOT EXISTS public\.pipeline_business_case_snapshots/i);
  assert.match(bciSql, /ADD COLUMN IF NOT EXISTS reasoning_mode TEXT NOT NULL DEFAULT 'standard'/i);
  assert.match(bciSql, /ADD COLUMN IF NOT EXISTS business_case_used BOOLEAN NOT NULL DEFAULT false/i);
  assert.match(bciSql, /ADD COLUMN IF NOT EXISTS business_case_snapshot_id UUID/i);

  // Immutability trigger on historical snapshots
  assert.match(bciSql, /CREATE OR REPLACE FUNCTION public\.prevent_pipeline_bci_snapshot_mutation/i);
  assert.match(bciSql, /BEFORE UPDATE ON public\.pipeline_business_case_snapshots/i);

  // Strict zero-anon grants and UOAMS RLS (no permissive USING (true))
  assert.match(bciSql, /REVOKE ALL ON TABLE public\.pipeline_business_case_integrations FROM PUBLIC, anon/i);
  assert.match(bciSql, /REVOKE ALL ON TABLE public\.pipeline_business_case_snapshots FROM PUBLIC, anon/i);
  assert.match(bciSql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.pipeline_business_case_integrations TO authenticated, service_role/i);
  assert.match(bciSql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.pipeline_business_case_snapshots TO authenticated, service_role/i);
  assert.match(bciSql, /ALTER TABLE public\.pipeline_business_case_integrations ENABLE ROW LEVEL SECURITY/i);
  assert.match(bciSql, /ALTER TABLE public\.pipeline_business_case_snapshots ENABLE ROW LEVEL SECURITY/i);
  assert.match(bciSql, /USING \(public\.uoam_can_access_pipeline\(pipeline_id, 'view'\)\)/i);
  assert.match(bciSql, /USING \(public\.uoam_can_access_pipeline\(pipeline_id, 'edit'\)\)/i);
  assert.match(bciSql, /FOR INSERT TO authenticated[\s\S]*WITH CHECK \(public\.uoam_can_access_pipeline\(pipeline_id, 'edit'\)\)/i);
  assert.equal(/CREATE POLICY "UOAM mutate pipeline_business_case_snapshots"[\s\S]*FOR ALL/i.test(bciSql), false);
  assert.equal(/USING\s*\(\s*true\s*\)/i.test(bciSql), false);

  // PIPE-006 EFME seed and RevOS Console dynamic matrix counts
  assert.match(bciSql, /'PIPE-006'[\s\S]*'pipe\.business_case_intelligence'/i);
  assert.match(bciSql, /\('free_user',\s*'PIPE-006',\s*false\)/i);
  assert.match(bciSql, /\('paid_user',\s*'PIPE-006',\s*true\)/i);

  const matrixMgrSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/FeatureAccessMatrixManager.tsx'),
    'utf8'
  );
  assert.equal(matrixMgrSrc.includes('All Features (30)'), false);
  assert.equal(matrixMgrSrc.includes('all 210 matrix cells'), false);
  assert.match(matrixMgrSrc, /CANONICAL_FEATURE_CATALOG\.length/);
});

test('PIPE-006 stays synchronized across frontend and Edge Functions and honors live role_feature_matrix and user_entitlements overrides in pipeline-assessment', async () => {
  // 1. Cross-file canonical parity for PIPE-006
  for (const relPath of [
    'src/apps/revos/services/authAdminService.ts',
    'supabase/functions/revos-auth-admin/index.ts',
    'supabase/functions/pipeline-assessment/index.ts',
    'supabase/functions/gtmos-api/index.ts',
    'supabase/functions/lead-qualification/index.ts'
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.match(src, /'PIPE-006'[\s\S]{0,80}'pipe\.business_case_intelligence'/, `Missing PIPE-006 catalog entry in ${relPath}`);
    assert.match(src, /'PIPE-005': false,\s*'PIPE-006': false/, `Expected free_user PIPE-006 false in ${relPath}`);
    assert.match(src, /'PIPE-005': false,\s*'PIPE-006': true/, `Expected paid_user PIPE-006 true in ${relPath}`);
  }

  // 2. Live enforcement & override verification in pipeline-assessment Edge Function
  const orgId = '11111111-1111-4111-8111-111111111111';
  const uFree = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  const uPaid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

  const harness = createMatrixHarness('supabase/functions/pipeline-assessment/index.ts', {
    authUsers: {
      'hdr.payload.free': { id: uFree, email: 'free@efme.test' },
      'hdr.payload.paid': { id: uPaid, email: 'paid@efme.test' }
    },
    db: {
      organizations: [{ id: orgId, status: 'active', org_type: 'Enterprise' }],
      organization_subscriptions: [{ organization_id: orgId, status: 'active', org_ai_credit_pool: 1000, org_ai_credits_used: 0 }],
      organization_engine_entitlements: [{ organization_id: orgId, engine_key: 'pipeline_assessment', is_enabled: true }],
      organization_memberships: [
        { id: 'm-free', organization_id: orgId, user_id: uFree, status: 'active', membership_role: 'member' },
        { id: 'm-paid', organization_id: orgId, user_id: uPaid, status: 'active', membership_role: 'member' }
      ],
      membership_license_allocations: [
        { organization_id: orgId, membership_id: 'm-free', status: 'active' },
        { organization_id: orgId, membership_id: 'm-paid', status: 'active' }
      ],
      organization_roles: [{ id: 'role-mem', role_key: 'member' }],
      membership_role_assignments: [
        { organization_id: orgId, membership_id: 'm-free', role_id: 'role-mem' },
        { organization_id: orgId, membership_id: 'm-paid', role_id: 'role-mem' }
      ],
      revos_profiles: [
        { id: uFree, role: 'free_user', is_active: true, account_status: 'active', org_id: orgId, organization_type: 'Enterprise' },
        { id: uPaid, role: 'paid_user', is_active: true, account_status: 'active', org_id: orgId, organization_type: 'Enterprise' }
      ],
      pipeline_opportunities: [
        { id: 'opp-free', pipeline_id: 'PIPE-FREE', org_id: orgId, owner_membership_id: 'm-free', created_by: uFree, customer_id: 'CUST-1', customer_name: 'Acme' },
        { id: 'opp-paid', pipeline_id: 'PIPE-PAID', org_id: orgId, owner_membership_id: 'm-paid', created_by: uPaid, customer_id: 'CUST-1', customer_name: 'Acme' }
      ]
    }
  });

  // Default matrix: free_user blocked (403), paid_user allowed (200)
  const freeDefault = await harness.invoke({ action: 'list-eligible-business-cases', pipeline_id: 'PIPE-FREE', organization_id: orgId }, 'hdr.payload.free');
  assert.equal(freeDefault.status, 403);
  const paidDefault = await harness.invoke({ action: 'list-eligible-business-cases', pipeline_id: 'PIPE-PAID', organization_id: orgId }, 'hdr.payload.paid');
  assert.equal(paidDefault.status, 200);

  // Live role_feature_matrix override: disable PIPE-006 for paid_user -> immediately 403
  harness.db.role_feature_matrix.push({ role: 'paid_user', feature_id: 'PIPE-006', is_enabled: false });
  const paidRevoked = await harness.invoke({ action: 'list-eligible-business-cases', pipeline_id: 'PIPE-PAID', organization_id: orgId }, 'hdr.payload.paid');
  assert.equal(paidRevoked.status, 403);

  // Live user_entitlements override: enable PIPE-006 for free_user -> immediately 200
  harness.db.user_entitlements.push({ user_id: uFree, feature_key: 'pipe.business_case_intelligence', is_enabled: true });
  const freeGranted = await harness.invoke({ action: 'list-eligible-business-cases', pipeline_id: 'PIPE-FREE', organization_id: orgId }, 'hdr.payload.free');
  assert.equal(freeGranted.status, 200);
});



