import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import {
  computeAllocatedSeatsSummary,
  SeatCapacityOrganizationInput,
  SeatCapacityUserInput
} from '../src/apps/revos/utils/seatCapacitySummary';

type Row = Record<string, any>;

function createAuthAdminHarness(options: {
  db: Record<string, Row[]>;
  authUsers: Record<string, { id: string; email: string; user_metadata?: Record<string, any> }>;
}) {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/revos-auth-admin/index.ts'),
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
    organization_engine_entitlements: [],
    membership_license_allocations: [],
    platform_entitlement_settings: [
      {
        setting_key: 'global_defaults',
        default_expiration_retention_days: 7,
        enterprise_custom_retention_enabled: true,
        default_personal_rpm_limit: 5,
        default_personal_rpd_limit: 20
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
    ...options.db
  };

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
        return singleMode ? { data: list[0] || null, error: null } : { data: list, error: null };
      }
      if (action === 'upsert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((r) => ({
          id: r.id || crypto.randomUUID(),
          created_at: r.created_at || new Date().toISOString(),
          ...r
        }));
        const saved: Row[] = [];
        for (const item of list) {
          const idx = rows.findIndex((existing) =>
            onConflictCols.every((c) => existing[c] !== undefined && existing[c] === item[c])
          );
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...item };
            saved.push(rows[idx]);
          } else {
            rows.push(item);
            saved.push(item);
          }
        }
        return singleMode ? { data: saved[0] || null, error: null } : { data: saved, error: null };
      }
      if (action === 'update') {
        const matched = rows.filter((r) => filters.every((f) => f(r)));
        matched.forEach((r) => Object.assign(r, payload));
        return singleMode ? { data: matched[0] || null, error: null } : { data: matched, error: null };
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
        const u = options.authUsers[token];
        if (!u) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user: u }, error: null };
      },
      admin: {
        updateUserById: async (userId: string) => ({ data: { user: { id: userId } }, error: null })
      }
    }
  };

  const envMap: Record<string, string> = {
    SUPABASE_URL: 'https://test-project.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key'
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
    AbortController,
    crypto,
    console,
    setTimeout,
    clearTimeout,
    Date,
    Intl,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Map,
    Set,
    Promise,
    Error
  });

  vm.runInContext(transformed.code, context);

  return {
    db,
    invoke: async (body: any, token: string) => {
      assert.ok(capturedHandler);
      const req = new Request('https://test-project.supabase.co/functions/v1/revos-auth-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      const res = await capturedHandler!(req);
      return { status: res.status, data: await res.json() };
    }
  };
}

test('computeAllocatedSeatsSummary counts active Personal workspaces as 1 / 1 even if backend active_license_count is 0', () => {
  const now = new Date('2026-12-14T18:00:00Z');
  const orgs: SeatCapacityOrganizationInput[] = [
    {
      id: 'org-p1',
      name: 'Alice Workspace',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: 'u-p1',
      active_license_count: 0,
      subscription: { status: 'active', purchased_licenses: 1 }
    },
    {
      id: 'org-p2',
      name: 'Bob Workspace',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: 'u-p2',
      active_license_count: 0,
      subscription: { status: 'active', purchased_licenses: 1 }
    },
    {
      id: 'org-p3',
      name: 'Suspended Workspace',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: 'u-p3',
      active_license_count: 0,
      subscription: { status: 'active', purchased_licenses: 1 }
    },
    {
      id: 'org-p4',
      name: 'Expired Workspace',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: 'u-p4',
      active_license_count: 0,
      subscription: { status: 'active', purchased_licenses: 1 }
    },
    {
      id: 'org-p5',
      name: 'Closed Workspace',
      org_type: 'Personal',
      status: 'closed',
      owner_user_id: 'u-p5',
      active_license_count: 0,
      subscription: { status: 'active', purchased_licenses: 1 }
    },
    {
      id: 'org-p6-orphan',
      name: 'Orphaned Deleted User Workspace',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: null,
      active_license_count: 0,
      subscription: { status: 'active', purchased_licenses: 1 }
    }
  ];

  const users: SeatCapacityUserInput[] = [
    {
      id: 'u-p1',
      org_id: 'org-p1',
      is_active: true,
      account_status: 'active',
      expiration_date: null
    },
    {
      id: 'u-p2',
      org_id: 'org-p2',
      is_active: true,
      account_status: 'active',
      expiration_date: '2026-12-31'
    },
    {
      id: 'u-p3',
      org_id: 'org-p3',
      is_active: false,
      account_status: 'suspended',
      expiration_date: null
    },
    {
      id: 'u-p4',
      org_id: 'org-p4',
      is_active: true,
      account_status: 'active',
      expiration_date: '2026-12-10'
    },
    {
      id: 'u-p5',
      org_id: 'org-p5',
      is_active: true,
      account_status: 'active',
      expiration_date: null
    }
  ];

  const summary = computeAllocatedSeatsSummary(orgs, users, now);
  // Active: Alice (1) + Bob (1) = 2
  // Purchased: Alice (1) + Bob (1) + Suspended (1) + Expired (1) = 4 (Closed & Orphan excluded)
  assert.deepEqual(summary, { allocatedSeats: 2, purchasedSeats: 4 });
});

test('computeAllocatedSeatsSummary combines Enterprise allocated seats and active Personal self-seats accurately', () => {
  const now = new Date('2026-12-14T18:00:00Z');
  const orgs: SeatCapacityOrganizationInput[] = [
    {
      id: 'org-ent-1',
      name: 'Acme Enterprise',
      org_type: 'Enterprise',
      status: 'active',
      owner_user_id: 'u-e1',
      active_license_count: 2,
      subscription: { status: 'active', purchased_licenses: 5 }
    },
    {
      id: 'org-ent-suspended',
      name: 'Paused Enterprise',
      org_type: 'Enterprise',
      status: 'suspended',
      owner_user_id: 'u-e4',
      active_license_count: 2,
      subscription: { status: 'active', purchased_licenses: 4 }
    },
    {
      id: 'org-personal-1',
      name: 'Solo Pro',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: 'u-p1',
      active_license_count: 1,
      subscription: { status: 'active', purchased_licenses: 1 }
    }
  ];

  const users: SeatCapacityUserInput[] = [
    { id: 'u-e1', org_id: 'org-ent-1', is_active: true, account_status: 'active' },
    { id: 'u-e2', org_id: 'org-ent-1', is_active: true, account_status: 'active' },
    { id: 'u-e3', org_id: 'org-ent-1', is_active: true, account_status: 'active' }, // unassigned member
    { id: 'u-e4', org_id: 'org-ent-suspended', is_active: true, account_status: 'active' },
    { id: 'u-p1', org_id: 'org-personal-1', is_active: true, account_status: 'active' }
  ];

  const summary = computeAllocatedSeatsSummary(orgs, users, now);
  // Active: 2 (Acme) + 0 (Paused Ent) + 1 (Solo Pro) = 3
  // Purchased: 5 (Acme) + 4 (Paused Ent) + 1 (Solo Pro) = 10
  assert.deepEqual(summary, { allocatedSeats: 3, purchasedSeats: 10 });
});

test('computeAllocatedSeatsSummary prevents suspended Enterprise members from inflating Active seats even with stale active_license_count', () => {
  const now = new Date('2026-12-14T18:00:00Z');
  const orgs: SeatCapacityOrganizationInput[] = [
    {
      id: 'org-ent-1',
      name: 'Acme Enterprise',
      org_type: 'Enterprise',
      status: 'active',
      owner_user_id: 'u-e1',
      active_license_count: 2, // stale backend count includes suspended u-e2
      subscription: { status: 'active', purchased_licenses: 5 }
    }
  ];

  const users: SeatCapacityUserInput[] = [
    { id: 'u-e1', org_id: 'org-ent-1', is_active: true, account_status: 'active' },
    { id: 'u-e2', org_id: 'org-ent-1', is_active: false, account_status: 'suspended' }
  ];

  const summary = computeAllocatedSeatsSummary(orgs, users, now);
  assert.deepEqual(summary, { allocatedSeats: 1, purchasedSeats: 5 });
});

test('get-platform-entitlement-config returns accurate active_license_count for Personal and Enterprise workspaces', async () => {
  const ADMIN_JWT = 'hdr.admin.sig';
  const adminId = '00000000-0000-4000-8000-000000000001';
  const entUser1 = '00000000-0000-4000-8000-000000000002';
  const entUserSusp = '00000000-0000-4000-8000-000000000003';
  const persActiveId = '00000000-0000-4000-8000-000000000004';
  const persSuspId = '00000000-0000-4000-8000-000000000005';
  const persExpiredId = '00000000-0000-4000-8000-000000000006';

  const entOrgId = '11111111-1111-4111-8111-111111111101';
  const persActiveOrgId = '11111111-1111-4111-8111-111111111102';
  const persSuspOrgId = '11111111-1111-4111-8111-111111111103';
  const persExpOrgId = '11111111-1111-4111-8111-111111111104';

  const h = createAuthAdminHarness({
    authUsers: {
      [ADMIN_JWT]: { id: adminId, email: 'admin@revos.ai' }
    },
    db: {
      profiles: [
        { id: adminId, email: 'admin@revos.ai', role: 'super_admin' }
      ],
      revos_profiles: [
        { id: adminId, role: 'super_admin', is_active: true, account_status: 'active', org_id: entOrgId },
        { id: entUser1, role: 'enterprise_user', is_active: true, account_status: 'active', org_id: entOrgId },
        { id: entUserSusp, role: 'enterprise_user', is_active: false, account_status: 'suspended', org_id: entOrgId },
        { id: persActiveId, role: 'paid_user', is_active: true, account_status: 'active', org_id: persActiveOrgId },
        { id: persSuspId, role: 'free_user', is_active: false, account_status: 'suspended', org_id: persSuspOrgId },
        {
          id: persExpiredId,
          role: 'free_user',
          is_active: true,
          account_status: 'active',
          expiration_date: '2020-01-01',
          org_id: persExpOrgId
        }
      ],
      organizations: [
        { id: entOrgId, name: 'Acme Corp', org_type: 'Enterprise', status: 'active', owner_user_id: adminId },
        { id: persActiveOrgId, name: 'Active Personal', org_type: 'Personal', status: 'active', owner_user_id: persActiveId },
        { id: persSuspOrgId, name: 'Suspended Personal', org_type: 'Personal', status: 'active', owner_user_id: persSuspId },
        { id: persExpOrgId, name: 'Expired Personal', org_type: 'Personal', status: 'active', owner_user_id: persExpiredId }
      ],
      organization_subscriptions: [
        { id: 's1', organization_id: entOrgId, status: 'active', purchased_licenses: 5 },
        { id: 's2', organization_id: persActiveOrgId, status: 'active', purchased_licenses: 1 },
        { id: 's3', organization_id: persSuspOrgId, status: 'active', purchased_licenses: 1 },
        { id: 's4', organization_id: persExpOrgId, status: 'active', purchased_licenses: 1 }
      ],
      organization_memberships: [
        { id: 'm-admin', organization_id: entOrgId, user_id: adminId, membership_role: 'owner', status: 'active' },
        { id: 'm-ent1', organization_id: entOrgId, user_id: entUser1, membership_role: 'member', status: 'active' },
        { id: 'm-ent-susp', organization_id: entOrgId, user_id: entUserSusp, membership_role: 'member', status: 'active' },
        { id: 'm-p1', organization_id: persActiveOrgId, user_id: persActiveId, membership_role: 'owner', status: 'active' },
        { id: 'm-p2', organization_id: persSuspOrgId, user_id: persSuspId, membership_role: 'owner', status: 'active' },
        { id: 'm-p3', organization_id: persExpOrgId, user_id: persExpiredId, membership_role: 'owner', status: 'active' }
      ],
      membership_license_allocations: [
        { id: 'lic-1', organization_id: entOrgId, membership_id: 'm-admin', status: 'active' },
        { id: 'lic-2', organization_id: entOrgId, membership_id: 'm-ent1', status: 'active' },
        { id: 'lic-3', organization_id: entOrgId, membership_id: 'm-ent-susp', status: 'active' }
      ]
    }
  });

  const res = await h.invoke({ action: 'get-platform-entitlement-config' }, ADMIN_JWT);
  assert.equal(res.status, 200);
  const byId = new Map<string, any>((res.data.organizations || []).map((o: any) => [o.id, o]));

  // Enterprise org has 3 license rows, but m-ent-susp user is suspended -> 2 active seats
  assert.equal(byId.get(entOrgId)?.active_license_count, 2);
  // Active Personal workspace -> 1 active seat
  assert.equal(byId.get(persActiveOrgId)?.active_license_count, 1);
  // Suspended Personal workspace -> 0 active seats
  assert.equal(byId.get(persSuspOrgId)?.active_license_count, 0);
  // Expired Personal workspace -> 0 active seats
  assert.equal(byId.get(persExpOrgId)?.active_license_count, 0);
});

test('computeAllocatedSeatsSummary clamps Personal workspace purchased seats to 1 even if DB subscription still carries stale 25 Enterprise seats', () => {
  const now = new Date('2026-12-14T18:00:00Z');
  const orgs: SeatCapacityOrganizationInput[] = [
    {
      id: 'org-paul',
      name: 'Paul Wang Workspace',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: 'u-paul',
      active_license_count: 0,
      subscription: { status: 'active', purchased_licenses: 25 } // stale from prior Enterprise label
    },
    {
      id: 'org-p2',
      name: 'User 2 Workspace',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: 'u-2',
      active_license_count: 1,
      subscription: { status: 'active', purchased_licenses: 1 }
    },
    {
      id: 'org-p3',
      name: 'User 3 Workspace',
      org_type: 'Personal',
      status: 'active',
      owner_user_id: 'u-3',
      active_license_count: 1,
      subscription: { status: 'active', purchased_licenses: 1 }
    }
  ];

  const users: SeatCapacityUserInput[] = [
    { id: 'u-paul', org_id: 'org-paul', is_active: true, account_status: 'active' },
    { id: 'u-2', org_id: 'org-p2', is_active: true, account_status: 'active' },
    { id: 'u-3', org_id: 'org-p3', is_active: true, account_status: 'active' }
  ];

  // Must be 3 / 3 rather than 3 / 27
  assert.deepEqual(computeAllocatedSeatsSummary(orgs, users, now), {
    allocatedSeats: 3,
    purchasedSeats: 3
  });
});

test('update-identity resets purchased_licenses to 1, resets Enterprise plan labels, and removes license allocations when converting Enterprise -> Personal', async () => {
  const ADMIN_JWT = 'hdr.admin.sig';
  const adminId = '00000000-0000-4000-8000-000000000001';
  const targetUserId = '00000000-0000-4000-8000-000000000099';
  const targetOrgId = '11111111-1111-4111-8111-111111111199';

  const h = createAuthAdminHarness({
    authUsers: {
      [ADMIN_JWT]: { id: adminId, email: 'admin@revos.ai' }
    },
    db: {
      profiles: [
        { id: adminId, email: 'admin@revos.ai', role: 'super_admin' },
        { id: targetUserId, email: 'paul.zy.wang@hotmail.com', full_name: 'Paul Wang', role: 'enterprise_user' }
      ],
      revos_profiles: [
        { id: adminId, role: 'super_admin', is_active: true, account_status: 'active' },
        {
          id: targetUserId,
          org_id: targetOrgId,
          role: 'enterprise_user',
          is_active: true,
          account_status: 'active',
          organization_type: 'Enterprise'
        }
      ],
      organizations: [
        {
          id: targetOrgId,
          name: 'Paul Wang Workspace',
          org_type: 'Enterprise',
          status: 'active',
          owner_user_id: targetUserId
        }
      ],
      organization_subscriptions: [
        {
          id: 'sub-paul',
          organization_id: targetOrgId,
          plan_code: 'enterprise_standard',
          plan_name: 'Enterprise Standard',
          status: 'active',
          purchased_licenses: 25
        }
      ],
      membership_license_allocations: [
        {
          id: 'lic-paul',
          organization_id: targetOrgId,
          membership_id: 'mem-paul',
          status: 'active'
        }
      ]
    }
  });

  const res = await h.invoke(
    {
      action: 'update-identity',
      user_id: targetUserId,
      full_name: 'Paul Wang',
      role: 'super_paid_user',
      is_active: true,
      account_status: 'active',
      organization_type: 'Personal'
    },
    ADMIN_JWT
  );

  assert.equal(res.status, 200);
  const sub = h.db.organization_subscriptions.find((s) => s.organization_id === targetOrgId);
  assert.equal(sub?.purchased_licenses, 1);
  assert.equal(sub?.plan_code, 'personal_free');
  assert.equal(sub?.plan_name, 'Personal Workspace');
  assert.equal(
    h.db.membership_license_allocations.filter((l) => l.organization_id === targetOrgId).length,
    0
  );
});

test('RevOSConsole wires Allocated Seats score card and leaves Licenses & Quotas tab as a static placeholder', () => {
  const consoleSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/RevOSConsole.tsx'), 'utf8');
  assert.match(consoleSrc, /computeAllocatedSeatsSummary\(organizationsList,\s*usersList\)/);
  assert.match(consoleSrc, /label:\s*'Allocated Seats'/);
  assert.match(consoleSrc, /value:\s*`\$\{totalSeatsAllocated\}\s*\/\s*\$\{totalSeatsPurchased\}`/);
  assert.match(consoleSrc, /subtext:\s*'Active \/ Purchased capacity'/);
  assert.doesNotMatch(consoleSrc, /ConsoleOrgLicensesPanel/);
  assert.doesNotMatch(consoleSrc, /ConsoleEnterpriseOrgsPanel/);
  assert.match(consoleSrc, /activeTab === 'orgs' &&[\s\S]*?Placeholder/);
  assert.match(consoleSrc, /activeTab === 'licenses' &&[\s\S]*?Placeholder/);
});
