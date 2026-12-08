import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

type Row = Record<string, any>;

const PHASE3_SQL_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261212_uoam_phase3_hierarchy_membership.sql'
);

function createPhase3UoamHarness(options: {
  db?: Record<string, Row[]>;
  authUsers?: Record<string, { id: string; email: string; user_metadata?: Record<string, any> }>;
} = {}) {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/revos-uoam-admin/index.ts'),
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
    organization_invitations: [],
    organization_units: [],
    organization_unit_closure: [],
    membership_reporting_relationships: [],
    membership_reporting_closure: [],
    organization_subscriptions: [],
    organization_engine_entitlements: [],
    membership_license_allocations: [],
    organization_roles: [
      { id: 'r-owner', organization_id: null, role_key: 'org_owner', role_name: 'Organization Owner', default_data_scope: 'organization', is_system_role: true },
      { id: 'r-admin', organization_id: null, role_key: 'org_admin', role_name: 'Organization Administrator', default_data_scope: 'organization', is_system_role: true },
      { id: 'r-dept', organization_id: null, role_key: 'dept_admin', role_name: 'Department Administrator', default_data_scope: 'department', is_system_role: true },
      { id: 'r-mgr', organization_id: null, role_key: 'manager', role_name: 'Manager', default_data_scope: 'hierarchical_descendants', is_system_role: true },
      { id: 'r-mem', organization_id: null, role_key: 'member', role_name: 'Member', default_data_scope: 'personal', is_system_role: true }
    ],
    permissions: [],
    organization_role_permissions: [],
    membership_role_assignments: [],
    organization_audit_events: [],
    ...(options.db || {})
  };

  let authBannedCalls = 0;
  let authDeletedCalls = 0;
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
        return singleMode
          ? { data: saved[0] || null, error: null }
          : { data: saved, error: null };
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
      admin: {
        inviteUserByEmail: async () => ({ data: { user: { id: crypto.randomUUID() } }, error: null }),
        updateUserById: async () => {
          authBannedCalls += 1;
          return { data: {}, error: null };
        },
        deleteUser: async () => {
          authDeletedCalls += 1;
          return { data: {}, error: null };
        }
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
    console,
    crypto,
    process
  });

  vm.runInContext(transformed.code, context);
  assert.ok(capturedHandler, 'Expected revos-uoam-admin serve handler');

  return {
    db,
    getAuthBanCount: () => authBannedCalls,
    getAuthDeleteCount: () => authDeletedCalls,
    invoke: async (body: any, token?: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const req = new Request('https://edge.local/revos-uoam-admin', {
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

test('Phase 3 SQL migration enforces zero-anon invitations, closure rebuilds, cycle guards, and centralized permission helpers', () => {
  const sql = fs.readFileSync(PHASE3_SQL_PATH, 'utf8');

  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.organization_invitations/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.organization_invitations FROM anon/);
  assert.match(sql, /ALTER TABLE public\.organization_invitations ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /uq_org_invitations_pending_email/);
  assert.match(sql, /uq_org_invitations_token_hash/);

  assert.match(sql, /CREATE TRIGGER trg_prevent_org_unit_cycle/);
  assert.match(sql, /CREATE TRIGGER trg_prevent_reporting_cycle/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.rebuild_organization_unit_closure/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.rebuild_membership_reporting_closure/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_move_organization_unit/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_set_reporting_manager/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_resolve_membership_permissions/);
});

test('revos-uoam-admin blocks unauthenticated, cross-org, and non-member super_admin callers while handling invitations & ownership protection', async () => {
  const OWNER_JWT = 'hdr.owner.sig';
  const SOLO_JWT = 'hdr.solo.sig';
  const SUPER_JWT = 'hdr.super.sig';

  const ownerId = '00000000-0000-4000-8000-000000000001';
  const soloId = '00000000-0000-4000-8000-000000000002';
  const superId = '00000000-0000-4000-8000-000000000003';

  const orgAId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const orgBId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const ownerMemId = '11111111-1111-4111-8111-111111111101';

  const h = createPhase3UoamHarness({
    authUsers: {
      [OWNER_JWT]: { id: ownerId, email: 'owner@acme.io' },
      [SOLO_JWT]: { id: soloId, email: 'solo.pro@gmail.com' },
      [SUPER_JWT]: { id: superId, email: 'platform@revos.io' }
    },
    db: {
      profiles: [
        { id: ownerId, email: 'owner@acme.io', full_name: 'Acme Owner', role: 'enterprise_user' },
        { id: soloId, email: 'solo.pro@gmail.com', full_name: 'Solo Pro', role: 'free_user' },
        { id: superId, email: 'platform@revos.io', full_name: 'Platform Admin', role: 'super_admin' }
      ],
      revos_profiles: [
        { id: ownerId, org_id: orgAId, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
        { id: soloId, org_id: orgBId, role: 'free_user', is_active: true, account_status: 'active', organization_type: 'Personal' },
        { id: superId, org_id: null, role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Enterprise' }
      ],
      organizations: [
        { id: orgAId, name: 'Acme Corp', org_type: 'Enterprise', status: 'active', owner_user_id: ownerId, retention_days: 7 },
        { id: orgBId, name: 'Solo Personal', org_type: 'Personal', status: 'active', owner_user_id: soloId, retention_days: 7 }
      ],
      organization_memberships: [
        { id: ownerMemId, organization_id: orgAId, user_id: ownerId, membership_role: 'owner', status: 'active' },
        { id: '22222222-2222-4222-8222-222222222202', organization_id: orgBId, user_id: soloId, membership_role: 'owner', status: 'active' }
      ],
      organization_subscriptions: [
        { id: 'sub-a', organization_id: orgAId, status: 'active', purchased_licenses: 10 }
      ]
    }
  });

  // 1. Missing/anon JWT => 401
  const noAuth = await h.invoke({ action: 'get-organization-details', organization_id: orgAId });
  assert.equal(noAuth.status, 401);
  const anonAuth = await h.invoke({ action: 'get-organization-details', organization_id: orgAId }, 'test-anon-key');
  assert.equal(anonAuth.status, 401);

  // 2. Super Admin without membership in Org A cannot inspect Org A details (403)
  const superBlocked = await h.invoke({ action: 'get-organization-details', organization_id: orgAId }, SUPER_JWT);
  assert.equal(superBlocked.status, 403);
  assert.equal(superBlocked.data.code, 'ORGANIZATION_ACCESS_DENIED');

  // 3. Cross-org user (Solo) cannot access Org A (403)
  const crossOrgBlocked = await h.invoke({ action: 'list-organization-members', organization_id: orgAId }, SOLO_JWT);
  assert.equal(crossOrgBlocked.status, 403);

  // 4. Personal org cannot invite external members (403 PERSONAL_ORG_SINGLE_MEMBER)
  const personalInvite = await h.invoke(
    { action: 'invite-organization-member', organization_id: orgBId, email: 'colleague@gmail.com' },
    SOLO_JWT
  );
  assert.equal(personalInvite.status, 403);
  assert.equal(personalInvite.data.code, 'PERSONAL_ORG_SINGLE_MEMBER');

  // 5. Invite existing Solo user into Acme Corp, block duplicate invite, verify token hash & acceptance reuse of global identity
  const invRes = await h.invoke(
    {
      action: 'invite-organization-member',
      organization_id: orgAId,
      email: 'solo.pro@gmail.com',
      role_key: 'manager',
      allocate_seat_license: true
    },
    OWNER_JWT
  );
  assert.equal(invRes.status, 200);
  assert.equal(invRes.data.existing_identity_found, true);
  assert.ok(invRes.data.invite_token);
  const rawToken = invRes.data.invite_token;
  assert.equal(h.db.organization_invitations.length, 1);
  assert.notEqual(h.db.organization_invitations[0].token_hash, rawToken);

  const dupInvite = await h.invoke(
    { action: 'invite-organization-member', organization_id: orgAId, email: 'solo.pro@gmail.com' },
    OWNER_JWT
  );
  assert.equal(dupInvite.status, 409);
  assert.equal(dupInvite.data.code, 'INVITATION_ALREADY_PENDING');

  // Wrong email cannot accept
  const wrongAccept = await h.invoke({ action: 'accept-organization-invitation', invite_token: rawToken }, OWNER_JWT);
  assert.equal(wrongAccept.status, 403);
  assert.equal(wrongAccept.data.code, 'INVITATION_EMAIL_MISMATCH');

  // Matching user accepts -> gets active membership in Org A while retaining global identity + Personal Org B
  const goodAccept = await h.invoke({ action: 'accept-organization-invitation', invite_token: rawToken }, SOLO_JWT);
  assert.equal(goodAccept.status, 200);
  assert.equal(goodAccept.data.status, 'accepted');
  assert.equal(goodAccept.data.role_key, 'manager');
  assert.equal(goodAccept.data.license_allocated, true);
  const soloAcmeMemId = goodAccept.data.membership.id;

  // 6. Suspending Solo's membership in Acme suspends ONLY membership, NEVER global Auth or Personal Org
  const suspRes = await h.invoke(
    { action: 'set-organization-member-status', organization_id: orgAId, membership_id: soloAcmeMemId, status: 'suspended' },
    OWNER_JWT
  );
  assert.equal(suspRes.status, 200);
  assert.equal(suspRes.data.membership.status, 'suspended');
  assert.equal(h.getAuthBanCount(), 0);
  assert.equal(h.getAuthDeleteCount(), 0);
  assert.equal(h.db.revos_profiles.find((r) => r.id === soloId)?.is_active, true);

  // Suspended membership immediately loses Org A access while keeping Personal Org B access
  const lostOrgA = await h.invoke({ action: 'get-organization-details', organization_id: orgAId }, SOLO_JWT);
  assert.equal(lostOrgA.status, 403);
  const stillHasOrgB = await h.invoke({ action: 'get-organization-details', organization_id: orgBId }, SOLO_JWT);
  assert.equal(stillHasOrgB.status, 200);

  // 7. Last active Organization Owner cannot be suspended/deactivated until ownership is transferred
  const lastOwnerBlock = await h.invoke(
    { action: 'set-organization-member-status', organization_id: orgAId, membership_id: ownerMemId, status: 'deactivated' },
    OWNER_JWT
  );
  assert.equal(lastOwnerBlock.status, 409);
  assert.equal(lastOwnerBlock.data.code, 'LAST_OWNER_PROTECTION');

  // Reactivate Solo and transfer ownership cleanly
  await h.invoke(
    { action: 'set-organization-member-status', organization_id: orgAId, membership_id: soloAcmeMemId, status: 'active' },
    OWNER_JWT
  );
  const transferRes = await h.invoke(
    { action: 'transfer-organization-ownership', organization_id: orgAId, target_membership_id: soloAcmeMemId },
    OWNER_JWT
  );
  assert.equal(transferRes.status, 200);
  assert.equal(h.db.organizations.find((o) => o.id === orgAId)?.owner_user_id, soloId);
});

test('Organizational Unit Hierarchy supports multi-level trees, safe subtree moves, cycle rejection, and dept_admin subtree scoping', async () => {
  const OWNER_JWT = 'hdr.owner.sig';
  const DEPT_JWT = 'hdr.dept.sig';
  const ownerId = '00000000-0000-4000-8000-000000000011';
  const deptAdminId = '00000000-0000-4000-8000-000000000012';
  const orgId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const ownerMemId = '11111111-1111-4111-8111-111111111011';
  const deptMemId = '11111111-1111-4111-8111-111111111012';

  const h = createPhase3UoamHarness({
    authUsers: {
      [OWNER_JWT]: { id: ownerId, email: 'owner@corp.io' },
      [DEPT_JWT]: { id: deptAdminId, email: 'dept@corp.io' }
    },
    db: {
      profiles: [
        { id: ownerId, email: 'owner@corp.io', full_name: 'Owner', role: 'enterprise_user' },
        { id: deptAdminId, email: 'dept@corp.io', full_name: 'Dept Admin', role: 'enterprise_user' }
      ],
      organizations: [{ id: orgId, name: 'Global Corp', org_type: 'Enterprise', status: 'active', owner_user_id: ownerId }],
      organization_memberships: [
        { id: ownerMemId, organization_id: orgId, user_id: ownerId, membership_role: 'owner', status: 'active' },
        { id: deptMemId, organization_id: orgId, user_id: deptAdminId, membership_role: 'member', status: 'active' }
      ],
      membership_role_assignments: [
        { id: 'mra-1', organization_id: orgId, membership_id: ownerMemId, role_id: 'r-owner' },
        { id: 'mra-2', organization_id: orgId, membership_id: deptMemId, role_id: 'r-dept' }
      ]
    }
  });

  // Create 2 Business Units + Department + Team (4-level depth supported flexibly)
  const buSales = await h.invoke(
    { action: 'create-organization-unit', organization_id: orgId, name: 'Sales BU', unit_type: 'business_unit' },
    OWNER_JWT
  );
  const buRevOps = await h.invoke(
    { action: 'create-organization-unit', organization_id: orgId, name: 'RevOps BU', unit_type: 'business_unit' },
    OWNER_JWT
  );
  assert.equal(buSales.status, 200);
  const deptNa = await h.invoke(
    {
      action: 'create-organization-unit',
      organization_id: orgId,
      name: 'North America Dept',
      unit_type: 'department',
      parent_unit_id: buSales.data.unit.id,
      manager_membership_id: deptMemId
    },
    OWNER_JWT
  );
  assert.equal(deptNa.status, 200);

  const teamEnt = await h.invoke(
    {
      action: 'create-organization-unit',
      organization_id: orgId,
      name: 'Enterprise Team',
      unit_type: 'team',
      parent_unit_id: deptNa.data.unit.id
    },
    OWNER_JWT
  );
  assert.equal(teamEnt.status, 200);

  // Dept Admin can create a sub-team inside North America Dept, but blocked from creating under RevOps BU
  const subTeamOk = await h.invoke(
    {
      action: 'create-organization-unit',
      organization_id: orgId,
      name: 'MidMarket Pod',
      unit_type: 'team',
      parent_unit_id: deptNa.data.unit.id
    },
    DEPT_JWT
  );
  assert.equal(subTeamOk.status, 200);

  const outOfScopeCreate = await h.invoke(
    {
      action: 'create-organization-unit',
      organization_id: orgId,
      name: 'Shadow Team',
      unit_type: 'team',
      parent_unit_id: buRevOps.data.unit.id
    },
    DEPT_JWT
  );
  assert.equal(outOfScopeCreate.status, 403);

  // Assign deptMemId to teamEnt so member count aggregates up the hierarchy
  await h.invoke(
    {
      action: 'update-organization-member',
      organization_id: orgId,
      membership_id: deptMemId,
      organizational_unit_id: teamEnt.data.unit.id
    },
    OWNER_JWT
  );

  // Reject circular move: Sales BU -> Team Ent
  const cycleMove = await h.invoke(
    {
      action: 'move-organization-unit',
      organization_id: orgId,
      unit_id: buSales.data.unit.id,
      new_parent_unit_id: teamEnt.data.unit.id
    },
    OWNER_JWT
  );
  assert.equal(cycleMove.status, 409);
  assert.equal(cycleMove.data.code, 'INVALID_HIERARCHY_MOVE');

  // Preview move: North America Dept -> RevOps BU
  const preview = await h.invoke(
    {
      action: 'preview-organization-unit-move',
      organization_id: orgId,
      unit_id: deptNa.data.unit.id,
      new_parent_unit_id: buRevOps.data.unit.id
    },
    OWNER_JWT
  );
  assert.equal(preview.status, 200);
  assert.equal(preview.data.preview.affected_descendant_units, 2);
  assert.equal(preview.data.preview.affected_memberships, 1);

  // Execute move atomically & verify closure edges updated
  const moveRes = await h.invoke(
    {
      action: 'move-organization-unit',
      organization_id: orgId,
      unit_id: deptNa.data.unit.id,
      new_parent_unit_id: buRevOps.data.unit.id
    },
    OWNER_JWT
  );
  assert.equal(moveRes.status, 200);

  const treeRes = await h.invoke({ action: 'get-organization-hierarchy', organization_id: orgId }, OWNER_JWT);
  assert.equal(treeRes.status, 200);
  const edges = treeRes.data.closure_edges;
  assert.ok(
    edges.some((e: any) => e.ancestor_unit_id === buRevOps.data.unit.id && e.descendant_unit_id === teamEnt.data.unit.id && e.depth === 2),
    'Expected RevOps BU -> Enterprise Team closure at depth 2 after subtree move'
  );
  assert.ok(
    !edges.some((e: any) => e.ancestor_unit_id === buSales.data.unit.id && e.descendant_unit_id === teamEnt.data.unit.id),
    'Old Sales BU -> Enterprise Team closure edge must be removed after move'
  );

  // Block archiving unit that still has active child units or assigned members
  const archiveBlocked = await h.invoke(
    { action: 'archive-organization-unit', organization_id: orgId, unit_id: teamEnt.data.unit.id },
    OWNER_JWT
  );
  assert.equal(archiveBlocked.status, 409);
  assert.equal(archiveBlocked.data.code, 'UNIT_NOT_EMPTY');
});

test('Reporting Hierarchy operates independently of org units, blocks cycles, preserves memberships on unlink, and scopes Manager view', async () => {
  const OWNER_JWT = 'hdr.owner.sig';
  const MGR_A_JWT = 'hdr.mgra.sig';

  const ownerId = '00000000-0000-4000-8000-000000000021';
  const mgrAId = '00000000-0000-4000-8000-000000000022';
  const repAId = '00000000-0000-4000-8000-000000000023';
  const repBId = '00000000-0000-4000-8000-000000000024';

  const orgId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const dirMemId = '11111111-1111-4111-8111-111111111021';
  const mgrAMemId = '11111111-1111-4111-8111-111111111022';
  const repAMemId = '11111111-1111-4111-8111-111111111023';
  const repBMemId = '11111111-1111-4111-8111-111111111024';

  const h = createPhase3UoamHarness({
    authUsers: {
      [OWNER_JWT]: { id: ownerId, email: 'vp@corp.io' },
      [MGR_A_JWT]: { id: mgrAId, email: 'mgra@corp.io' }
    },
    db: {
      profiles: [
        { id: ownerId, email: 'vp@corp.io', full_name: 'VP Sales' },
        { id: mgrAId, email: 'mgra@corp.io', full_name: 'Manager A' },
        { id: repAId, email: 'repa@corp.io', full_name: 'Rep A' },
        { id: repBId, email: 'repb@corp.io', full_name: 'Rep B' }
      ],
      organizations: [{ id: orgId, name: 'Sales Corp', org_type: 'Enterprise', status: 'active', owner_user_id: ownerId }],
      organization_memberships: [
        { id: dirMemId, organization_id: orgId, user_id: ownerId, membership_role: 'owner', status: 'active' },
        { id: mgrAMemId, organization_id: orgId, user_id: mgrAId, membership_role: 'member', status: 'active' },
        { id: repAMemId, organization_id: orgId, user_id: repAId, membership_role: 'member', status: 'active' },
        { id: repBMemId, organization_id: orgId, user_id: repBId, membership_role: 'member', status: 'active' }
      ],
      membership_role_assignments: [
        { id: 'm1', organization_id: orgId, membership_id: dirMemId, role_id: 'r-owner' },
        { id: 'm2', organization_id: orgId, membership_id: mgrAMemId, role_id: 'r-mgr' },
        { id: 'm3', organization_id: orgId, membership_id: repAMemId, role_id: 'r-mem' },
        { id: 'm4', organization_id: orgId, membership_id: repBMemId, role_id: 'r-mem' }
      ]
    }
  });

  // Build VP -> Manager A -> Rep A; Manager B branch: VP -> Rep B
  assert.equal(
    (await h.invoke({ action: 'assign-reporting-manager', organization_id: orgId, membership_id: mgrAMemId, manager_membership_id: dirMemId }, OWNER_JWT)).status,
    200
  );
  assert.equal(
    (await h.invoke({ action: 'assign-reporting-manager', organization_id: orgId, membership_id: repAMemId, manager_membership_id: mgrAMemId }, OWNER_JWT)).status,
    200
  );
  assert.equal(
    (await h.invoke({ action: 'assign-reporting-manager', organization_id: orgId, membership_id: repBMemId, manager_membership_id: dirMemId }, OWNER_JWT)).status,
    200
  );

  // Self-reporting rejected (400)
  const selfRep = await h.invoke(
    { action: 'assign-reporting-manager', organization_id: orgId, membership_id: mgrAMemId, manager_membership_id: mgrAMemId },
    OWNER_JWT
  );
  assert.equal(selfRep.status, 400);
  assert.equal(selfRep.data.code, 'SELF_REPORTING_PROHIBITED');

  // Circular reporting rejected (VP reporting to Rep A => cycle)
  const cycleRep = await h.invoke(
    { action: 'assign-reporting-manager', organization_id: orgId, membership_id: dirMemId, manager_membership_id: repAMemId },
    OWNER_JWT
  );
  assert.equal(cycleRep.status, 409);
  assert.equal(cycleRep.data.code, 'CIRCULAR_REPORTING_DETECTED');

  // Manager A sees strictly their own subtree (Manager A + Rep A), NEVER sibling Rep B or VP
  const mgrView = await h.invoke({ action: 'get-reporting-hierarchy', organization_id: orgId }, MGR_A_JWT);
  assert.equal(mgrView.status, 200);
  assert.equal(mgrView.data.scope, 'hierarchical_descendants');
  const visibleIds = new Set(mgrView.data.nodes.map((n: any) => n.membership_id));
  assert.ok(visibleIds.has(mgrAMemId) && visibleIds.has(repAMemId));
  assert.ok(!visibleIds.has(repBMemId), 'Manager A must not see unrelated sibling branch Rep B');
  assert.ok(!visibleIds.has(dirMemId));

  // Remove reporting manager preserves both memberships active
  const unlinkRes = await h.invoke(
    { action: 'remove-reporting-manager', organization_id: orgId, membership_id: repAMemId },
    OWNER_JWT
  );
  assert.equal(unlinkRes.status, 200);
  assert.equal(h.db.organization_memberships.find((m) => m.id === repAMemId)?.status, 'active');

  // Audit log records every structural & membership event cleanly
  const auditRes = await h.invoke({ action: 'list-organization-audit-events', organization_id: orgId }, OWNER_JWT);
  assert.equal(auditRes.status, 200);
  assert.ok(auditRes.data.events.some((e: any) => e.event_type === 'reporting.manager_assigned'));
  assert.ok(auditRes.data.events.some((e: any) => e.event_type === 'reporting.manager_removed'));
});
