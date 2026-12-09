import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

type Row = Record<string, any>;

function createEntitlementAdminHarness(options: {
  db?: Record<string, Row[]>;
  authUsers?: Record<string, { id: string; email: string }>;
} = {}) {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/entitlement-admin/index.ts'),
    'utf8'
  );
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
    ai_credit_definitions: [],
    revos_auth_audit_logs: [],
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
      let matched = rows.filter((r) => filters.every((f) => f(r)));
      if (orderCol) {
        matched = [...matched].sort((a, b) => {
          const av = String(a[orderCol!] || '');
          const bv = String(b[orderCol!] || '');
          return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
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
      in: (col: string, vals: any[]) => {
        const s = new Set(vals || []);
        filters.push((r) => s.has(r[col]));
        return builder;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        orderCol = col;
        orderAsc = opts?.ascending !== false;
        return builder;
      },
      limit: () => builder,
      single: () => run('single'),
      maybeSingle: () => run('maybeSingle'),
      then: (res: any, rej: any) => run().then(res, rej)
    };
    return builder;
  };

  const mockSupabase = {
    from: (t: string) => makeBuilder(t),
    auth: {
      getUser: async (token: string) => {
        const u = options.authUsers?.[token];
        if (!u) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user: u }, error: null };
      }
    }
  };

  const envMap: Record<string, string> = {
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_ANON_KEY: 'anon.key.test',
    SUPABASE_SERVICE_ROLE_KEY: 'service.role.test'
  };

  const sandbox: any = {
    module: { exports: {} },
    exports: {},
    Response,
    Request,
    Headers,
    URL,
    Intl,
    Deno: { env: { get: (k: string) => envMap[k] || '' } },
    require: (mod: string) => {
      if (mod.includes('std@') && mod.includes('server.ts')) {
        return {
          serve: (fn: (req: Request) => Promise<Response>) => {
            capturedHandler = fn;
          }
        };
      }
      if (mod.includes('@supabase/supabase-js')) {
        return { createClient: () => mockSupabase };
      }
      throw new Error(`Unexpected module: ${mod}`);
    }
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(transformed.code, sandbox);

  const invoke = async (body: Record<string, any>, jwt?: string) => {
    assert.ok(capturedHandler, 'Edge handler registered');
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (jwt) headers.authorization = `Bearer ${jwt}`;
    const req = new Request('https://test.supabase.co/functions/v1/entitlement-admin', {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    const res = await capturedHandler!(req);
    const data = await res.json();
    return { status: res.status, data };
  };

  return { invoke, db };
}

test('entitlement-admin rejects unauthenticated (401) and non-admin or suspended (403) callers', async () => {
  const FREE_JWT = 'hdr.payload.free';
  const ENT_JWT = 'hdr.payload.ent';
  const SUSPENDED_ADMIN_JWT = 'hdr.payload.suspadmin';

  const h = createEntitlementAdminHarness({
    authUsers: {
      [FREE_JWT]: { id: 'u-free', email: 'free@revos.io' },
      [ENT_JWT]: { id: 'u-ent', email: 'ent@acme.io' },
      [SUSPENDED_ADMIN_JWT]: { id: 'u-susp', email: 'susp@revos.io' }
    },
    db: {
      profiles: [
        { id: 'u-free', role: 'free_user' },
        { id: 'u-ent', role: 'enterprise_user' },
        { id: 'u-susp', role: 'revos_admin' }
      ],
      revos_profiles: [
        { id: 'u-free', role: 'free_user', is_active: true, account_status: 'active' },
        { id: 'u-ent', role: 'enterprise_user', is_active: true, account_status: 'active' },
        { id: 'u-susp', role: 'revos_admin', is_active: false, account_status: 'suspended' }
      ]
    }
  });

  // 401 unauthenticated / anon key
  const noAuth = await h.invoke({ action: 'calculate-ai-credit-equivalent' });
  assert.equal(noAuth.status, 401);
  const anonAuth = await h.invoke({ action: 'calculate-ai-credit-consumption' }, 'anon.key.test');
  assert.equal(anonAuth.status, 401);

  // 403 non-admin / inactive admin
  const freeRes = await h.invoke({ action: 'calculate-ai-credit-equivalent' }, FREE_JWT);
  assert.equal(freeRes.status, 403);
  const entRes = await h.invoke({ action: 'calculate-ai-credit-consumption' }, ENT_JWT);
  assert.equal(entRes.status, 403);
  const suspRes = await h.invoke({ action: 'save-ai-credit-definition' }, SUSPENDED_ADMIN_JWT);
  assert.equal(suspRes.status, 403);
});

test('entitlement-admin calculates One Unit AI Credit Equivalent and authoritatively saves/lists/deletes definitions', async () => {
  const ADMIN_JWT = 'hdr.payload.revosadmin';
  const adminId = 'admin-ent-1';

  const h = createEntitlementAdminHarness({
    authUsers: {
      [ADMIN_JWT]: { id: adminId, email: 'admin@revos.io' }
    },
    db: {
      profiles: [{ id: adminId, role: 'revos_admin' }],
      revos_profiles: [
        { id: adminId, role: 'revos_admin', is_active: true, account_status: 'active' }
      ]
    }
  });

  // Invalid inputs -> 400
  const invalidPrice = await h.invoke(
    {
      action: 'calculate-ai-credit-equivalent',
      input_token_price_per_million: -0.5,
      output_token_price_per_million: 0.3,
      credit_input_tokens: 1000,
      credit_output_tokens: 500
    },
    ADMIN_JWT
  );
  assert.equal(invalidPrice.status, 400);

  // Exact calculation case 1: (0.075 * 1000 / 1e6) + (0.3 * 500 / 1e6) = 0.000225
  const calc1 = await h.invoke(
    {
      action: 'calculate-ai-credit-equivalent',
      input_price_currency: 'USD',
      input_token_price_per_million: 0.075,
      output_price_currency: 'USD',
      output_token_price_per_million: 0.3,
      credit_input_tokens: 1000,
      credit_output_tokens: 500,
      equivalent_currency: 'USD'
    },
    ADMIN_JWT
  );
  assert.equal(calc1.status, 200);
  assert.equal(calc1.data.one_unit_credit_equivalent, 0.000225);

  // Exact calculation case 2: (0.1234 * 250000 / 1e6) + (0.5678 * 100000 / 1e6) = 0.08763
  const calc2 = await h.invoke(
    {
      action: 'calculate-ai-credit-equivalent',
      input_token_price_per_million: 0.1234,
      output_token_price_per_million: 0.5678,
      credit_input_tokens: 250000,
      credit_output_tokens: 100000
    },
    ADMIN_JWT
  );
  assert.equal(calc2.status, 200);
  assert.equal(calc2.data.one_unit_credit_equivalent, 0.08763);

  // Save definition ignores tampered client one_unit_credit_equivalent and recomputes server-side
  const saveRes = await h.invoke(
    {
      action: 'save-ai-credit-definition',
      ai_model: 'gemini-3.1-flash-lite',
      input_price_currency: 'USD',
      input_token_price_per_million: 0.075,
      output_price_currency: 'USD',
      output_token_price_per_million: 0.3,
      credit_input_tokens: 1000,
      credit_output_tokens: 500,
      equivalent_currency: 'USD',
      one_unit_credit_equivalent: 9999 // must be ignored in favor of authoritative calculation
    },
    ADMIN_JWT
  );
  assert.equal(saveRes.status, 200);
  assert.equal(saveRes.data.definition.one_unit_credit_equivalent, 0.000225);
  assert.equal(saveRes.data.definition.is_platform_global, true);
  assert.equal(h.db.revos_auth_audit_logs.length, 1);
  assert.equal(h.db.revos_auth_audit_logs[0].action, 'save-ai-credit-definition');

  // List & Delete via entitlement-admin
  const listRes = await h.invoke({ action: 'list-ai-credit-definitions' }, ADMIN_JWT);
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.definitions.length, 1);

  const delRes = await h.invoke(
    { action: 'delete-ai-credit-definition', id: saveRes.data.definition.id },
    ADMIN_JWT
  );
  assert.equal(delRes.status, 200);
  assert.equal(h.db.ai_credit_definitions.length, 0);
});

test('entitlement-admin calculate-ai-credit-consumption computes monthly usage equation, resets stale PST months, and syncs subscriptions', async () => {
  const SUPER_JWT = 'hdr.payload.superadmin';
  const superId = 'super-1';
  const entOrgId = 'org-ent-1';
  const persOrgId = 'org-pers-1';
  const entUserId = 'u-ent-1';
  const persUserId = 'u-pers-1';

  const currentPtMonth = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit'
  }).format(new Date());

  const h = createEntitlementAdminHarness({
    authUsers: {
      [SUPER_JWT]: { id: superId, email: 'super@revos.io' }
    },
    db: {
      profiles: [{ id: superId, role: 'super_admin' }],
      revos_profiles: [
        { id: superId, role: 'super_admin', is_active: true, account_status: 'active' },
        { id: entUserId, org_id: entOrgId, role: 'enterprise_user', is_active: true, account_status: 'active' },
        { id: persUserId, org_id: persOrgId, role: 'paid_user', is_active: true, account_status: 'active' }
      ],
      organization_subscriptions: [
        {
          organization_id: entOrgId,
          input_token_per_month: 2_000_000,
          output_token_per_month: 1_000_000,
          ai_credit_reset_month: currentPtMonth,
          org_ai_credits_used: 12 // drifted stored count -> should sync to 200
        },
        {
          organization_id: persOrgId,
          input_token_per_month: 500_000,
          output_token_per_month: 250_000,
          ai_credit_reset_month: '2020-01', // stale PST month -> resets to 0
          org_ai_credits_used: 88
        }
      ],
      ai_credit_definitions: [
        {
          id: 'def-admin',
          created_by: superId,
          ai_model: 'gemini-3.1-flash-lite',
          input_token_price_per_million: 0.25,
          output_token_price_per_million: 1.5,
          one_unit_credit_equivalent: 0.01,
          equivalent_currency: 'USD',
          updated_at: '2026-12-01T00:00:00Z'
        }
      ]
    }
  });

  const res = await h.invoke({ action: 'calculate-ai-credit-consumption' }, SUPER_JWT);
  assert.equal(res.status, 200);
  assert.equal(res.data.current_pt_month, currentPtMonth);

  // ((0.25 * 2_000_000 / 1e6) + (1.5 * 1_000_000 / 1e6)) / 0.01 = (0.5 + 1.5) / 0.01 = 200
  assert.equal(res.data.by_organization_id[entOrgId].ai_credits_consumed, 200);
  assert.equal(res.data.by_user_id[entUserId].ai_credits_consumed, 200);

  // Stale PST month auto-resets personal org & user to 0
  assert.equal(res.data.by_organization_id[persOrgId].ai_credits_consumed, 0);
  assert.equal(res.data.by_organization_id[persOrgId].is_stale_month, true);
  assert.equal(res.data.by_user_id[persUserId].ai_credits_consumed, 0);

  // Verify DB subscriptions synced cleanly
  const entSub = h.db.organization_subscriptions.find((s) => s.organization_id === entOrgId)!;
  const persSub = h.db.organization_subscriptions.find((s) => s.organization_id === persOrgId)!;
  assert.equal(entSub.org_ai_credits_used, 200);
  assert.equal(persSub.org_ai_credits_used, 0);
  assert.equal(persSub.input_token_per_month, 0);
  assert.equal(persSub.output_token_per_month, 0);
  assert.equal(persSub.ai_credit_reset_month, currentPtMonth);
});

test('Frontend AiCreditDefinitionSection and RevOSConsole route AI Credit calculations through entitlement-admin', () => {
  const sectionSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/components/AiCreditDefinitionSection.tsx'),
    'utf8'
  );
  assert.match(sectionSrc, /calculateOneUnitAiCreditEquivalentBackend/);
  assert.match(sectionSrc, /saveAiCreditDefinitionBackend/);
  assert.match(sectionSrc, /listAiCreditDefinitionsBackend/);
  assert.match(sectionSrc, /deleteAiCreditDefinitionBackend/);
  assert.doesNotMatch(sectionSrc, /\bcalculateOneUnitAiCreditEquivalent\(/);

  const svcSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/services/entitlementAdminService.ts'),
    'utf8'
  );
  assert.match(svcSrc, /functions\.invoke\('entitlement-admin'/);
  assert.match(svcSrc, /'calculate-ai-credit-equivalent'/);
  assert.match(svcSrc, /'calculate-ai-credit-consumption'/);

  const consoleSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/RevOSConsole.tsx'),
    'utf8'
  );
  assert.match(consoleSrc, /calculateAiCreditConsumptionBackend/);
  assert.match(consoleSrc, /aiCreditByOrgId\[org\.id\]\?\.ai_credits_consumed/);
});
