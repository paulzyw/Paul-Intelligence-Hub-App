import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import {
  addDaysToPtDateString,
  CANONICAL_ENTITLEMENT_CATALOG,
  CANONICAL_ROLE_ENTITLEMENT_MATRIX,
  computeRoleDefaultExpirationDate,
  getEffectiveEntitlementsForRole,
  getPtTodayDateString
} from '../src/apps/revos/services/authAdminService';

const REVOS_RBAC_ROLES = [
  'free_user',
  'paid_user',
  'super_paid_user',
  'enterprise_user',
  'strategic_partner',
  'revos_admin',
  'super_admin'
] as const;

type Row = Record<string, any>;

function createEntitlementHarness(
  edgeFileRelPath: string,
  options: {
    db?: Record<string, Row[]>;
    authUsers?: Record<string, { id: string; email: string; user_metadata?: Record<string, any> }>;
    geminiImpl?: (params: any) => Promise<any>;
    rpcImpl?: (fn: string, args: Record<string, any>, db: Record<string, Row[]>) => Promise<any>;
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
    entitlement_catalog: [],
    role_entitlement_matrix: [],
    ai_credit_definitions: [],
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
    let countExact = false;
    let headOnly = false;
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
        const out: Row[] = [];
        for (const item of list) {
          const existingIdx = rows.findIndex((existing) =>
            onConflictCols.every((col) => existing[col] !== undefined && existing[col] === item[col])
          );
          if (existingIdx >= 0) {
            rows[existingIdx] = { ...rows[existingIdx], ...item };
            out.push(rows[existingIdx]);
          } else {
            rows.push(item);
            out.push(item);
          }
        }
        return singleMode
          ? { data: out[0] || null, error: null }
          : { data: out, error: null };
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
      const totalMatchedCount = matched.length;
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

      if (headOnly) {
        return { data: null, count: countExact ? totalMatchedCount : null, error: null };
      }
      if (singleMode === 'single') {
        return matched[0]
          ? { data: matched[0], count: countExact ? totalMatchedCount : null, error: null }
          : { data: null, count: 0, error: { message: 'Not found' } };
      }
      if (singleMode === 'maybeSingle') {
        return { data: matched[0] || null, count: countExact ? totalMatchedCount : null, error: null };
      }
      return { data: matched, count: countExact ? totalMatchedCount : null, error: null };
    };

    const builder: any = {
      select: (_cols?: string, opts?: { count?: string; head?: boolean }) => {
        if (opts?.count === 'exact') countExact = true;
        if (opts?.head) headOnly = true;
        return builder;
      },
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
    rpc: async (fn: string, args: Record<string, any>) => {
      if (options.rpcImpl) {
        return options.rpcImpl(fn, args, db);
      }
      return { data: null, error: { message: 'rpc_mock_fallback' } };
    },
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
    crypto,
    AbortController,
    AbortSignal,
    Intl,
    Math,
    Date,
    setTimeout,
    clearTimeout,
    console
  });

  vm.runInContext(transformed.code, context);
  assert.ok(capturedHandler, `Failed to capture handler from ${edgeFileRelPath}`);

  return {
    db,
    async invoke(body: Record<string, any>, token?: string | null) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await capturedHandler!(
        new Request('http://localhost/fn', {
          method: 'POST',
          headers,
          body: JSON.stringify(body)
        })
      );
      let json: any = null;
      try {
        json = await res.json();
      } catch {}
      return { status: res.status, data: json };
    }
  };
}

test('SQL migration 20261220_dynamic_entitlement_matrix defines 10x7 tables, triggers, AI credit hard-blocks, and Post-May 2026 GRANTs', () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261220_dynamic_entitlement_matrix.sql'),
    'utf8'
  );

  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.entitlement_catalog/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.role_entitlement_matrix/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.entitlement_catalog FROM anon/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.role_entitlement_matrix FROM anon/);
  assert.match(sql, /GRANT SELECT ON TABLE public\.entitlement_catalog TO authenticated/);
  assert.match(sql, /GRANT SELECT ON TABLE public\.role_entitlement_matrix TO authenticated/);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.role_entitlement_matrix TO service_role/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);

  assert.match(sql, /'ENT-001', 'monthly_ai_credits'/);
  assert.match(sql, /'ENT-010', 'valid_period'/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS valid_period_mode/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS valid_days/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.get_role_entitlement_defaults/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.check_gemini_quota_access/);
  assert.match(sql, /'limit_type', 'ai_credit_pool'/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.check_revos_quantity_quota/);
  assert.match(sql, /trg_zz_enforce_quantity_quota_gtmos/);
  assert.match(sql, /trg_zz_enforce_quantity_quota_leads/);
  assert.match(sql, /trg_zz_enforce_quantity_quota_pipeline/);
});

test('Canonical 10x7 entitlement defaults, blank vs 7-day expiration pre-fill, and Enterprise seat scaling work accurately', () => {
  assert.equal(CANONICAL_ENTITLEMENT_CATALOG.length, 10);
  assert.equal(REVOS_RBAC_ROLES.length, 7);

  for (const role of REVOS_RBAC_ROLES) {
    assert.ok(CANONICAL_ROLE_ENTITLEMENT_MATRIX[role], `Missing canonical role row for ${role}`);
    for (const item of CANONICAL_ENTITLEMENT_CATALOG) {
      assert.ok(
        CANONICAL_ROLE_ENTITLEMENT_MATRIX[role][item.id],
        `Missing canonical cell ${role} x ${item.id}`
      );
    }
  }

  // Confirmed Expiration Pre-Fill rule: Free = PT today + 7 days; all other 6 roles = null (blank)
  const expectedFreeExp = addDaysToPtDateString(getPtTodayDateString(), 7);
  assert.equal(computeRoleDefaultExpirationDate('free_user'), expectedFreeExp);
  for (const role of [
    'paid_user',
    'super_paid_user',
    'enterprise_user',
    'strategic_partner',
    'revos_admin',
    'super_admin'
  ]) {
    assert.equal(
      computeRoleDefaultExpirationDate(role),
      null,
      `Expected blank expiration pre-fill for ${role}`
    );
  }

  // Enterprise 1 seat vs 5 seats scaling (Items 1-5 scale x5; Items 7-9 remain flat 21/6/50)
  const ent1 = getEffectiveEntitlementsForRole('enterprise_user', null, 1);
  assert.equal(ent1.seats, 1);
  assert.equal(ent1.monthly_ai_credits, 1500);
  assert.equal(ent1.gtmos_campaigns_quantity, 30);
  assert.equal(ent1.leads_quantity, 200);
  assert.equal(ent1.pipeline_opportunities_quantity, 100);
  assert.equal(ent1.ve_business_case_quantity, 30);
  assert.equal(ent1.data_retention_days, 21);
  assert.equal(ent1.rpm_limit, 6);
  assert.equal(ent1.rpd_limit, 50);
  assert.equal(ent1.valid_period_mode, 'purchased_period');

  const ent5 = getEffectiveEntitlementsForRole('enterprise_user', null, 5);
  assert.equal(ent5.seats, 5);
  assert.equal(ent5.monthly_ai_credits, 7500);
  assert.equal(ent5.gtmos_campaigns_quantity, 150);
  assert.equal(ent5.leads_quantity, 1000);
  assert.equal(ent5.pipeline_opportunities_quantity, 500);
  assert.equal(ent5.ve_business_case_quantity, 150);
  // Non-seat-scalable items stay flat
  assert.equal(ent5.data_retention_days, 21);
  assert.equal(ent5.rpm_limit, 6);
  assert.equal(ent5.rpd_limit, 50);

  // Non-enterprise roles never multiply by seats
  const paidScaled = getEffectiveEntitlementsForRole('paid_user', null, 10);
  assert.equal(paidScaled.monthly_ai_credits, 500);
  assert.equal(paidScaled.gtmos_campaigns_quantity, 10);
  assert.equal(paidScaled.leads_quantity, 50);
  assert.equal(paidScaled.pipeline_opportunities_quantity, 20);
  assert.equal(paidScaled.ve_business_case_quantity, 5);
  assert.equal(paidScaled.rpm_limit, 3);
  assert.equal(paidScaled.rpd_limit, 50);

  // Live matrix row overrides are honored immediately
  const customMatrix = CANONICAL_ENTITLEMENT_CATALOG.map((item) => ({
    ...item,
    roles: Object.fromEntries(
      REVOS_RBAC_ROLES.map((r) => [r, CANONICAL_ROLE_ENTITLEMENT_MATRIX[r][item.id]])
    )
  }));
  customMatrix[0] = {
    ...customMatrix[0],
    roles: {
      ...customMatrix[0].roles,
      enterprise_user: { numeric_value: 2000, period_mode: null, period_days: null, period_label: null }
    }
  };
  const entCustom2 = getEffectiveEntitlementsForRole('enterprise_user', customMatrix, 2);
  assert.equal(entCustom2.monthly_ai_credits, 4000);
});

test('revos-auth-admin enforces matrix CRUD permissions, registration defaults, Enterprise seat scaling, and quantity quota checks', async () => {
  const admin = createEntitlementHarness('supabase/functions/revos-auth-admin/index.ts', {
    authUsers: {
      'hdr.payload.free': { id: 'u-free', email: 'free@revos.io' },
      'hdr.payload.revadmin': { id: 'u-revadmin', email: 'revadmin@revos.io' },
      'hdr.payload.super': { id: 'u-super', email: 'super@revos.io' },
      'hdr.payload.newfree': { id: 'u-newfree', email: 'newfree@revos.io' }
    },
    db: {
      profiles: [
        { id: 'u-free', email: 'free@revos.io', role: 'free_user' },
        { id: 'u-revadmin', email: 'revadmin@revos.io', role: 'revos_admin' },
        { id: 'u-super', email: 'super@revos.io', role: 'super_admin' }
      ],
      revos_profiles: [
        {
          id: 'u-free',
          role: 'free_user',
          is_active: true,
          account_status: 'active',
          organization_type: 'Personal',
          rpm_limit: 1,
          rpd_limit: 20,
          ai_credit_monthly_limit: 100,
          gtmos_campaigns_quantity: 1,
          leads_quantity: 5,
          pipeline_opportunities_quantity: 2,
          ve_business_case_quantity: 1
        },
        {
          id: 'u-revadmin',
          role: 'revos_admin',
          is_active: true,
          account_status: 'active',
          organization_type: 'Personal'
        },
        {
          id: 'u-super',
          role: 'super_admin',
          is_active: true,
          account_status: 'active',
          organization_type: 'Personal'
        }
      ],
      revos_gtmos_strategies: [
        { id: 'strat-1', creator_id: 'u-free', title: 'Existing Free Campaign' }
      ]
    }
  });

  // 1. Admin read of 10x7 matrix works; non-admin is rejected (403)
  const deniedGetMatrix = await admin.invoke(
    { action: 'get-entitlement-access-matrix' },
    'hdr.payload.free'
  );
  assert.equal(deniedGetMatrix.status, 403);

  const getMatrixRes = await admin.invoke(
    { action: 'get-entitlement-access-matrix' },
    'hdr.payload.revadmin'
  );
  assert.equal(getMatrixRes.status, 200);
  assert.equal(getMatrixRes.data.entitlements.length, 10);

  // 2. Non-admin cannot mutate matrix (403); revos_admin can mutate; only super_admin can restore canonical
  const deniedUpdate = await admin.invoke(
    {
      action: 'update-entitlement-access-matrix',
      updates: [{ role: 'free_user', entitlement_id: 'ENT-001', numeric_value: 999 }]
    },
    'hdr.payload.free'
  );
  assert.equal(deniedUpdate.status, 403);

  const adminUpdate = await admin.invoke(
    {
      action: 'update-entitlement-access-matrix',
      updates: [{ role: 'free_user', entitlement_id: 'ENT-001', numeric_value: 250 }]
    },
    'hdr.payload.revadmin'
  );
  assert.equal(adminUpdate.status, 200);

  const deniedRestore = await admin.invoke(
    { action: 'restore-canonical-entitlement-matrix' },
    'hdr.payload.revadmin'
  );
  assert.equal(deniedRestore.status, 403);

  const superRestore = await admin.invoke(
    { action: 'restore-canonical-entitlement-matrix' },
    'hdr.payload.super'
  );
  assert.equal(superRestore.status, 200);
  const restoredEnt1 = admin.db.role_entitlement_matrix.find(
    (r) => r.role === 'free_user' && r.entitlement_id === 'ENT-001'
  );
  assert.equal(Number(restoredEnt1?.numeric_value), 100);

  // 3. register-account stamps Free User matrix defaults (100/1/5/2/1, 7d, 1 RPM, 20 RPD, PT today+7d)
  const regRes = await admin.invoke({
    action: 'register-account',
    email: 'newfree@revos.io',
    password: 'Password123!',
    full_name: 'New Free User',
    terms_accepted: true
  });
  assert.equal(regRes.status, 200);
  const createdProf = admin.db.profiles.find((p) => p.email === 'newfree@revos.io');
  assert.ok(createdProf, 'Created profile should exist for newfree@revos.io');
  const newProfile = admin.db.revos_profiles.find((r) => r.id === createdProf.id);
  assert.ok(newProfile);
  assert.equal(newProfile.role, 'free_user');
  assert.equal(Number(newProfile.ai_credit_monthly_limit), 100);
  assert.equal(Number(newProfile.gtmos_campaigns_quantity), 1);
  assert.equal(Number(newProfile.leads_quantity), 5);
  assert.equal(Number(newProfile.pipeline_opportunities_quantity), 2);
  assert.equal(Number(newProfile.ve_business_case_quantity), 1);
  assert.equal(Number(newProfile.data_retention_days), 7);
  assert.equal(Number(newProfile.rpm_limit), 1);
  assert.equal(Number(newProfile.rpd_limit), 20);
  assert.equal(newProfile.expiration_date, addDaysToPtDateString(getPtTodayDateString(), 7));
  assert.equal(Number(newProfile.valid_days), 7);

  // 4. create-enterprise-organization defaults to 1 seat + blank expiration, and scales 3 seats
  const org1Res = await admin.invoke(
    {
      action: 'create-enterprise-organization',
      name: 'One Seat Corp',
      admin_email: 'owner1@one.io',
      admin_mode: 'invite'
    },
    'hdr.payload.super'
  );
  assert.equal(org1Res.status, 200);
  const sub1 = admin.db.organization_subscriptions.find(
    (s) => s.organization_id === org1Res.data.organization.id
  );
  assert.ok(sub1);
  assert.equal(Number(sub1.purchased_licenses), 1);
  assert.equal(Number(sub1.org_ai_credit_pool), 1500);
  assert.equal(Number(sub1.gtmos_campaigns_quantity), 30);
  assert.equal(Number(sub1.leads_quantity), 200);
  assert.equal(Number(sub1.pipeline_opportunities_quantity), 100);
  assert.equal(Number(sub1.ve_business_case_quantity), 30);
  assert.equal(Number(sub1.retention_days), 21);
  assert.equal(Number(sub1.org_rpm_limit), 6);
  assert.equal(Number(sub1.org_rpd_limit), 50);
  assert.equal(sub1.expires_at, null);

  const org3Res = await admin.invoke(
    {
      action: 'create-enterprise-organization',
      name: 'Three Seat Corp',
      admin_email: 'owner3@three.io',
      admin_mode: 'invite',
      purchased_licenses: 3
    },
    'hdr.payload.super'
  );
  assert.equal(org3Res.status, 200);
  const sub3 = admin.db.organization_subscriptions.find(
    (s) => s.organization_id === org3Res.data.organization.id
  );
  assert.ok(sub3);
  assert.equal(Number(sub3.purchased_licenses), 3);
  assert.equal(Number(sub3.org_ai_credit_pool), 4500);
  assert.equal(Number(sub3.gtmos_campaigns_quantity), 90);
  assert.equal(Number(sub3.leads_quantity), 600);
  assert.equal(Number(sub3.pipeline_opportunities_quantity), 300);
  assert.equal(Number(sub3.ve_business_case_quantity), 90);
  assert.equal(Number(sub3.retention_days), 21);
  assert.equal(Number(sub3.org_rpm_limit), 6);
  assert.equal(Number(sub3.org_rpd_limit), 50);

  // 5. check-quantity-quota blocks free_user at 1/1 GTMOS campaign (HTTP 429 with allowed:false)
  const quotaBlockRes = await admin.invoke(
    { action: 'check-quantity-quota', resource_key: 'gtmos_campaigns_quantity', delta: 1 },
    'hdr.payload.free'
  );
  assert.equal(quotaBlockRes.status, 429);
  assert.equal(quotaBlockRes.data.allowed, false);
  assert.equal(quotaBlockRes.data.http_status, 429);
  assert.equal(quotaBlockRes.data.code, 'QUANTITY_QUOTA_EXCEEDED');

  const quotaAllowLeadsRes = await admin.invoke(
    { action: 'check-quantity-quota', resource_key: 'leads_quantity', delta: 1 },
    'hdr.payload.free'
  );
  assert.equal(quotaAllowLeadsRes.status, 200);
  assert.equal(quotaAllowLeadsRes.data.allowed, true);
});

test('All 4 intelligence engines hard-block Monthly AI Credits for BOTH Personal and Enterprise across ALL 7 roles (including revos_admin & super_admin)', async () => {
  const currentPtMonth = getPtTodayDateString().slice(0, 7);

  const mkUsers = () => ({
    'hdr.payload.super': { id: 'u-super', email: 'super@revos.io' },
    'hdr.payload.revadmin': { id: 'u-revadmin', email: 'revadmin@revos.io' },
    'hdr.payload.ent': { id: 'u-ent', email: 'ent@revos.io' }
  });

  const mkDbWithExhaustedCredits = (): Record<string, Row[]> => ({
    profiles: [
      { id: 'u-super', email: 'super@revos.io', role: 'super_admin' },
      { id: 'u-revadmin', email: 'revadmin@revos.io', role: 'revos_admin' },
      { id: 'u-ent', email: 'ent@revos.io', role: 'enterprise_user' }
    ],
    revos_profiles: [
      {
        id: 'u-super',
        role: 'super_admin',
        is_active: true,
        account_status: 'active',
        organization_type: 'Personal',
        org_id: 'org-super',
        rpm_limit: 15,
        rpd_limit: 500,
        ai_credit_monthly_limit: 1000
      },
      {
        id: 'u-revadmin',
        role: 'revos_admin',
        is_active: true,
        account_status: 'active',
        organization_type: 'Personal',
        org_id: 'org-revadmin',
        rpm_limit: 15,
        rpd_limit: 500,
        ai_credit_monthly_limit: 1000
      },
      {
        id: 'u-ent',
        role: 'enterprise_user',
        is_active: true,
        account_status: 'active',
        organization_type: 'Enterprise',
        org_id: 'org-ent',
        rpm_limit: 6,
        rpd_limit: 50,
        ai_credit_monthly_limit: 1500
      }
    ],
    organizations: [
      { id: 'org-super', name: 'Super Personal', org_type: 'Personal', status: 'active' },
      { id: 'org-revadmin', name: 'Admin Personal', org_type: 'Personal', status: 'active' },
      { id: 'org-ent', name: 'Enterprise Acme', org_type: 'Enterprise', status: 'active' }
    ],
    organization_memberships: [
      { id: 'mem-super', organization_id: 'org-super', user_id: 'u-super', membership_role: 'owner', status: 'active' },
      { id: 'mem-revadmin', organization_id: 'org-revadmin', user_id: 'u-revadmin', membership_role: 'owner', status: 'active' },
      { id: 'mem-ent', organization_id: 'org-ent', user_id: 'u-ent', membership_role: 'owner', status: 'active' }
    ],
    membership_license_allocations: [
      { id: 'lic-ent', organization_id: 'org-ent', membership_id: 'mem-ent', status: 'active' }
    ],
    organization_subscriptions: [
      {
        id: 'sub-super',
        organization_id: 'org-super',
        status: 'active',
        org_rpm_limit: 15,
        org_rpd_limit: 500,
        org_ai_credit_pool: 1000,
        org_ai_credits_used: 1000,
        ai_credit_reset_month: currentPtMonth
      },
      {
        id: 'sub-revadmin',
        organization_id: 'org-revadmin',
        status: 'active',
        org_rpm_limit: 15,
        org_rpd_limit: 500,
        org_ai_credit_pool: 1000,
        org_ai_credits_used: 1005,
        ai_credit_reset_month: currentPtMonth
      },
      {
        id: 'sub-ent',
        organization_id: 'org-ent',
        status: 'active',
        org_rpm_limit: 6,
        org_rpd_limit: 50,
        org_ai_credit_pool: 1500,
        org_ai_credits_used: 1500,
        ai_credit_reset_month: currentPtMonth
      }
    ]
  });

  // 1. GTMOS-API
  {
    let geminiCalls = 0;
    const gtmos = createEntitlementHarness('supabase/functions/gtmos-api/index.ts', {
      authUsers: mkUsers(),
      db: mkDbWithExhaustedCredits(),
      geminiImpl: async () => {
        geminiCalls += 1;
        return { text: '{}', usageMetadata: {} };
      }
    });

    for (const [token, expectedLimitType] of [
      ['hdr.payload.super', 'ai_credit_pool'],
      ['hdr.payload.revadmin', 'ai_credit_pool'],
      ['hdr.payload.ent', 'ai_credit_pool']
    ] as const) {
      const res = await gtmos.invoke(
        { action: 'enrich', categoryId: 'company_info', companyName: 'Acme', currentFields: {} },
        token
      );
      assert.equal(res.status, 429, `gtmos-api should 429 for ${token}`);
      assert.equal(res.data.limit_type, expectedLimitType);
    }
    assert.equal(geminiCalls, 0);
  }

  // 2. LEAD-QUALIFICATION
  {
    let geminiCalls = 0;
    const leadQual = createEntitlementHarness('supabase/functions/lead-qualification/index.ts', {
      authUsers: mkUsers(),
      db: mkDbWithExhaustedCredits(),
      geminiImpl: async () => {
        geminiCalls += 1;
        return { text: '{}', usageMetadata: {} };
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

    for (const token of ['hdr.payload.super', 'hdr.payload.revadmin', 'hdr.payload.ent']) {
      const res = await leadQual.invoke(qiBody, token);
      assert.equal(res.status, 429, `lead-qualification should 429 for ${token}`);
      assert.equal(res.data.limit_type, 'ai_credit_pool');
    }
    assert.equal(geminiCalls, 0);
  }

  // 3. PIPELINE-ASSESSMENT
  {
    let geminiCalls = 0;
    const pipe = createEntitlementHarness('supabase/functions/pipeline-assessment/index.ts', {
      authUsers: mkUsers(),
      db: mkDbWithExhaustedCredits(),
      geminiImpl: async () => {
        geminiCalls += 1;
        return { text: '{}', usageMetadata: {} };
      }
    });

    const pipeBody = {
      action: 'generate-revenue-intelligence',
      force_refresh: true,
      portfolio_context: {
        portfolio_context: {
          included_opportunity_count: 1,
          assessed_opportunity_count: 1,
          portfolio_scope: 'All Opportunities'
        },
        opportunities: [{ id: 'opp-1', deal_name: 'Acme Deal', win_probability: 70 }],
        reference_index: {}
      }
    };

    for (const token of ['hdr.payload.super', 'hdr.payload.revadmin', 'hdr.payload.ent']) {
      const res = await pipe.invoke(pipeBody, token);
      assert.equal(res.status, 429, `pipeline-assessment should 429 for ${token}`);
      assert.equal(res.data.limit_type, 'ai_credit_pool');
    }
    assert.equal(geminiCalls, 0);
  }

  // 4. REVENUE-INTELLIGENCE
  {
    let geminiCalls = 0;
    const riDb = mkDbWithExhaustedCredits();
    riDb.revos_gtmos_strategies = [
      {
        id: 'gtm-super',
        creator_id: 'u-super',
        org_id: 'org-super',
        title: 'Super Plan',
        raw_input: {
          currentStep: 22,
          status: 'completed',
          gtmStrategyDraft: { pillar_1_market_segmentation: ['SaaS'], pillar_2_icp: ['Enterprise'] }
        },
        structured_intelligence: { readinessScore: 80 },
        created_at: '2026-12-01T00:00:00Z'
      },
      {
        id: 'gtm-revadmin',
        creator_id: 'u-revadmin',
        org_id: 'org-revadmin',
        title: 'Admin Plan',
        raw_input: {
          currentStep: 22,
          status: 'completed',
          gtmStrategyDraft: { pillar_1_market_segmentation: ['SaaS'], pillar_2_icp: ['Enterprise'] }
        },
        structured_intelligence: { readinessScore: 80 },
        created_at: '2026-12-01T00:00:00Z'
      },
      {
        id: 'gtm-ent',
        creator_id: 'u-ent',
        org_id: 'org-ent',
        owner_membership_id: 'mem-ent',
        title: 'Enterprise Plan',
        raw_input: {
          currentStep: 22,
          status: 'completed',
          gtmStrategyDraft: { pillar_1_market_segmentation: ['SaaS'], pillar_2_icp: ['Enterprise'] }
        },
        structured_intelligence: { readinessScore: 80 },
        created_at: '2026-12-01T00:00:00Z'
      }
    ];
    const ri = createEntitlementHarness('supabase/functions/revenue-intelligence/index.ts', {
      authUsers: mkUsers(),
      db: riDb,
      geminiImpl: async () => {
        geminiCalls += 1;
        return { text: '{}', usageMetadata: {} };
      }
    });

    for (const token of ['hdr.payload.super', 'hdr.payload.revadmin', 'hdr.payload.ent']) {
      const res = await ri.invoke({ action: 'run_analysis', selected_domains: ['strategic'] }, token);
      assert.equal(res.status, 429, `revenue-intelligence should 429 for ${token}`);
      assert.equal(res.data.limit_type, 'ai_credit_pool');
    }
    assert.equal(geminiCalls, 0);
  }
});

test('UI & Frontend Services wire Dynamic Entitlement Matrix, Seat Scaling, Tracking Pending VE Storage, and Preflight Quota Checks', () => {
  const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

  const consoleSrc = read('src/pages/RevOSConsole.tsx');
  assert.match(consoleSrc, /EntitlementAccessMatrixManager/);
  const aiCreditIdx = consoleSrc.indexOf('<AiCreditDefinitionSection');
  const entMatrixIdx = consoleSrc.indexOf('<EntitlementAccessMatrixManager');
  const featMatrixIdx = consoleSrc.indexOf('<FeatureAccessMatrixManager');
  assert.ok(aiCreditIdx > 0 && entMatrixIdx > aiCreditIdx && featMatrixIdx > entMatrixIdx);
  assert.match(consoleSrc, /Reset to Seat-Scaled Defaults/);
  assert.match(consoleSrc, /Tracking Pending VE Storage/);

  const enterprisePanelSrc = read('src/apps/revos/components/ConsoleEnterpriseOrgsPanel.tsx');
  assert.match(enterprisePanelSrc, /FeatureEntitlementsSelector/);
  assert.match(enterprisePanelSrc, /excludeCategories=\{\['Platform Admin'\]\}/);
  assert.match(enterprisePanelSrc, /getEffectiveEntitlementsForRole/);
  assert.match(enterprisePanelSrc, /Reset to Seat-Scaled Defaults/);
  assert.match(enterprisePanelSrc, /Tracking Pending VE Storage/);

  const workspaceSettingsSrc = read('src/apps/revos/settings/OrganizationWorkspaceSettings.tsx');
  assert.match(workspaceSettingsSrc, /Monthly AI Credits/);
  assert.match(workspaceSettingsSrc, /GTMOS Campaigns/);
  assert.match(workspaceSettingsSrc, /Leads \(MQL\/SQL\/OQ\)/);
  assert.match(workspaceSettingsSrc, /Pipeline Opportunities/);
  assert.match(workspaceSettingsSrc, /VE-Business Case/);
  assert.match(workspaceSettingsSrc, /Tracking Pending VE Storage/);
  assert.match(workspaceSettingsSrc, /VALID PERIOD/);

  const gtmosSrc = read('src/apps/revos/gtmos/GTMOSModule.tsx');
  assert.match(gtmosSrc, /checkRevosQuantityQuotaBackend\s*\(\s*'gtmos_campaigns_quantity'/);

  const mqlSrc = read('src/apps/revos/leads/services/mqlDataService.ts');
  assert.match(mqlSrc, /checkRevosQuantityQuotaBackend\s*\(\s*'leads_quantity'/);

  const pipeSrc = read('src/apps/revos/pipeline/services/PipelineDataService.ts');
  assert.match(pipeSrc, /checkRevosQuantityQuotaBackend\s*\(\s*'pipeline_opportunities_quantity'/);
});
