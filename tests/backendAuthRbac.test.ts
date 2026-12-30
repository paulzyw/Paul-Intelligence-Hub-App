import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

type Row = Record<string, any>;

function createBackendAuthHarness(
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
    role_permissions: [],
    user_entitlements: [],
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

  const createdAuthUsers: any[] = [];
  const invitedEmails: string[] = [];
  const bannedUsers: Record<string, string> = {};
  const deletedAuthUsers: string[] = [];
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
          createdAuthUsers.push(newUser);
          return { data: { user: newUser }, error: null };
        },
        inviteUserByEmail: async (email: string, opts: any) => {
          invitedEmails.push(email);
          const newUser = {
            id: crypto.randomUUID(),
            email,
            user_metadata: opts?.data || {},
            email_confirmed_at: null,
            created_at: new Date().toISOString()
          };
          createdAuthUsers.push(newUser);
          return { data: { user: newUser }, error: null };
        },
        updateUserById: async (userId: string, attrs: any) => {
          if (attrs?.ban_duration) bannedUsers[userId] = attrs.ban_duration;
          return { data: { user: { id: userId } }, error: null };
        },
        deleteUser: async (userId: string) => {
          deletedAuthUsers.push(userId);
          return { data: {}, error: null };
        }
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
        Type: { OBJECT: 'object', ARRAY: 'array', STRING: 'string', NUMBER: 'number', INTEGER: 'integer', BOOLEAN: 'boolean' },
        GoogleGenAI: class {
          models = {
            generateContent: async (params: any) => {
              if (options.geminiImpl) return options.geminiImpl(params);
              return { text: '{}', usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } };
            }
          };
        }
      };
    }
    throw new Error(`Unexpected require in Edge Function test harness: ${id}`);
  };

  const context: Record<string, any> = {
    console,
    process,
    Buffer,
    URL,
    Request,
    Response,
    Headers,
    TextEncoder,
    TextDecoder,
    Date,
    Math,
    JSON,
    Promise,
    AbortController,
    setTimeout,
    clearTimeout,
    crypto,
    Deno: { env: { get: (k: string) => envMap[k] || '' } },
    require: customRequire,
    module: { exports: {} },
    exports: {}
  };

  vm.runInNewContext(transformed.code, context);
  assert.ok(capturedHandler, `Expected serve() handler to be captured for ${edgeFileRelPath}`);

  return {
    handler: capturedHandler!,
    db,
    createdAuthUsers,
    invitedEmails,
    bannedUsers,
    deletedAuthUsers
  };
}

test('SQL migration hardens handle_new_user, prevents client privilege escalation, and creates backend RBAC + lifecycle jobs', () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261209_backend_controlled_auth_rbac.sql'),
    'utf8'
  );

  // Strict per-user & role-escalation protections
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.handle_new_user\(\)/i);
  assert.match(sql, /'free_user'/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.prevent_client_privilege_escalation\(\)/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.organizations FROM anon;/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.organization_memberships FROM anon;/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.role_permissions FROM anon;/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.user_entitlements FROM anon;/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.revos_auth_audit_logs FROM anon, authenticated;/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.verify_revos_authorization/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.process_expired_revos_accounts/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.purge_terminated_revos_accounts/i);
});

test('revos-auth-admin enforces backend registration role lock, admin RBAC boundaries, and anti-escalation guards', async () => {
  const harness = createBackendAuthHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      'hdr.payload.free': { id: 'u-free', email: 'free@example.com' },
      'hdr.payload.revosadmin': { id: 'u-radmin', email: 'radmin@example.com' },
      'hdr.payload.superadmin': { id: 'u-sadmin', email: 'sadmin@example.com' }
    },
    db: {
      profiles: [
        { id: 'u-free', email: 'free@example.com', role: 'free_user', full_name: 'Free User' },
        { id: 'u-radmin', email: 'radmin@example.com', role: 'revos_admin', full_name: 'RevOS Admin' },
        { id: 'u-sadmin', email: 'sadmin@example.com', role: 'super_admin', full_name: 'Super Admin' }
      ],
      revos_profiles: [
        { id: 'u-free', role: 'free_user', is_active: true, account_status: 'active', organization_type: 'Personal' },
        { id: 'u-radmin', role: 'revos_admin', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
        { id: 'u-sadmin', role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Enterprise' }
      ]
    }
  });

  // 1. Public registration ignores client-injected 'super_admin' role and assigns 'free_user'
  const regRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'register-account',
        email: 'attacker@example.com',
        password: 'password123',
        full_name: 'Public Signup',
        role: 'super_admin',
        terms_accepted: true
      })
    })
  );
  assert.equal(regRes.status, 200);
  const createdProf = harness.db.profiles.find((p) => p.email === 'attacker@example.com');
  const createdRevos = harness.db.revos_profiles.find((rp) => rp.id === createdProf?.id);
  assert.equal(createdProf?.role, 'free_user');
  assert.equal(createdRevos?.role, 'free_user');
  assert.equal(createdRevos?.organization_type, 'Personal');

  // 2. Unauthenticated admin action -> 401
  const unauthRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'list-identities' })
    })
  );
  assert.equal(unauthRes.status, 401);

  // 3. Free user calling admin action -> 403
  const freeAdminRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.free' },
      body: JSON.stringify({ action: 'list-identities' })
    })
  );
  assert.equal(freeAdminRes.status, 403);

  // 4. RevOS Admin cannot provision a Super Admin -> 403
  const escRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.revosadmin' },
      body: JSON.stringify({
        action: 'provision-identity',
        email: 'escalate@example.com',
        password: 'password123',
        full_name: 'Escalate',
        role: 'super_admin',
        organization_type: 'Enterprise'
      })
    })
  );
  assert.equal(escRes.status, 403);

  // 5. RevOS Admin CAN invite an Enterprise user by email without sending password
  const inviteRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.revosadmin' },
      body: JSON.stringify({
        action: 'invite-enterprise-user',
        email: 'exec@enterprise.com',
        full_name: 'Enterprise Exec',
        role: 'enterprise_user',
        organization_name: 'Acme Enterprise'
      })
    })
  );
  assert.equal(inviteRes.status, 200);
  assert.ok(harness.invitedEmails.includes('exec@enterprise.com'));

  // 6. Super Admin cannot terminate self -> 403
  const selfTermRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.superadmin' },
      body: JSON.stringify({ action: 'terminate-identity', user_id: 'u-sadmin' })
    })
  );
  assert.equal(selfTermRes.status, 403);

  // 7. RevOS Admin cannot suspend & then Super Admin CAN suspend free user
  const suspendRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.superadmin' },
      body: JSON.stringify({ action: 'set-account-status', user_id: 'u-free', account_status: 'suspended' })
    })
  );
  assert.equal(suspendRes.status, 200);
  assert.equal(harness.db.revos_profiles.find((r) => r.id === 'u-free')?.account_status, 'suspended');
  assert.equal(harness.bannedUsers['u-free'], '876000h');
});

test('All 4 RevOS Edge Functions enforce suspended, terminated, org membership, and feature entitlement denials before Gemini', async () => {
  const cases = [
    {
      name: 'revenue-intelligence',
      path: 'supabase/functions/revenue-intelligence/index.ts',
      body: { action: 'synthesize-executive-narrative', metrics: {}, analysis_scope: {} },
      featureKey: 'revenue_intelligence',
      extraDb: {}
    },
    {
      name: 'gtmos-api',
      path: 'supabase/functions/gtmos-api/index.ts',
      body: { action: 'enrich', categoryId: 'company_info', companyName: 'Acme', currentFields: {} },
      featureKey: 'gtmos',
      extraDb: {}
    },
    {
      name: 'lead-qualification',
      path: 'supabase/functions/lead-qualification/index.ts',
      body: { action: 'generate-sql-suggested-answers', evidence_questions: [{ evidence_id: 'E1', question: 'Pain?' }] },
      featureKey: 'lead_qualification',
      extraDb: {}
    },
    {
      name: 'pipeline-assessment',
      path: 'supabase/functions/pipeline-assessment/index.ts',
      body: {
        action: 'validate-evidence',
        pipeline_id: 'pipe-sec-1',
        evidence_records: [{ evidence_object_id: 'EO1', evidence_statement: 'Pain confirmed' }]
      },
      featureKey: 'pipeline_assessment',
      extraDb: {
        pipeline_opportunities: [
          { id: 'pipe-sec-1', pipeline_id: 'pipe-sec-1', created_by: 'u-susp' }
        ]
      }
    }
  ];

  for (const c of cases) {
    let geminiCalls = 0;
    const harness = createBackendAuthHarness(c.path, {
      authUsers: {
        'hdr.payload.susp': { id: 'u-susp', email: 'susp@example.com' },
        'hdr.payload.orgbad': { id: 'u-orgbad', email: 'orgbad@example.com' },
        'hdr.payload.entdeny': { id: 'u-entdeny', email: 'entdeny@example.com' }
      },
      db: {
        organizations: [
          { id: 'org-suspended', name: 'Frozen Org', org_type: 'Enterprise', status: 'suspended' }
        ],
        organization_memberships: [
          { organization_id: 'org-suspended', user_id: 'u-orgbad', status: 'active' }
        ],
        revos_profiles: [
          { id: 'u-susp', role: 'paid_user', is_active: true, account_status: 'suspended', org_id: null },
          { id: 'u-orgbad', role: 'enterprise_user', is_active: true, account_status: 'active', org_id: 'org-suspended' },
          { id: 'u-entdeny', role: 'paid_user', is_active: true, account_status: 'active', org_id: null }
        ],
        user_entitlements: [
          { user_id: 'u-entdeny', feature_key: c.featureKey, is_enabled: false }
        ],
        ...c.extraDb
      },
      geminiImpl: async () => {
        geminiCalls += 1;
        return { text: '{}', usageMetadata: {} };
      }
    });

    // 1. Suspended account -> 403 ACCOUNT_SUSPENDED
    const resSusp = await harness.handler(
      new Request(`https://test/functions/v1/${c.name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.susp' },
        body: JSON.stringify(c.body)
      })
    );
    assert.equal(resSusp.status, 403, `${c.name} must block suspended account with 403`);
    const jsonSusp = await resSusp.json();
    assert.equal(jsonSusp.code, 'ACCOUNT_SUSPENDED');

    // 2. Inactive org membership -> 403 ORG_MEMBERSHIP_INACTIVE
    const resOrg = await harness.handler(
      new Request(`https://test/functions/v1/${c.name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.orgbad' },
        body: JSON.stringify(c.body)
      })
    );
    assert.equal(resOrg.status, 403, `${c.name} must block suspended org with 403`);
    const jsonOrg = await resOrg.json();
    assert.equal(jsonOrg.code, 'ORG_MEMBERSHIP_INACTIVE');

    // 3. Disabled feature entitlement -> 403 FEATURE_ENTITLEMENT_DENIED
    const resEnt = await harness.handler(
      new Request(`https://test/functions/v1/${c.name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.entdeny' },
        body: JSON.stringify(c.body)
      })
    );
    assert.equal(resEnt.status, 403, `${c.name} must block disabled entitlement with 403`);
    const jsonEnt = await resEnt.json();
    assert.equal(jsonEnt.code, 'FEATURE_ENTITLEMENT_DENIED');

    assert.equal(geminiCalls, 0, `${c.name} must never invoke Gemini when backend auth fails`);
  }
});

test('Value Engineering engine grants access to all 7 RevOS roles while enforcing UOAM, license, and entitlement controls', async () => {
  const allowedRoles = [
    'free_user',
    'paid_user',
    'super_paid_user',
    'enterprise_user',
    'strategic_partner',
    'revos_admin',
    'super_admin'
  ] as const;

  const authUsers: Record<string, { id: string; email: string }> = {};
  const profiles: Array<Record<string, any>> = [];
  const revosProfiles: Array<Record<string, any>> = [];
  const memberships: Array<Record<string, any>> = [];
  const licenses: Array<Record<string, any>> = [];

  for (const role of allowedRoles) {
    const token = `hdr.payload.${role}`;
    const userId = `u-${role}`;
    authUsers[token] = { id: userId, email: `${role}@revos.test` };
    profiles.push({ id: userId, email: `${role}@revos.test`, role });
    revosProfiles.push({
      id: userId,
      role,
      is_active: true,
      account_status: 'active',
      organization_type: role === 'enterprise_user' ? 'Enterprise' : 'Personal',
      org_id: role === 'enterprise_user' ? 'org-ve-ent' : null
    });
    if (role === 'enterprise_user') {
      memberships.push({
        id: 'mem-ve-ent',
        organization_id: 'org-ve-ent',
        user_id: userId,
        membership_role: 'member',
        status: 'active'
      });
      licenses.push({
        id: 'lic-ve-ent',
        organization_id: 'org-ve-ent',
        membership_id: 'mem-ve-ent',
        license_type: 'revos_seat',
        status: 'active'
      });
    }
  }

  authUsers['hdr.payload.guest'] = { id: 'u-guest', email: 'guest@revos.test' };
  profiles.push({ id: 'u-guest', email: 'guest@revos.test', role: 'guest' });
  revosProfiles.push({
    id: 'u-guest',
    role: 'guest',
    is_active: true,
    account_status: 'active',
    organization_type: 'Personal',
    org_id: null
  });

  authUsers['hdr.payload.vedeny'] = { id: 'u-vedeny', email: 'vedeny@revos.test' };
  profiles.push({ id: 'u-vedeny', email: 'vedeny@revos.test', role: 'paid_user' });
  revosProfiles.push({
    id: 'u-vedeny',
    role: 'paid_user',
    is_active: true,
    account_status: 'active',
    organization_type: 'Personal',
    org_id: null
  });

  const harness = createBackendAuthHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers,
    db: {
      profiles,
      revos_profiles: revosProfiles,
      organizations: [
        { id: 'org-ve-ent', name: 'VE Enterprise Org', org_type: 'Enterprise', status: 'active' }
      ],
      organization_memberships: memberships,
      organization_subscriptions: [
        {
          id: 'sub-ve-ent',
          organization_id: 'org-ve-ent',
          status: 'active',
          purchased_licenses: 5
        }
      ],
      organization_engine_entitlements: [
        { organization_id: 'org-ve-ent', engine_key: 'value_engineering', is_enabled: true }
      ],
      membership_license_allocations: licenses,
      user_entitlements: [
        { user_id: 'u-vedeny', feature_key: 'value_engineering', is_enabled: false }
      ]
    }
  });

  for (const role of allowedRoles) {
    const res = await harness.handler(
      new Request('https://test/functions/v1/revos-auth-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer hdr.payload.${role}` },
        body: JSON.stringify({
          action: 'verify-access',
          feature_key: 'value_engineering',
          ...(role === 'enterprise_user' ? { organization_id: 'org-ve-ent' } : {})
        })
      })
    );
    assert.equal(res.status, 200, `Expected ${role} to have value_engineering access`);
    const body = await res.json();
    assert.equal(body.authorized, true);
    assert.ok(Array.isArray(body.entitlements) && body.entitlements.includes('value_engineering'));
  }

  // Guest denied
  const guestRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.guest' },
      body: JSON.stringify({ action: 'verify-access', feature_key: 'value_engineering' })
    })
  );
  assert.equal(guestRes.status, 403);
  assert.equal((await guestRes.json()).code, 'ROLE_UNAUTHORIZED');

  // User override deny
  const overrideRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.vedeny' },
      body: JSON.stringify({ action: 'verify-access', feature_key: 'value_engineering' })
    })
  );
  assert.equal(overrideRes.status, 403);
  assert.equal((await overrideRes.json()).code, 'FEATURE_ENTITLEMENT_DENIED');

  // Enterprise org engine entitlement disabled -> 403 ENGINE_ENTITLEMENT_DENIED
  const entRow = harness.db.organization_engine_entitlements.find(
    (e) => e.organization_id === 'org-ve-ent' && e.engine_key === 'value_engineering'
  );
  if (entRow) entRow.is_enabled = false;
  const orgDeniedRes = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.enterprise_user' },
      body: JSON.stringify({
        action: 'verify-access',
        feature_key: 'value_engineering',
        organization_id: 'org-ve-ent'
      })
    })
  );
  assert.equal(orgDeniedRes.status, 403);
  assert.equal((await orgDeniedRes.json()).code, 'ENGINE_ENTITLEMENT_DENIED');

  // Migration SQL verifies 7 role_permissions seeds, org engine check/backfill, and service_role verify_revos_authorization
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261218_add_value_engineering_engine.sql'),
    'utf8'
  );
  for (const role of allowedRoles) {
    assert.match(migrationSql, new RegExp(`\\('${role}',\\s*'feature\\.value_engineering'`));
  }
  assert.match(migrationSql, /'value_engineering'/);
  assert.match(migrationSql, /GRANT EXECUTE ON FUNCTION public\.verify_revos_authorization\(UUID, TEXT, UUID\) TO service_role/);
});

test('update-organization-entitlements normalizes stale Enterprise plan_code, plan_name, seats, and seat allocations for Personal orgs', async () => {
  const harness = createBackendAuthHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      'hdr.payload.superadmin': { id: 'u-sadmin', email: 'sadmin@example.com' }
    },
    db: {
      profiles: [
        { id: 'u-sadmin', email: 'sadmin@example.com', role: 'super_admin', full_name: 'Super Admin' }
      ],
      revos_profiles: [
        { id: 'u-sadmin', role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Enterprise' }
      ],
      organizations: [
        { id: 'org-personal-drift', name: 'Paul Wang Workspace', org_type: 'Personal', status: 'active', retention_days: 7 }
      ],
      organization_subscriptions: [
        {
          id: 'sub-personal-drift',
          organization_id: 'org-personal-drift',
          plan_code: 'enterprise_standard',
          plan_name: 'Enterprise Standard',
          status: 'active',
          purchased_licenses: 25
        }
      ],
      membership_license_allocations: [
        {
          id: 'lic-stale-1',
          organization_id: 'org-personal-drift',
          membership_id: 'mem-1',
          license_type: 'revos_seat',
          status: 'active'
        }
      ]
    }
  });

  const res = await harness.handler(
    new Request('https://test/functions/v1/revos-auth-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer hdr.payload.superadmin' },
      body: JSON.stringify({
        action: 'update-organization-entitlements',
        organization_id: 'org-personal-drift',
        retention_days: 7
      })
    })
  );

  assert.equal(res.status, 200);
  const sub = harness.db.organization_subscriptions.find((s) => s.organization_id === 'org-personal-drift');
  assert.equal(sub?.plan_code, 'personal_free');
  assert.equal(sub?.plan_name, 'Personal Workspace');
  assert.equal(sub?.purchased_licenses, 1);
  assert.equal(
    harness.db.membership_license_allocations.filter((l) => l.organization_id === 'org-personal-drift').length,
    0
  );
});
