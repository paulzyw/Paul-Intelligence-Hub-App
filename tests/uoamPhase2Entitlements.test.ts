import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

type Row = Record<string, any>;

const PHASE2_SQL_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261211_uoam_phase2_entitlements_quotas.sql'
);

function createPhase2EdgeHarness(
  edgeFileRelPath: string,
  options: {
    db?: Record<string, Row[]>;
    authUsers?: Record<string, { id: string; email: string; user_metadata?: Record<string, any> }>;
    geminiImpl?: (params: any) => Promise<any>;
    extraEnv?: Record<string, string>;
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
    organization_roles: [
      { id: 'role-org-owner', organization_id: null, role_key: 'org_owner', is_system_role: true },
      { id: 'role-org-admin', organization_id: null, role_key: 'org_admin', is_system_role: true },
      { id: 'role-dept-admin', organization_id: null, role_key: 'dept_admin', is_system_role: true },
      { id: 'role-manager', organization_id: null, role_key: 'manager', is_system_role: true },
      { id: 'role-member', organization_id: null, role_key: 'member', is_system_role: true }
    ],
    organization_role_permissions: [],
    membership_role_assignments: [],
    membership_reporting_closure: [],
    organization_audit_events: [],
    platform_entitlement_settings: [
      {
        setting_key: 'global_defaults',
        default_expiration_retention_days: 7,
        enterprise_custom_retention_enabled: true,
        default_personal_rpm_limit: 5,
        default_personal_rpd_limit: 20,
        updated_at: new Date().toISOString()
      }
    ],
    ai_credit_definitions: [],
    role_permissions: [],
    user_entitlements: [],
    revos_auth_audit_logs: [],
    revos_gtmos_strategies: [],
    mql_campaigns: [],
    mql_leads: [],
    opportunities: [],
    pipeline_opportunities: [],
    pipeline_evidence: [],
    ri_analysis_runs: [],
    gemini_usage_logs: [],
    gemini_usage_buckets: [],
    organization_gemini_usage_buckets: [],
    ...(options.db || {})
  };

  let geminiCalls = 0;
  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: any = null;
    let onConflictCols: string[] = ['id'];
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
        const savedList: Row[] = [];
        for (const item of list) {
          const existingIdx = rows.findIndex((existing) =>
            onConflictCols.every((col) => existing[col] !== undefined && existing[col] === item[col])
          );
          if (existingIdx >= 0) {
            rows[existingIdx] = { ...rows[existingIdx], ...item };
            savedList.push(rows[existingIdx]);
          } else {
            rows.push(item);
            savedList.push(item);
          }
        }
        return singleMode
          ? { data: savedList[0] || null, error: null }
          : { data: savedList, error: null };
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
      const matched = rows.filter((r) => filters.every((f) => f(r)));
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
      is: (col: string, val: any) => {
        filters.push((r) => (r[col] ?? null) === val);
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
      lt: (col: string, val: any) => {
        filters.push((r) => r[col] < val);
        return builder;
      },
      gt: (col: string, val: any) => {
        filters.push((r) => r[col] > val);
        return builder;
      },
      order: () => builder,
      limit: () => builder,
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
              user_metadata: u.user_metadata || {},
              email_confirmed_at: new Date().toISOString(),
              created_at: new Date().toISOString()
            }))
          },
          error: null
        }),
        createUser: async (params: any) => {
          const newUser = {
            id: crypto.randomUUID(),
            email: params.email,
            user_metadata: params.user_metadata || {},
            email_confirmed_at: params.email_confirm ? new Date().toISOString() : null,
            created_at: new Date().toISOString()
          };
          return { data: { user: newUser }, error: null };
        },
        inviteUserByEmail: async (email: string, opts: any) => ({
          data: {
            user: {
              id: crypto.randomUUID(),
              email,
              user_metadata: opts?.data || {},
              email_confirmed_at: null,
              created_at: new Date().toISOString()
            }
          },
          error: null
        }),
        updateUserById: async (userId: string) => ({ data: { user: { id: userId } }, error: null }),
        deleteUser: async () => ({ data: {}, error: null })
      }
    }
  };

  const envMap: Record<string, string> = {
    SUPABASE_URL: 'https://test-project.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    GEMINI_API_KEY: 'test-gemini-key',
    ...(options.extraEnv || {})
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
              geminiCalls += 1;
              if (options.geminiImpl) return options.geminiImpl(params);
              return {
                text: '{}',
                usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 }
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
    console,
    fetch: async () => new Response('{}', { status: 200 }),
    setTimeout,
    clearTimeout,
    crypto,
    process
  });

  vm.runInContext(transformed.code, context);
  assert.ok(capturedHandler, `Expected Edge handler in ${edgeFileRelPath}`);

  return {
    db,
    getGeminiCalls: () => geminiCalls,
    invoke: async (body: any, token?: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const req = new Request('https://edge.local/fn', {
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

test('Phase 2 SQL migration enforces org-pooled metering, global AI credit RLS, license capacity trigger, and overloaded RPC cleanup', () => {
  const sql = fs.readFileSync(PHASE2_SQL_PATH, 'utf8');

  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.organization_gemini_usage_buckets/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.organization_gemini_usage_buckets FROM anon/);
  assert.match(sql, /ALTER TABLE public\.organization_gemini_usage_buckets ENABLE ROW LEVEL SECURITY/);

  assert.match(sql, /is_platform_global BOOLEAN NOT NULL DEFAULT true/);
  assert.match(sql, /Platform admins manage ai_credit_definitions/);
  assert.match(sql, /'super_admin', 'revos_admin'/);

  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.compute_gemini_ai_credits\(/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.enforce_membership_license_capacity\(\)/);
  assert.match(sql, /CREATE TRIGGER trg_enforce_membership_license_capacity/);

  assert.match(
    sql,
    /DROP FUNCTION IF EXISTS public\.record_gemini_usage\(\s*UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, INTEGER/
  );
  assert.match(sql, /DROP FUNCTION IF EXISTS public\.check_gemini_quota_access\(UUID\)/);
  assert.match(sql, /DROP FUNCTION IF EXISTS public\.verify_revos_authorization\(UUID, TEXT\)/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.verify_revos_authorization\([\s\S]*p_organization_id UUID DEFAULT NULL/);
});

test('revos-auth-admin isolates platform config, retention, and global AI credit definitions strictly to RevOS/Super Admin', async () => {
  const ADMIN_JWT = 'hdr.admin.sig';
  const USER_JWT = 'hdr.user.sig';
  const adminId = '00000000-0000-4000-8000-000000000101';
  const userId = '00000000-0000-4000-8000-000000000102';
  const entOrgId = '11111111-1111-4111-8111-111111111101';

  const h = createPhase2EdgeHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      [ADMIN_JWT]: { id: adminId, email: 'platform.admin@revos.io' },
      [USER_JWT]: { id: userId, email: 'member@acme.io' }
    },
    db: {
      profiles: [
        { id: adminId, email: 'platform.admin@revos.io', role: 'super_admin', created_at: new Date().toISOString() },
        { id: userId, email: 'member@acme.io', role: 'enterprise_user', created_at: new Date().toISOString() }
      ],
      revos_profiles: [
        {
          id: adminId,
          role: 'super_admin',
          is_active: true,
          account_status: 'active',
          organization_type: 'Enterprise',
          org_id: null
        },
        {
          id: userId,
          role: 'enterprise_user',
          is_active: true,
          account_status: 'active',
          organization_type: 'Enterprise',
          org_id: entOrgId
        }
      ],
      organizations: [
        {
          id: entOrgId,
          name: 'Acme Enterprise',
          org_type: 'Enterprise',
          status: 'active',
          retention_days: 7
        }
      ]
    }
  });

  // Non-platform user blocked from platform entitlement configuration and Enterprise provisioning
  for (const blockedAction of [
    { action: 'get-platform-entitlement-config' },
    { action: 'update-platform-entitlement-settings', default_expiration_retention_days: 14 },
    {
      action: 'upsert-ai-credit-definition',
      ai_model: 'gemini-3.1-flash-lite',
      input_token_price_per_million: 0.1,
      output_token_price_per_million: 0.4,
      credit_input_tokens: 1000,
      credit_output_tokens: 500
    },
    { action: 'create-enterprise-organization', name: 'Shadow Corp', admin_email: 'x@shadow.io', admin_password: 'Password1!' },
    { action: 'update-organization-entitlements', organization_id: entOrgId, purchased_licenses: 500 }
  ]) {
    const res = await h.invoke(blockedAction, USER_JWT);
    assert.equal(res.status, 403, `Expected 403 for non-admin calling ${blockedAction.action}`);
  }

  // Platform admin updates global 7-day configurable retention & upserts global AI credit definition
  const updSettings = await h.invoke(
    {
      action: 'update-platform-entitlement-settings',
      default_expiration_retention_days: 14,
      enterprise_custom_retention_enabled: true,
      default_personal_rpm_limit: 8,
      default_personal_rpd_limit: 50
    },
    ADMIN_JWT
  );
  assert.equal(updSettings.status, 200);
  assert.equal(updSettings.data.settings.default_expiration_retention_days, 14);

  const upsertDef = await h.invoke(
    {
      action: 'upsert-ai-credit-definition',
      ai_model: 'gemini-3.1-flash-lite',
      input_token_price_per_million: 0.15,
      output_token_price_per_million: 0.6,
      credit_input_tokens: 1000,
      credit_output_tokens: 250
    },
    ADMIN_JWT
  );
  assert.equal(upsertDef.status, 200);
  assert.equal(upsertDef.data.definition.is_platform_global, true);

  // Platform admin creates an Enterprise org with pooled AI limits, purchased seats, and initial admin
  const createEnt = await h.invoke(
    {
      action: 'create-enterprise-organization',
      name: 'Global Corp',
      admin_email: 'owner@globalcorp.io',
      admin_full_name: 'Global Owner',
      admin_password: 'Password123!',
      purchased_licenses: 10,
      retention_days: 30,
      org_rpm_limit: 120,
      org_rpd_limit: 20000,
      org_ai_credit_pool: 15000,
      engine_entitlements: {
        gtmos: true,
        lead_qualification: true,
        pipeline_assessment: false,
        revenue_intelligence: true
      }
    },
    ADMIN_JWT
  );
  assert.equal(createEnt.status, 200);
  assert.equal(createEnt.data.status, 'created');
  assert.equal(createEnt.data.organization.org_type, 'Enterprise');
  assert.equal(createEnt.data.organization.retention_days, 30);

  const createdOrgId = createEnt.data.organization.id;
  const sub = h.db.organization_subscriptions.find((s) => s.organization_id === createdOrgId);
  assert.equal(sub?.purchased_licenses, 10);
  assert.equal(sub?.org_ai_credit_pool, 15000);

  const pipeEnt = h.db.organization_engine_entitlements.find(
    (e) => e.organization_id === createdOrgId && e.engine_key === 'pipeline_assessment'
  );
  assert.equal(pipeEnt?.is_enabled, false);
});

test('Enterprise seat license pool enforcement, Personal org restriction, and verify-access engine/license gating work end-to-end', async () => {
  const OWNER_JWT = 'hdr.owner.sig';
  const MEMBER1_JWT = 'hdr.mem1.sig';
  const PERSONAL_JWT = 'hdr.pers.sig';

  const ownerId = '00000000-0000-4000-8000-000000000201';
  const mem1Id = '00000000-0000-4000-8000-000000000202';
  const mem2Id = '00000000-0000-4000-8000-000000000203';
  const personalUserId = '00000000-0000-4000-8000-000000000204';

  const entOrgId = '22222222-2222-4222-8222-222222222201';
  const personalOrgId = '22222222-2222-4222-8222-222222222202';
  const ownerMemId = '33333333-3333-4333-8333-333333333201';
  const mem1MemId = '33333333-3333-4333-8333-333333333202';
  const mem2MemId = '33333333-3333-4333-8333-333333333203';

  const h = createPhase2EdgeHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      [OWNER_JWT]: { id: ownerId, email: 'owner@acme.io' },
      [MEMBER1_JWT]: { id: mem1Id, email: 'rep1@acme.io' },
      [PERSONAL_JWT]: { id: personalUserId, email: 'solo@free.io' }
    },
    db: {
      profiles: [
        { id: ownerId, email: 'owner@acme.io', role: 'enterprise_user', created_at: new Date().toISOString() },
        { id: mem1Id, email: 'rep1@acme.io', role: 'enterprise_user', created_at: new Date().toISOString() },
        { id: personalUserId, email: 'solo@free.io', role: 'free_user', created_at: new Date().toISOString() }
      ],
      revos_profiles: [
        { id: ownerId, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise', org_id: entOrgId },
        { id: mem1Id, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise', org_id: entOrgId },
        { id: personalUserId, role: 'free_user', is_active: true, account_status: 'active', organization_type: 'Personal', org_id: personalOrgId }
      ],
      organizations: [
        { id: entOrgId, name: 'Acme Enterprise', org_type: 'Enterprise', status: 'active', retention_days: 7, owner_user_id: ownerId },
        { id: personalOrgId, name: 'Solo Personal', org_type: 'Personal', status: 'active', retention_days: 7, owner_user_id: personalUserId }
      ],
      organization_memberships: [
        { id: ownerMemId, organization_id: entOrgId, user_id: ownerId, membership_role: 'owner', status: 'active' },
        { id: mem1MemId, organization_id: entOrgId, user_id: mem1Id, membership_role: 'member', status: 'active' },
        { id: mem2MemId, organization_id: entOrgId, user_id: mem2Id, membership_role: 'member', status: 'active' },
        { id: '33333333-3333-4333-8333-333333333204', organization_id: personalOrgId, user_id: personalUserId, membership_role: 'owner', status: 'active' }
      ],
      organization_subscriptions: [
        {
          id: 'sub-ent-1',
          organization_id: entOrgId,
          plan_code: 'enterprise_standard',
          plan_name: 'Enterprise Standard',
          status: 'active',
          purchased_licenses: 2,
          retention_days: 7,
          org_rpm_limit: 60,
          org_rpd_limit: 5000,
          org_ai_credit_pool: 1000,
          org_ai_credits_used: 0
        }
      ],
      organization_engine_entitlements: [
        { id: 'eng-1', organization_id: entOrgId, engine_key: 'gtmos', is_enabled: true },
        { id: 'eng-2', organization_id: entOrgId, engine_key: 'lead_qualification', is_enabled: false }
      ],
      membership_license_allocations: [
        { id: 'lic-owner', organization_id: entOrgId, membership_id: ownerMemId, license_type: 'revos_seat', status: 'active' }
      ]
    }
  });

  // Personal org cannot configure per-seat license allocations
  const personalAlloc = await h.invoke(
    {
      action: 'allocate-member-license',
      organization_id: personalOrgId,
      membership_id: '33333333-3333-4333-8333-333333333204'
    },
    PERSONAL_JWT
  );
  assert.equal(personalAlloc.status, 403);
  assert.equal(personalAlloc.data.code, 'PERSONAL_ORG_NO_SEAT_ALLOCATION');

  // Unlicensed Enterprise member blocked by verify-access
  const unlicVerify = await h.invoke({ action: 'verify-access', feature_key: 'gtmos' }, MEMBER1_JWT);
  assert.equal(unlicVerify.status, 403);
  assert.equal(unlicVerify.data.code, 'LICENSE_REQUIRED');

  // Owner allocates 2nd of 2 purchased seats to mem1 -> succeeds
  const alloc1 = await h.invoke(
    { action: 'allocate-member-license', organization_id: entOrgId, membership_id: mem1MemId },
    OWNER_JWT
  );
  assert.equal(alloc1.status, 200);
  assert.equal(alloc1.data.status, 'allocated');

  // Allocating a 3rd seat fails with 409 LICENSE_LIMIT_REACHED
  const alloc2 = await h.invoke(
    { action: 'allocate-member-license', organization_id: entOrgId, membership_id: mem2MemId },
    OWNER_JWT
  );
  assert.equal(alloc2.status, 409);
  assert.equal(alloc2.data.code, 'LICENSE_LIMIT_REACHED');

  // Cross-org member cannot allocate licenses
  const crossOrgAlloc = await h.invoke(
    { action: 'allocate-member-license', organization_id: entOrgId, membership_id: mem2MemId },
    PERSONAL_JWT
  );
  assert.equal(crossOrgAlloc.status, 403);

  // Licensed member passes GTMOS verify-access, but is blocked on disabled lead_qualification engine
  const okVerify = await h.invoke({ action: 'verify-access', feature_key: 'gtmos' }, MEMBER1_JWT);
  assert.equal(okVerify.status, 200);
  assert.equal(okVerify.data.authorized, true);

  const disabledEngineVerify = await h.invoke(
    { action: 'verify-access', feature_key: 'lead_qualification' },
    MEMBER1_JWT
  );
  assert.equal(disabledEngineVerify.status, 403);
  assert.equal(disabledEngineVerify.data.code, 'ENGINE_ENTITLEMENT_DENIED');

  // Revoking mem1 license blocks mem1 immediately
  const revokeRes = await h.invoke(
    { action: 'revoke-member-license', organization_id: entOrgId, membership_id: mem1MemId },
    OWNER_JWT
  );
  assert.equal(revokeRes.status, 200);
  const afterRevokeVerify = await h.invoke({ action: 'verify-access', feature_key: 'gtmos' }, MEMBER1_JWT);
  assert.equal(afterRevokeVerify.status, 403);
  assert.equal(afterRevokeVerify.data.code, 'LICENSE_REQUIRED');
});

test('All 4 engine Edge Functions reject disabled org engine entitlements, missing seat licenses, and exhausted org AI pools before calling Gemini', async () => {
  const USER_JWT = 'hdr.rep.sig';
  const userId = '00000000-0000-4000-8000-000000000301';
  const orgId = '44444444-4444-4444-8444-444444444301';
  const memId = '55555555-5555-4555-8555-555555555301';
  const oppId = '66666666-6666-4666-8666-666666666301';
  const pipeUuid = '77777777-7777-4777-8777-777777777301';

  const baseDb = (opts: {
    engineKey: string;
    engineEnabled: boolean;
    hasActiveLicense: boolean;
    creditPoolExhausted?: boolean;
  }): Record<string, Row[]> => ({
    profiles: [{ id: userId, email: 'rep@ent.io', role: 'enterprise_user', created_at: new Date().toISOString() }],
    revos_profiles: [
      {
        id: userId,
        role: 'enterprise_user',
        is_active: true,
        account_status: 'active',
        organization_type: 'Enterprise',
        org_id: orgId,
        rpm_limit: 50,
        rpd_limit: 500
      }
    ],
    organizations: [{ id: orgId, name: 'Ent Org', org_type: 'Enterprise', status: 'active', retention_days: 7 }],
    organization_memberships: [{ id: memId, organization_id: orgId, user_id: userId, membership_role: 'member', status: 'active' }],
    organization_subscriptions: [
      {
        id: 'sub-1',
        organization_id: orgId,
        status: 'active',
        purchased_licenses: 5,
        org_rpm_limit: 50,
        org_rpd_limit: 500,
        org_ai_credit_pool: 100,
        org_ai_credits_used: opts.creditPoolExhausted ? 100 : 10
      }
    ],
    organization_engine_entitlements: [
      { id: 'eng-row', organization_id: orgId, engine_key: opts.engineKey, is_enabled: opts.engineEnabled }
    ],
    membership_license_allocations: [
      {
        id: 'lic-1',
        organization_id: orgId,
        membership_id: memId,
        license_type: 'revos_seat',
        status: opts.hasActiveLicense ? 'active' : 'revoked'
      }
    ],
    opportunities: [
      { id: oppId, created_by: userId, org_id: orgId, company_name: 'Target Co', opportunity_name: 'Deal 1' }
    ],
    pipeline_opportunities: [
      {
        id: pipeUuid,
        pipeline_id: 'PIPE-001',
        opportunity_id: oppId,
        created_by: userId,
        org_id: orgId,
        customer_name: 'Target Co'
      }
    ],
    pipeline_evidence: [
      {
        id: 'ev-1',
        pipeline_id: 'PIPE-001',
        evidence_object_id: 'A1_PROBLEM_URGENCY',
        evidence_statement: 'Confirmed board priority',
        customer_confirmed: true
      }
    ],
    mql_leads: [
      { id: 'mql-1', created_by: userId, org_id: orgId, company_name: 'Lead Co', status: 'Qualified' }
    ],
    sql_assessments: [
      {
        id: 'sql-1',
        opportunity_id: oppId,
        created_by: userId,
        org_id: orgId,
        opportunities: { id: oppId, created_by: userId, org_id: orgId, company_name: 'Target Co', opportunity_name: 'Deal 1' }
      }
    ],
    sql_evidence_records: [
      { id: 'sql-ev-1', assessment_id: 'sql-1', evidence_object_id: 'bp_1', content: 'Verified urgency' }
    ]
  });

  const engineCases = [
    {
      path: 'supabase/functions/gtmos-api/index.ts',
      engineKey: 'gtmos',
      body: {
        action: 'enrich',
        organization_id: orgId,
        onboardingData: { companyName: 'Ent Org' }
      }
    },
    {
      path: 'supabase/functions/lead-qualification/index.ts',
      engineKey: 'lead_qualification',
      body: {
        action: 'execute-sql-reasoning',
        organization_id: orgId,
        opportunity_id: oppId,
        assessment_id: 'sql-1'
      }
    },
    {
      path: 'supabase/functions/pipeline-assessment/index.ts',
      engineKey: 'pipeline_assessment',
      body: {
        action: 'validate-evidence',
        organization_id: orgId,
        pipeline_id: 'PIPE-001'
      }
    },
    {
      path: 'supabase/functions/revenue-intelligence/index.ts',
      engineKey: 'revenue_intelligence',
      body: {
        action: 'run_analysis',
        organization_id: orgId,
        client_context: {
          mqlLeads: [{ id: 'mql-1', company_name: 'Lead Co', status: 'Qualified' }],
          pipelineOpportunities: [{ id: pipeUuid, pipeline_id: 'PIPE-001', customer_name: 'Target Co' }]
        }
      }
    }
  ];

  for (const ec of engineCases) {
    // 1. Disabled engine entitlement => 403, Gemini never called
    const disabledHarness = createPhase2EdgeHarness(ec.path, {
      authUsers: { [USER_JWT]: { id: userId, email: 'rep@ent.io' } },
      db: baseDb({ engineKey: ec.engineKey, engineEnabled: false, hasActiveLicense: true })
    });
    const rDisabled = await disabledHarness.invoke(ec.body, USER_JWT);
    assert.equal(rDisabled.status, 403, `Expected 403 when ${ec.engineKey} is disabled`);
    assert.equal(disabledHarness.getGeminiCalls(), 0, `${ec.path} must not invoke Gemini when engine is disabled`);

    // 2. Revoked Enterprise seat license => 403, Gemini never called
    const noLicHarness = createPhase2EdgeHarness(ec.path, {
      authUsers: { [USER_JWT]: { id: userId, email: 'rep@ent.io' } },
      db: baseDb({ engineKey: ec.engineKey, engineEnabled: true, hasActiveLicense: false })
    });
    const rNoLic = await noLicHarness.invoke(ec.body, USER_JWT);
    assert.equal(rNoLic.status, 403, `Expected 403 when seat license is revoked on ${ec.engineKey}`);
    assert.equal(noLicHarness.getGeminiCalls(), 0, `${ec.path} must not invoke Gemini when seat license is revoked`);

    // 3. Exhausted Enterprise org_ai_credit_pool => 429 QUOTA_EXCEEDED, Gemini never called
    const quotaHarness = createPhase2EdgeHarness(ec.path, {
      authUsers: { [USER_JWT]: { id: userId, email: 'rep@ent.io' } },
      db: baseDb({
        engineKey: ec.engineKey,
        engineEnabled: true,
        hasActiveLicense: true,
        creditPoolExhausted: true
      })
    });
    const rQuota = await quotaHarness.invoke(ec.body, USER_JWT);
    assert.equal(rQuota.status, 429, `Expected 429 when org AI credit pool exhausted on ${ec.engineKey}`);
    assert.equal(quotaHarness.getGeminiCalls(), 0, `${ec.path} must not invoke Gemini when org AI pool is exhausted`);
  }
});

test('Monthly AI credit formula, PST calendar reset, valid_days, and entitlement quantities work end-to-end', async () => {
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261215_monthly_ai_credits_and_entitlement_quantities.sql'),
    'utf8'
  );
  assert.match(migrationSql, /input_token_per_month/i);
  assert.match(migrationSql, /output_token_per_month/i);
  assert.match(migrationSql, /gtmos_campaigns_quantity/i);
  assert.match(migrationSql, /leads_quantity/i);
  assert.match(migrationSql, /pipeline_opportunities_quantity/i);
  assert.match(migrationSql, /ve_business_case_quantity/i);
  assert.match(migrationSql, /gtmos_campaigns_quantity_used/i);
  assert.match(migrationSql, /leads_quantity_used/i);
  assert.match(migrationSql, /pipeline_opportunities_quantity_used/i);
  assert.match(migrationSql, /ve_business_case_quantity_used/i);
  assert.match(migrationSql, /refresh_revos_engine_quantities_used/i);
  assert.match(migrationSql, /revos\.internal_sync/i);
  assert.match(migrationSql, /session_user IN \('postgres', 'supabase_admin'\)/i);
  assert.match(migrationSql, /valid_days/i);
  assert.match(migrationSql, /reset_monthly_org_ai_credits/i);
  assert.match(migrationSql, /America\/Los_Angeles/i);

  const SUPER_JWT = 'hdr.payload.superadmin2';
  const adminId = 'admin-monthly-1';
  const entOrgId = 'org-ent-monthly';
  const persOrgId = 'org-pers-monthly';
  const entUserId = 'user-ent-monthly';
  const persUserId = 'user-pers-monthly';

  const ptMonth = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit'
  }).format(new Date());

  const harness = createPhase2EdgeHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      [SUPER_JWT]: { id: adminId, email: 'super@revos.io' }
    },
    db: {
      profiles: [
        { id: adminId, email: 'super@revos.io', role: 'super_admin', full_name: 'Super Admin', created_at: '2026-12-01T12:00:00Z' },
        { id: entUserId, email: 'ent@corp.io', role: 'enterprise_user', full_name: 'Ent Admin', created_at: '2026-12-01T12:00:00Z' },
        { id: persUserId, email: 'pers@user.io', role: 'paid_user', full_name: 'Personal User', created_at: '2026-12-01T12:00:00Z' }
      ],
      revos_profiles: [
        { id: adminId, role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
        {
          id: entUserId,
          org_id: entOrgId,
          role: 'enterprise_user',
          is_active: true,
          account_status: 'active',
          organization_type: 'Enterprise',
          expiration_date: '2026-12-31',
          created_at: '2026-12-01T12:00:00Z'
        },
        {
          id: persUserId,
          org_id: persOrgId,
          role: 'paid_user',
          is_active: true,
          account_status: 'active',
          organization_type: 'Personal',
          ai_credit_monthly_limit: 250,
          expiration_date: '2026-12-11',
          created_at: '2026-12-01T12:00:00Z'
        }
      ],
      organizations: [
        { id: entOrgId, name: 'Corp Ent', org_type: 'Enterprise', status: 'active', retention_days: 30, created_at: '2026-12-01T12:00:00Z' },
        { id: persOrgId, name: 'Personal WS', org_type: 'Personal', status: 'active', retention_days: 7, created_at: '2026-12-01T12:00:00Z' }
      ],
      organization_subscriptions: [
        {
          organization_id: entOrgId,
          org_ai_credit_pool: 5000,
          input_token_per_month: 2_000_000,
          output_token_per_month: 1_000_000,
          ai_credit_reset_month: ptMonth,
          gtmos_campaigns_quantity: 20,
          leads_quantity: 200,
          pipeline_opportunities_quantity: 80,
          ve_business_case_quantity: 15,
          retention_days: 30
        },
        {
          organization_id: persOrgId,
          org_ai_credit_pool: 250,
          input_token_per_month: 999_999,
          output_token_per_month: 999_999,
          ai_credit_reset_month: '2020-01', // Stale month -> must auto-reset to 0
          org_ai_credits_used: 42
        }
      ],
      ai_credit_definitions: [
        {
          id: 'def-1',
          ai_model: 'gemini-3.1-flash-lite',
          input_token_price_per_million: 0.25,
          output_token_price_per_million: 1.5,
          one_unit_credit_equivalent: 0.01,
          updated_at: '2026-12-01T00:00:00Z'
        }
      ]
    }
  });

  const listRes = await harness.invoke({ action: 'list-identities' }, SUPER_JWT);
  assert.equal(listRes.status, 200);
  const entRow = listRes.data.identities.find((i: any) => i.id === entUserId);
  const persRow = listRes.data.identities.find((i: any) => i.id === persUserId);

  // ((0.25 * 2,000,000 / 1,000,000) + (1.50 * 1,000,000 / 1,000,000)) / 0.01 = (0.5 + 1.5) / 0.01 = 200
  assert.equal(entRow.ai_credit_monthly_limit, 5000);
  assert.equal(entRow.ai_credits_consumed, 200);
  assert.equal(entRow.valid_days, 30);
  assert.equal(entRow.gtmos_campaigns_quantity, 20);
  assert.equal(entRow.leads_quantity, 200);
  assert.equal(entRow.pipeline_opportunities_quantity, 80);
  assert.equal(entRow.ve_business_case_quantity, 15);
  assert.equal(entRow.data_retention_days, 30);
  assert.equal(entRow.gtmos_campaigns_quantity_used, 0);
  assert.equal(entRow.leads_quantity_used, 0);
  assert.equal(entRow.pipeline_opportunities_quantity_used, 0);
  assert.equal(entRow.ve_business_case_quantity_used, 0);

  // Stale PST month auto-resets personal counters to 0
  assert.equal(persRow.input_token_per_month, 0);
  assert.equal(persRow.output_token_per_month, 0);
  assert.equal(persRow.ai_credits_consumed, 0);
  assert.equal(persRow.valid_days, 10);

  // Update entitlement quantities, AI Credit (Monthly), and Data Retention via update-identity
  const updRes = await harness.invoke(
    {
      action: 'update-identity',
      user_id: persUserId,
      full_name: 'Personal User Updated',
      role: 'paid_user',
      is_active: true,
      rpm_limit: 20,
      rpd_limit: 2000,
      ai_credit_monthly_limit: 500,
      gtmos_campaigns_quantity: 12,
      leads_quantity: 75,
      pipeline_opportunities_quantity: 40,
      ve_business_case_quantity: 18,
      data_retention_days: 14,
      organization_type: 'Personal',
      expiration_date: '2026-12-21'
    },
    SUPER_JWT
  );
  assert.equal(updRes.status, 200);

  const listAfter = await harness.invoke({ action: 'list-identities' }, SUPER_JWT);
  const persAfter = listAfter.data.identities.find((i: any) => i.id === persUserId);
  assert.equal(persAfter.ai_credit_monthly_limit, 500);
  assert.equal(persAfter.gtmos_campaigns_quantity, 12);
  assert.equal(persAfter.leads_quantity, 75);
  assert.equal(persAfter.pipeline_opportunities_quantity, 40);
  assert.equal(persAfter.ve_business_case_quantity, 18);
  assert.equal(persAfter.data_retention_days, 14);
  assert.equal(persAfter.valid_days, 20);
});

test('Real-used engine quantities accurately count GTM Strategy List, Lead Column, Active Deals only, and all VE Business Cases (active + archived)', async () => {
  const SUPER_JWT = 'hdr.payload.superadmin3';
  const adminId = 'admin-used-1';
  const entOrgId = 'org-ent-used';
  const entUserId = 'user-ent-used';

  const h = createPhase2EdgeHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      [SUPER_JWT]: { id: adminId, email: 'super@revos.io' }
    },
    db: {
      profiles: [
        { id: adminId, email: 'super@revos.io', role: 'super_admin', full_name: 'Super Admin' },
        { id: entUserId, email: 'owner@acme.io', role: 'enterprise_user', full_name: 'Acme Owner' }
      ],
      revos_profiles: [
        { id: adminId, role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
        { id: entUserId, org_id: entOrgId, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise' }
      ],
      organizations: [
        { id: entOrgId, name: 'Acme Used Co', org_type: 'Enterprise', status: 'active', retention_days: 30 }
      ],
      organization_subscriptions: [
        {
          organization_id: entOrgId,
          org_ai_credit_pool: 1000,
          gtmos_campaigns_quantity: 10,
          leads_quantity: 50,
          pipeline_opportunities_quantity: 25,
          ve_business_case_quantity: 10
        }
      ],
      revos_gtmos_strategies: [
        { id: 'gtm-1', org_id: entOrgId, creator_id: entUserId },
        { id: 'gtm-2', org_id: entOrgId, creator_id: entUserId },
        { id: 'gtm-3', org_id: entOrgId, creator_id: entUserId }
      ],
      mql_leads: [
        { id: 'lead-1', org_id: entOrgId, created_by: entUserId, status: 'MQL' },
        { id: 'lead-2', org_id: entOrgId, created_by: entUserId, status: 'SQL' },
        { id: 'lead-3', org_id: entOrgId, created_by: entUserId, status: 'Opportunity' },
        { id: 'lead-4', org_id: entOrgId, created_by: entUserId, status: 'Opportunity' }
      ],
      sql_opportunity_promotions: [
        { lead_id: 'lead-3', opportunity_id: 'opp-3' },
        { lead_id: 'lead-4', opportunity_id: 'opp-4' }
      ],
      opportunities: [
        { id: 'opp-3', org_id: entOrgId, created_by: entUserId, mql_reference_id: 'lead-3' },
        { id: 'opp-4', org_id: entOrgId, created_by: entUserId, mql_reference_id: 'lead-4' }
      ],
      pipeline_opportunities: [
        // Active inherited deal (counted = 1)
        {
          pipeline_id: 'PIPE-3',
          org_id: entOrgId,
          created_by: entUserId,
          opportunity_id: 'opp-3',
          lead_id: 'lead-3',
          pipeline_stage: 'Proposal',
          lifecycle_status: 'ACTIVE',
          created_at: '2026-12-01T10:00:00Z'
        },
        // Closed Won inherited deal (excluded from Active Deals!)
        {
          pipeline_id: 'PIPE-4',
          org_id: entOrgId,
          created_by: entUserId,
          opportunity_id: 'opp-4',
          lead_id: 'lead-4',
          pipeline_stage: 'Closed Won',
          lifecycle_status: 'CLOSED_WON',
          created_at: '2026-12-01T10:00:00Z'
        },
        // Active directly-created ready deal (counted = 2)
        {
          pipeline_id: 'PIPE_DIRECT_1',
          org_id: entOrgId,
          created_by: entUserId,
          source: 'Created',
          source_system: 'RevOS_Pipeline_Direct_Creation',
          pipeline_stage: 'Qualification',
          lifecycle_status: 'ACTIVE',
          created_at: '2026-12-02T10:00:00Z'
        },
        // Synthetic shadow row (excluded!)
        {
          pipeline_id: 'PIPE_SHADOW_1',
          org_id: entOrgId,
          created_by: entUserId,
          opportunity_id: 'PIPE_DIRECT_1',
          customer_name: 'Enterprise Customer',
          opportunity_name: 'Enterprise Customer Opportunity',
          source_system: 'RevOS_Opportunity_Qualification',
          pipeline_stage: 'Proposal',
          lifecycle_status: 'ACTIVE',
          created_at: '2026-12-02T10:05:00Z'
        }
      ],
      pipeline_opportunity_handover_details: [
        { pipeline_id: 'PIPE_DIRECT_1', summary_status: 'READY' }
      ],
      ve_business_cases: [
        { id: 've-bc-1', org_id: entOrgId, created_by: entUserId, business_case_status: 'draft' },
        { id: 've-bc-2', org_id: entOrgId, created_by: entUserId, business_case_status: 'archived' }
      ]
    }
  });

  const listRes = await h.invoke({ action: 'list-identities' }, SUPER_JWT);
  assert.equal(listRes.status, 200);
  const acmeRow = listRes.data.identities.find((i: any) => i.id === entUserId);
  assert.equal(acmeRow.gtmos_campaigns_quantity_used, 3);
  assert.equal(acmeRow.leads_quantity_used, 4);
  assert.equal(acmeRow.pipeline_opportunities_quantity_used, 2);
  assert.equal(acmeRow.ve_business_case_quantity_used, 2);

  const syncedSub = h.db.organization_subscriptions.find((s) => s.organization_id === entOrgId);
  assert.equal(syncedSub?.gtmos_campaigns_quantity_used, 3);
  assert.equal(syncedSub?.leads_quantity_used, 4);
  assert.equal(syncedSub?.pipeline_opportunities_quantity_used, 2);
  assert.equal(syncedSub?.ve_business_case_quantity_used, 2);
});

test('Migration 20261216_remove_in_out_tpm.sql drops IN-TPM/OUT-TPM fields cleanly and RevOSConsole removes both table columns', () => {
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261216_remove_in_out_tpm.sql'),
    'utf8'
  );
  assert.match(migrationSql, /DROP COLUMN IF EXISTS in_tpm_limit/);
  assert.match(migrationSql, /DROP COLUMN IF EXISTS out_tpm_limit/);
  assert.match(migrationSql, /DROP COLUMN IF EXISTS org_in_tpm_limit/);
  assert.match(migrationSql, /DROP COLUMN IF EXISTS org_out_tpm_limit/);
  assert.match(migrationSql, /DROP COLUMN IF EXISTS default_personal_in_tpm_limit/);
  assert.match(migrationSql, /DROP COLUMN IF EXISTS default_personal_out_tpm_limit/);
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.prevent_client_privilege_escalation/);
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.handle_new_user/);
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.check_gemini_quota_access/);
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.get_my_gemini_usage_summary/);

  const consoleSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/RevOSConsole.tsx'),
    'utf8'
  );
  assert.doesNotMatch(consoleSrc, /IN-TPM/);
  assert.doesNotMatch(consoleSrc, /OUT-TPM/);
  assert.match(consoleSrc, /colSpan=\{12\}/);
});

test('Migration 20261217_remove_api_usage_quota.sql drops api_usage_quota and Configure Authority Level modal uses wider centered compact scrollable layout', () => {
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261217_remove_api_usage_quota.sql'),
    'utf8'
  );
  assert.match(migrationSql, /ALTER TABLE public\.revos_profiles[\s\S]*DROP COLUMN IF EXISTS api_usage_quota;/);
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.prevent_client_privilege_escalation/);
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.handle_new_user/);
  const sqlWithoutComments = migrationSql
    .split('-- 3. DROP api_usage_quota')[0]
    .replace(/--.*$/gm, '');
  assert.doesNotMatch(sqlWithoutComments, /api_usage_quota/);

  const consoleSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/RevOSConsole.tsx'),
    'utf8'
  );
  assert.doesNotMatch(consoleSrc, /Compute Token Quota/);
  assert.doesNotMatch(consoleSrc, /API usage limit calls/);
  assert.doesNotMatch(consoleSrc, /api_usage_quota/);
  assert.match(consoleSrc, /max-w-\[666px\]/);
  assert.match(consoleSrc, /max-h-\[calc\(100vh-2rem\)\]/);
  assert.match(consoleSrc, /overflow-y-auto custom-scrollbar-vertical/);

  const edgeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/revos-auth-admin/index.ts'),
    'utf8'
  );
  assert.doesNotMatch(edgeSrc, /api_usage_quota/);
});

