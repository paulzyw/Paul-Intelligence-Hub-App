import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

type Row = Record<string, any>;

const readWorkspaceFile = (relPath: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');

const SYSTEM_ROLES: Row[] = [
  { id: 'role-owner', organization_id: null, role_key: 'org_owner', role_name: 'Organization Owner', default_data_scope: 'organization', is_system_role: true },
  { id: 'role-admin', organization_id: null, role_key: 'org_admin', role_name: 'Organization Administrator', default_data_scope: 'organization', is_system_role: true },
  { id: 'role-dept', organization_id: null, role_key: 'dept_admin', role_name: 'Department Administrator', default_data_scope: 'department', is_system_role: true },
  { id: 'role-mgr', organization_id: null, role_key: 'manager', role_name: 'Manager', default_data_scope: 'hierarchical_descendants', is_system_role: true },
  { id: 'role-mem', organization_id: null, role_key: 'member', role_name: 'Member', default_data_scope: 'personal', is_system_role: true }
];

function createEdgeHarness(
  edgeFileRelPath: string,
  sharedDb: Record<string, Row[]>,
  authUsers: Record<string, { id: string; email: string; user_metadata?: Record<string, any> }>,
  options?: { geminiResponseText?: string }
) {
  const source = readWorkspaceFile(edgeFileRelPath);
  const transformed = esbuild.transformSync(source, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022'
  });

  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;
  let geminiCallCount = 0;

  const enrichRow = (table: string, row: Row, selectClause: string): Row => {
    const out = { ...row };
    if (table === 'membership_role_assignments' && selectClause.includes('organization_roles')) {
      const role = (sharedDb.organization_roles || []).find((r) => r.id === row.role_id) || null;
      out.organization_roles = role ? { role_key: role.role_key, role_name: role.role_name } : null;
    }
    if (table === 'mql_leads' && selectClause.includes('mql_campaigns')) {
      const camp = (sharedDb.mql_campaigns || []).find((c) => c.id === row.campaign_id) || null;
      out.mql_campaigns = camp;
    }
    if (
      (table === 'sql_assessments' || table === 'opportunity_qualification_sessions') &&
      selectClause.includes('opportunities')
    ) {
      const opp = (sharedDb.opportunities || []).find((o) => o.id === row.opportunity_id) || null;
      out.opportunities = opp;
    }
    return out;
  };

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let selectClause = '*';
    let selectOpts: { count?: string; head?: boolean } | undefined;
    let payload: any = null;
    let onConflictCols: string[] = ['id'];
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitCount: number | null = null;
    if (!sharedDb[table]) sharedDb[table] = [];

    const run = async (singleMode?: 'single' | 'maybeSingle') => {
      const rows = sharedDb[table];
      if (action === 'insert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((r) => ({
          id: r.id || crypto.randomUUID(),
          created_at: r.created_at || new Date().toISOString(),
          ...r
        }));
        rows.push(...list);
        return singleMode
          ? { data: list[0] ? enrichRow(table, list[0], selectClause) : null, error: null }
          : { data: list.map((r) => enrichRow(table, r, selectClause)), error: null };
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
          ? { data: saved[0] ? enrichRow(table, saved[0], selectClause) : null, error: null }
          : { data: saved.map((r) => enrichRow(table, r, selectClause)), error: null };
      }
      if (action === 'update') {
        const matched = rows.filter((r) => filters.every((f) => f(r)));
        matched.forEach((r) => Object.assign(r, payload));
        return singleMode
          ? { data: matched[0] ? enrichRow(table, matched[0], selectClause) : null, error: null }
          : { data: matched.map((r) => enrichRow(table, r, selectClause)), error: null };
      }
      if (action === 'delete') {
        sharedDb[table] = rows.filter((r) => !filters.every((f) => f(r)));
        return { data: null, error: null };
      }

      let matched = rows
        .filter((r) => filters.every((f) => f(r)))
        .map((r) => enrichRow(table, r, selectClause));

      if (orderCol) {
        matched.sort((a, b) => {
          const av = a[orderCol!] ?? '';
          const bv = b[orderCol!] ?? '';
          if (av === bv) return 0;
          return orderAsc ? (av > bv ? 1 : -1) : av < bv ? 1 : -1;
        });
      }
      if (limitCount !== null) {
        matched = matched.slice(0, limitCount);
      }

      if (selectOpts?.head) {
        return { data: null, count: matched.length, error: null };
      }
      if (singleMode === 'single') {
        return matched[0]
          ? { data: matched[0], error: null }
          : { data: null, error: { message: 'Not found' } };
      }
      if (singleMode === 'maybeSingle') {
        return { data: matched[0] || null, error: null };
      }
      return { data: matched, count: matched.length, error: null };
    };

    const builder: any = {
      select: (cols?: string, opts?: { count?: string; head?: boolean }) => {
        if (cols) selectClause = cols;
        if (opts) selectOpts = opts;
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
      or: () => builder,
      order: (col: string, opts?: { ascending?: boolean }) => {
        orderCol = col;
        orderAsc = opts?.ascending !== false;
        return builder;
      },
      limit: (n: number) => {
        limitCount = n;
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
    rpc: async (fnName: string, params: Record<string, any> = {}) => {
      if (fnName === 'check_gemini_quota_access') {
        return {
          data: {
            allowed: true,
            code: 'ALLOWED',
            http_status: 200,
            monthly_used: 0,
            monthly_limit: 5000,
            monthly_remaining: 5000,
            daily_used: 0,
            daily_limit: 1000,
            daily_remaining: 1000
          },
          error: null
        };
      }
      if (fnName === 'record_gemini_usage') {
        return { data: null, error: null };
      }
      if (fnName === 'verify_revos_authorization') {
        // Fall back to explicit table-driven chain checks unless cross-org test needs RPC verdict
        const uid = String(params.p_user_id || '');
        const reqOrgId = params.p_organization_id ? String(params.p_organization_id) : null;
        if (reqOrgId) {
          const mem = (sharedDb.organization_memberships || []).find(
            (m) => m.organization_id === reqOrgId && m.user_id === uid && m.status === 'active'
          );
          if (!mem) {
            return {
              data: {
                authorized: false,
                http_status: 403,
                code: 'ORGANIZATION_ACCESS_DENIED',
                message: 'Forbidden: active membership required for this organization.'
              },
              error: null
            };
          }
          return { data: { authorized: true, http_status: 200, org_id: reqOrgId }, error: null };
        }
        return { data: null, error: { message: 'rpc_mock_fallback' } };
      }
      return { data: null, error: { message: 'rpc_mock_fallback' } };
    },
    auth: {
      getUser: async (token: string) => {
        const u = authUsers[token];
        if (!u) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user: u }, error: null };
      },
      admin: {
        inviteUserByEmail: async () => ({ data: { user: { id: crypto.randomUUID() } }, error: null }),
        updateUserById: async () => ({ data: {}, error: null }),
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
            generateContent: async () => {
              geminiCallCount += 1;
              return {
                text: options?.geminiResponseText || '{}',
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
  assert.ok(capturedHandler, `Expected serve handler in ${edgeFileRelPath}`);

  return {
    getGeminiCallCount: () => geminiCallCount,
    invoke: async (body: any, token?: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const req = new Request(`https://edge.local/${edgeFileRelPath}`, {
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

/**
 * Builds the canonical Phase 6 Enterprise Org fixture:
 * - Org A (Active Enterprise) with:
 *   - Org Owner
 *   - Dept Admin (Heads Sales Div)
 *   - VP / Sales Director (manager over 3 Sales Managers: mgr1, mgr2, mgr3)
 *   - Sales Manager 1 (owns 3 pipeline opps + leads + 1 strategy)
 *   - Sales Manager 2 (owns 3 pipeline opps + leads)
 *   - Sales Manager 3 (owns 3 pipeline opps)
 *   - Individual Member (unit member under Sales Div)
 * - Org B with Org B Member for cross-org isolation assertions
 */
function buildPhase6EnterpriseFixture() {
  const TOKENS = {
    orgOwner: 'hdr.owner.sig',
    deptAdmin: 'hdr.dept.sig',
    vp: 'hdr.vp.sig',
    mgr1: 'hdr.mgr1.sig',
    mgr2: 'hdr.mgr2.sig',
    mgr3: 'hdr.mgr3.sig',
    member: 'hdr.member.sig',
    orgBUser: 'hdr.orgb.sig'
  };

  const IDS = {
    orgA: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    orgB: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    units: {
      salesDiv: 'uuuuuuuu-0001-4000-8000-000000000001',
      eastTeam: 'uuuuuuuu-0002-4000-8000-000000000002',
      westTeam: 'uuuuuuuu-0003-4000-8000-000000000003',
      centralTeam: 'uuuuuuuu-0004-4000-8000-000000000004',
      orgBUnit: 'uuuuuuuu-0009-4000-8000-000000000009'
    },
    users: {
      orgOwner: '00000000-0000-4000-8000-000000000001',
      deptAdmin: '00000000-0000-4000-8000-000000000002',
      vp: '00000000-0000-4000-8000-000000000003',
      mgr1: '00000000-0000-4000-8000-000000000004',
      mgr2: '00000000-0000-4000-8000-000000000005',
      mgr3: '00000000-0000-4000-8000-000000000006',
      member: '00000000-0000-4000-8000-000000000007',
      orgBUser: '00000000-0000-4000-8000-000000000008'
    },
    mems: {
      orgOwner: '11111111-1111-4111-8111-111111111101',
      deptAdmin: '11111111-1111-4111-8111-111111111102',
      vp: '11111111-1111-4111-8111-111111111103',
      mgr1: '11111111-1111-4111-8111-111111111104',
      mgr2: '11111111-1111-4111-8111-111111111105',
      mgr3: '11111111-1111-4111-8111-111111111106',
      member: '11111111-1111-4111-8111-111111111107',
      orgBUser: '11111111-1111-4111-8111-111111111108'
    }
  };

  const authUsers: Record<string, { id: string; email: string }> = {
    [TOKENS.orgOwner]: { id: IDS.users.orgOwner, email: 'owner@orga.io' },
    [TOKENS.deptAdmin]: { id: IDS.users.deptAdmin, email: 'dept@orga.io' },
    [TOKENS.vp]: { id: IDS.users.vp, email: 'vp@orga.io' },
    [TOKENS.mgr1]: { id: IDS.users.mgr1, email: 'mgr1@orga.io' },
    [TOKENS.mgr2]: { id: IDS.users.mgr2, email: 'mgr2@orga.io' },
    [TOKENS.mgr3]: { id: IDS.users.mgr3, email: 'mgr3@orga.io' },
    [TOKENS.member]: { id: IDS.users.member, email: 'member@orga.io' },
    [TOKENS.orgBUser]: { id: IDS.users.orgBUser, email: 'user@orgb.io' }
  };

  const allOrgAMembers = [
    { id: IDS.mems.orgOwner, userId: IDS.users.orgOwner, unitId: IDS.units.salesDiv, legacy: 'owner', roleId: 'role-owner', reportsTo: null },
    { id: IDS.mems.deptAdmin, userId: IDS.users.deptAdmin, unitId: IDS.units.salesDiv, legacy: 'member', roleId: 'role-dept', reportsTo: IDS.mems.orgOwner },
    { id: IDS.mems.vp, userId: IDS.users.vp, unitId: IDS.units.salesDiv, legacy: 'member', roleId: 'role-mgr', reportsTo: IDS.mems.deptAdmin },
    { id: IDS.mems.mgr1, userId: IDS.users.mgr1, unitId: IDS.units.eastTeam, legacy: 'member', roleId: 'role-mgr', reportsTo: IDS.mems.vp },
    { id: IDS.mems.mgr2, userId: IDS.users.mgr2, unitId: IDS.units.westTeam, legacy: 'member', roleId: 'role-mgr', reportsTo: IDS.mems.vp },
    { id: IDS.mems.mgr3, userId: IDS.users.mgr3, unitId: IDS.units.centralTeam, legacy: 'member', roleId: 'role-mgr', reportsTo: IDS.mems.vp },
    { id: IDS.mems.member, userId: IDS.users.member, unitId: IDS.units.eastTeam, legacy: 'member', roleId: 'role-mem', reportsTo: IDS.mems.mgr1 }
  ];

  // Build 9 opportunities (3 per Sales Manager)
  const pipelineOpps: Row[] = [];
  const mgrConfigs = [
    { memId: IDS.mems.mgr1, userId: IDS.users.mgr1, unitId: IDS.units.eastTeam, prefix: 'East' },
    { memId: IDS.mems.mgr2, userId: IDS.users.mgr2, unitId: IDS.units.westTeam, prefix: 'West' },
    { memId: IDS.mems.mgr3, userId: IDS.users.mgr3, unitId: IDS.units.centralTeam, prefix: 'Central' }
  ];
  mgrConfigs.forEach((m, mIdx) => {
    for (let i = 1; i <= 3; i++) {
      pipelineOpps.push({
        id: `33333333-000${mIdx + 1}-4000-8000-00000000000${i}`,
        pipeline_id: `PIPE_${m.prefix.toUpperCase()}_${i}`,
        org_id: IDS.orgA,
        owner_membership_id: m.memId,
        organizational_unit_id: m.unitId,
        created_by: m.userId,
        customer_name: `${m.prefix} Corp ${i}`,
        opportunity_name: `${m.prefix} Expansion ${i}`,
        deal_value: 250_000,
        currency: 'USD',
        pipeline_stage: 'Proposal',
        sales_stage: 'Defined Opportunity',
        lifecycle_status: 'ACTIVE',
        created_at: new Date(2026, 0, i + mIdx * 3).toISOString()
      });
    }
  });

  const db: Record<string, Row[]> = {
    organizations: [
      { id: IDS.orgA, name: 'Enterprise Alpha', org_type: 'Enterprise', status: 'active' },
      { id: IDS.orgB, name: 'Enterprise Beta', org_type: 'Enterprise', status: 'active' }
    ],
    organization_subscriptions: [
      { id: 'sub-a', organization_id: IDS.orgA, status: 'active', org_ai_credit_pool: 10000, org_ai_credits_used: 0 },
      { id: 'sub-b', organization_id: IDS.orgB, status: 'active', org_ai_credit_pool: 10000, org_ai_credits_used: 0 }
    ],
    organization_engine_entitlements: [],
    organization_roles: [...SYSTEM_ROLES],
    revos_profiles: [
      ...allOrgAMembers.map((m) => ({
        id: m.userId,
        role: 'enterprise_user',
        is_active: true,
        account_status: 'active',
        org_id: IDS.orgA,
        organization_type: 'Enterprise'
      })),
      {
        id: IDS.users.orgBUser,
        role: 'enterprise_user',
        is_active: true,
        account_status: 'active',
        org_id: IDS.orgB,
        organization_type: 'Enterprise'
      }
    ],
    profiles: [
      ...allOrgAMembers.map((m) => ({ id: m.userId, role: 'enterprise_user' })),
      { id: IDS.users.orgBUser, role: 'enterprise_user' }
    ],
    organization_units: [
      { id: IDS.units.salesDiv, organization_id: IDS.orgA, name: 'Global Sales', status: 'active', manager_membership_id: IDS.mems.deptAdmin },
      { id: IDS.units.eastTeam, organization_id: IDS.orgA, parent_unit_id: IDS.units.salesDiv, name: 'East Sales', status: 'active', manager_membership_id: IDS.mems.mgr1 },
      { id: IDS.units.westTeam, organization_id: IDS.orgA, parent_unit_id: IDS.units.salesDiv, name: 'West Sales', status: 'active', manager_membership_id: IDS.mems.mgr2 },
      { id: IDS.units.centralTeam, organization_id: IDS.orgA, parent_unit_id: IDS.units.salesDiv, name: 'Central Sales', status: 'active', manager_membership_id: IDS.mems.mgr3 }
    ],
    organization_unit_closure: [
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.units.salesDiv, descendant_unit_id: IDS.units.salesDiv, depth: 0 },
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.units.salesDiv, descendant_unit_id: IDS.units.eastTeam, depth: 1 },
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.units.salesDiv, descendant_unit_id: IDS.units.westTeam, depth: 1 },
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.units.salesDiv, descendant_unit_id: IDS.units.centralTeam, depth: 1 },
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.units.eastTeam, descendant_unit_id: IDS.units.eastTeam, depth: 0 },
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.units.westTeam, descendant_unit_id: IDS.units.westTeam, depth: 0 },
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.units.centralTeam, descendant_unit_id: IDS.units.centralTeam, depth: 0 }
    ],
    organization_memberships: [
      ...allOrgAMembers.map((m) => ({
        id: m.id,
        organization_id: IDS.orgA,
        user_id: m.userId,
        organizational_unit_id: m.unitId,
        membership_role: m.legacy,
        reports_to_membership_id: m.reportsTo,
        status: 'active'
      })),
      {
        id: IDS.mems.orgBUser,
        organization_id: IDS.orgB,
        user_id: IDS.users.orgBUser,
        organizational_unit_id: IDS.units.orgBUnit,
        membership_role: 'member',
        status: 'active'
      }
    ],
    membership_license_allocations: [
      ...allOrgAMembers.map((m) => ({
        id: `lic-${m.id}`,
        organization_id: IDS.orgA,
        membership_id: m.id,
        status: 'active'
      })),
      {
        id: `lic-${IDS.mems.orgBUser}`,
        organization_id: IDS.orgB,
        membership_id: IDS.mems.orgBUser,
        status: 'active'
      }
    ],
    membership_role_assignments: [
      ...allOrgAMembers.map((m) => ({
        id: `mra-${m.id}`,
        organization_id: IDS.orgA,
        membership_id: m.id,
        role_id: m.roleId
      })),
      {
        id: `mra-${IDS.mems.orgBUser}`,
        organization_id: IDS.orgB,
        membership_id: IDS.mems.orgBUser,
        role_id: 'role-mem'
      }
    ],
    membership_reporting_closure: [
      // Self entries
      ...allOrgAMembers.map((m) => ({
        organization_id: IDS.orgA,
        ancestor_membership_id: m.id,
        descendant_membership_id: m.id,
        depth: 0
      })),
      // VP manages mgr1, mgr2, mgr3, member
      { organization_id: IDS.orgA, ancestor_membership_id: IDS.mems.vp, descendant_membership_id: IDS.mems.mgr1, depth: 1 },
      { organization_id: IDS.orgA, ancestor_membership_id: IDS.mems.vp, descendant_membership_id: IDS.mems.mgr2, depth: 1 },
      { organization_id: IDS.orgA, ancestor_membership_id: IDS.mems.vp, descendant_membership_id: IDS.mems.mgr3, depth: 1 },
      { organization_id: IDS.orgA, ancestor_membership_id: IDS.mems.vp, descendant_membership_id: IDS.mems.member, depth: 2 },
      // mgr1 manages member
      { organization_id: IDS.orgA, ancestor_membership_id: IDS.mems.mgr1, descendant_membership_id: IDS.mems.member, depth: 1 }
    ],
    record_access_shares: [],
    pipeline_opportunities: pipelineOpps,
    pipeline_assessments: [],
    pipeline_risks: [],
    mql_campaigns: [
      {
        id: '44444444-0001-4000-8000-000000000001',
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.mgr1,
        organizational_unit_id: IDS.units.eastTeam,
        created_by: IDS.users.mgr1,
        name: 'East Q4 Campaign'
      }
    ],
    mql_leads: [
      {
        id: '55555555-0001-4000-8000-000000000001',
        campaign_id: '44444444-0001-4000-8000-000000000001',
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.member,
        organizational_unit_id: IDS.units.eastTeam,
        created_by: IDS.users.member,
        first_name: 'Alice',
        last_name: 'Subordinate',
        company_name: 'Acme East',
        status: 'Qualified'
      },
      {
        id: '55555555-0002-4000-8000-000000000002',
        campaign_id: '44444444-0001-4000-8000-000000000001',
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.mgr1,
        organizational_unit_id: IDS.units.eastTeam,
        created_by: IDS.users.mgr1,
        first_name: 'Bob',
        last_name: 'ManagerLead',
        company_name: 'Beacon East',
        status: 'SQL'
      },
      {
        id: '55555555-0003-4000-8000-000000000003',
        campaign_id: '44444444-0001-4000-8000-000000000001',
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.mgr2,
        organizational_unit_id: IDS.units.westTeam,
        created_by: IDS.users.mgr2,
        first_name: 'Cara',
        last_name: 'PeerLead',
        company_name: 'Cascade West',
        status: 'Qualified'
      }
    ],
    opportunities: [],
    revos_gtmos_strategies: [
      {
        id: '66666666-0001-4000-8000-000000000001',
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.member,
        organizational_unit_id: IDS.units.eastTeam,
        creator_id: IDS.users.member,
        title: 'East Territory GTM Strategy',
        market_segment: 'Enterprise FinTech',
        raw_input: { currentStep: 10 },
        structured_intelligence: { readinessScore: 78 }
      },
      {
        id: '66666666-0002-4000-8000-000000000002',
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.mgr1,
        organizational_unit_id: IDS.units.eastTeam,
        creator_id: IDS.users.mgr1,
        title: 'Manager Personal GTM Strategy',
        market_segment: 'Healthcare SaaS',
        raw_input: { currentStep: 12 },
        structured_intelligence: { readinessScore: 84 }
      }
    ],
    ri_analysis_runs: [],
    ri_data_maturity_snapshots: [],
    ri_insights: [],
    ri_recommendations: [],
    ri_actions: [],
    ri_user_feedback: []
  };

  return { TOKENS, IDS, authUsers, db };
}

test('Phase 6 Engine-by-Engine Integration: All 4 engines integrate org context, permissions, and AI credit pool metering', () => {
  const gtmosModule = readWorkspaceFile('src/apps/revos/gtmos/GTMOSModule.tsx');
  assert.match(gtmosModule, /getActiveRevOSOrganizationId/);
  assert.match(gtmosModule, /RecordAccessModal/);
  assert.match(gtmosModule, /revenue_record\.share/);

  const leadCanvas = readWorkspaceFile('src/apps/revos/leads/components/LeadCanvas.tsx');
  assert.match(leadCanvas, /RecordAccessModal/);
  assert.match(leadCanvas, /canAccessShareModal/);

  const pipelineCanvas = readWorkspaceFile('src/apps/revos/pipeline/components/PipelineOverviewCanvas.tsx');
  assert.match(pipelineCanvas, /RecordAccessModal/);
  assert.match(pipelineCanvas, /revenue_record\.share/);

  const riModule = readWorkspaceFile('src/apps/revos/intelligence/RevenueIntelligenceModule.tsx');
  assert.match(riModule, /RecordAccessModal/);
  assert.match(riModule, /ri_analysis_run/);

  const usageService = readWorkspaceFile('src/apps/revos/dashboard/services/geminiUsageService.ts');
  assert.match(usageService, /organization_gemini_usage_buckets/);
  assert.match(usageService, /organization_subscriptions/);
  assert.match(usageService, /orgAiCreditPool/);
});

test('Phase 6 UI Layout: Scrollbars and container overflows are cleanly removed for natural page flow', () => {
  const revosApp = readWorkspaceFile('src/apps/revos/RevOSApp.tsx');
  assert.doesNotMatch(revosApp, /md:overflow-y-auto/);
  assert.doesNotMatch(revosApp, /md:overflow-hidden/);
  assert.doesNotMatch(revosApp, /overflow-x-hidden/);
});

test('Engine 1 (Pipeline Assessment): VP sees 9 opportunities across 3 managers (3 each), read-only AI enforcement, and preserved created_by reassignment', async () => {
  const { TOKENS, IDS, authUsers, db } = buildPhase6EnterpriseFixture();
  const harness = createEdgeHarness('supabase/functions/pipeline-assessment/index.ts', db, authUsers);

  // 1. VP / Sales Director at 'descendants' scope sees all 9 opportunities across 3 managers, all read-only & reassignable
  const vpRes = await harness.invoke(
    { action: 'list-scoped-pipeline-opportunities', organization_id: IDS.orgA, scope: 'descendants' },
    TOKENS.vp
  );
  assert.equal(vpRes.status, 200);
  assert.equal(vpRes.data.opportunities.length, 9);
  assert.ok(vpRes.data.opportunities.every((o: any) => o.can_edit === false && o.can_delete === false && o.can_reassign === true));

  // VP at 'my' scope sees 0 (none personally owned)
  const vpMyRes = await harness.invoke(
    { action: 'list-scoped-pipeline-opportunities', organization_id: IDS.orgA, scope: 'my' },
    TOKENS.vp
  );
  assert.equal(vpMyRes.status, 200);
  assert.equal(vpMyRes.data.opportunities.length, 0);

  // 2. Each of the 3 Sales Managers sees strictly their own 3 deals
  for (const [token, memId] of [
    [TOKENS.mgr1, IDS.mems.mgr1],
    [TOKENS.mgr2, IDS.mems.mgr2],
    [TOKENS.mgr3, IDS.mems.mgr3]
  ] as const) {
    const mgrRes = await harness.invoke(
      { action: 'list-scoped-pipeline-opportunities', organization_id: IDS.orgA, scope: 'descendants' },
      token
    );
    assert.equal(mgrRes.status, 200);
    assert.equal(mgrRes.data.opportunities.length, 3);
    assert.ok(mgrRes.data.opportunities.every((o: any) => o.owner_membership_id === memId && o.can_edit === true));
  }

  // 3. Peer Manager 2 cannot view or edit Manager 1's deal; Cross-Org user cannot access Org A
  const targetOpp = db.pipeline_opportunities[0]; // East deal owned by mgr1
  const peerView = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, pipeline_id: targetOpp.pipeline_id, access_mode: 'view' },
    TOKENS.mgr2
  );
  assert.equal(peerView.status, 403);

  const crossOrg = await harness.invoke(
    { action: 'list-scoped-pipeline-opportunities', organization_id: IDS.orgA, scope: 'my' },
    TOKENS.orgBUser
  );
  assert.equal(crossOrg.status, 403);

  // 4. VP can VIEW subordinate deal, CANNOT edit, delete, or run AI assessment without explicit 'edit' share
  const vpView = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, pipeline_id: targetOpp.pipeline_id, access_mode: 'view' },
    TOKENS.vp
  );
  assert.equal(vpView.status, 200);

  const vpEdit = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, pipeline_id: targetOpp.pipeline_id, access_mode: 'edit' },
    TOKENS.vp
  );
  assert.equal(vpEdit.status, 403);
  assert.equal(vpEdit.data.code, 'READ_ONLY_MANAGER_ACCESS');

  const vpRunAiDenied = await harness.invoke(
    { action: 'run-pipeline-assessment', organization_id: IDS.orgA, pipeline_id: targetOpp.pipeline_id },
    TOKENS.vp
  );
  assert.equal(vpRunAiDenied.status, 403);
  assert.equal(vpRunAiDenied.data.code, 'READ_ONLY_MANAGER_ACCESS');
  assert.equal(harness.getGeminiCallCount(), 0);

  // 5. Grant explicit 'edit' share to VP -> unlocks 'edit', while 'delete' stays 403
  db.record_access_shares.push({
    id: 'share-vp-pipe-1',
    organization_id: IDS.orgA,
    resource_type: 'pipeline_opportunity',
    resource_id: targetOpp.id,
    target_membership_id: IDS.mems.vp,
    access_level: 'edit'
  });

  const vpEditWithShare = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, pipeline_id: targetOpp.pipeline_id, access_mode: 'edit' },
    TOKENS.vp
  );
  assert.equal(vpEditWithShare.status, 200);

  const vpDeleteStillDenied = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, pipeline_id: targetOpp.pipeline_id, access_mode: 'delete' },
    TOKENS.vp
  );
  assert.equal(vpDeleteStillDenied.status, 403);

  // 6. Controlled reassignment from mgr1 -> mgr2 preserves historical created_by untouched!
  const originalCreatedBy = targetOpp.created_by;
  const reassignRes = await harness.invoke(
    {
      action: 'reassign-pipeline-owner',
      organization_id: IDS.orgA,
      pipeline_id: targetOpp.pipeline_id,
      new_owner_membership_id: IDS.mems.mgr2
    },
    TOKENS.vp
  );
  assert.equal(reassignRes.status, 200);
  assert.equal(targetOpp.owner_membership_id, IDS.mems.mgr2);
  assert.equal(targetOpp.organizational_unit_id, IDS.units.westTeam);
  assert.equal(targetOpp.created_by, originalCreatedBy);

  const mgr1After = await harness.invoke(
    { action: 'list-scoped-pipeline-opportunities', organization_id: IDS.orgA, scope: 'descendants' },
    TOKENS.mgr1
  );
  const mgr2After = await harness.invoke(
    { action: 'list-scoped-pipeline-opportunities', organization_id: IDS.orgA, scope: 'descendants' },
    TOKENS.mgr2
  );
  assert.equal(mgr1After.data.opportunities.length, 2);
  assert.equal(mgr2After.data.opportunities.length, 4);
});

test('Engine 2 (Lead Qualification): Scoped visibility, edit separation, and owner reassignment preserving created_by', async () => {
  const { TOKENS, IDS, authUsers, db } = buildPhase6EnterpriseFixture();
  const harness = createEdgeHarness('supabase/functions/lead-qualification/index.ts', db, authUsers);

  const subLeadId = '55555555-0001-4000-8000-000000000001'; // owned by member (under mgr1)
  const peerLeadId = '55555555-0003-4000-8000-000000000003'; // owned by mgr2

  // mgr1 with descendants scope sees own lead + subordinate lead (2), excludes peer mgr2's lead
  const mgr1List = await harness.invoke(
    { action: 'list-scoped-qualification-records', organization_id: IDS.orgA, scope: 'descendants' },
    TOKENS.mgr1
  );
  assert.equal(mgr1List.status, 200);
  const mgr1LeadIds = mgr1List.data.leads.map((l: any) => l.id);
  assert.ok(mgr1LeadIds.includes(subLeadId));
  assert.ok(!mgr1LeadIds.includes(peerLeadId));

  // mgr1 has read-only access to subordinate lead
  const mgr1View = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, resource_type: 'mql_lead', resource_id: subLeadId, access_mode: 'view' },
    TOKENS.mgr1
  );
  assert.equal(mgr1View.data.allowed, true);

  const mgr1Edit = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, resource_type: 'mql_lead', resource_id: subLeadId, access_mode: 'edit' },
    TOKENS.mgr1
  );
  assert.equal(mgr1Edit.data.allowed, false);
  assert.equal(mgr1Edit.data.status_code, 403);

  // mgr1 reassigns subordinate lead to self -> preserves original created_by (member)
  const subLeadRow = db.mql_leads.find((l) => l.id === subLeadId)!;
  const originalLeadCreator = subLeadRow.created_by;
  const reassignRes = await harness.invoke(
    {
      action: 'reassign-lead-owner',
      organization_id: IDS.orgA,
      resource_type: 'mql_lead',
      resource_id: subLeadId,
      target_membership_id: IDS.mems.mgr1
    },
    TOKENS.mgr1
  );
  assert.equal(reassignRes.status, 200);
  assert.equal(subLeadRow.owner_membership_id, IDS.mems.mgr1);
  assert.equal(subLeadRow.created_by, originalLeadCreator);

  // Outside-subtree reassignment by mgr1 -> forbidden (mgr2 is not under mgr1)
  const outsideReassign = await harness.invoke(
    {
      action: 'reassign-lead-owner',
      organization_id: IDS.orgA,
      resource_type: 'mql_lead',
      resource_id: subLeadId,
      target_membership_id: IDS.mems.mgr2
    },
    TOKENS.mgr1
  );
  assert.equal(outsideReassign.status, 403);
});

test('Engine 3 (GTMOS): Descendant visibility, read-only AI mutation gate, and creator_id preservation', async () => {
  const { TOKENS, IDS, authUsers, db } = buildPhase6EnterpriseFixture();
  const harness = createEdgeHarness('supabase/functions/gtmos-api/index.ts', db, authUsers);
  const subStrategyId = '66666666-0001-4000-8000-000000000001'; // owned by member

  // Manager sees both personal & subordinate strategy at 'descendants' scope
  const listRes = await harness.invoke(
    { action: 'list-scoped-gtmos-strategies', organization_id: IDS.orgA, scope: 'descendants' },
    TOKENS.mgr1
  );
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.strategies.length, 2);
  const subEntry = listRes.data.strategies.find((s: any) => s.id === subStrategyId);
  assert.equal(subEntry.can_edit, false);
  assert.equal(subEntry.can_reassign, true);

  // Manager CANNOT execute mutating Gemini reasoning on read-only subordinate strategy
  const aiBlocked = await harness.invoke(
    { action: 'phase10_reasoning', organization_id: IDS.orgA, strategyId: subStrategyId, onboardingData: {} },
    TOKENS.mgr1
  );
  assert.equal(aiBlocked.status, 403);
  assert.equal(aiBlocked.data.code, 'READ_ONLY_MANAGER_ACCESS');
  assert.equal(harness.getGeminiCallCount(), 0);

  // Explicit 'edit' share unlocks check-record-access 'edit' while delete remains blocked
  db.record_access_shares.push({
    id: 'share-mgr1-gtmos-1',
    organization_id: IDS.orgA,
    resource_type: 'gtmos_strategy',
    resource_id: subStrategyId,
    target_membership_id: IDS.mems.mgr1,
    access_level: 'edit'
  });

  const editCheck = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, strategyId: subStrategyId, access_mode: 'edit' },
    TOKENS.mgr1
  );
  assert.equal(editCheck.status, 200);
  assert.equal(editCheck.data.authorized, true);

  const deleteCheck = await harness.invoke(
    { action: 'check-record-access', organization_id: IDS.orgA, strategyId: subStrategyId, access_mode: 'delete' },
    TOKENS.mgr1
  );
  assert.equal(deleteCheck.status, 403);

  // Controlled owner reassignment preserves creator_id untouched
  const stratRow = db.revos_gtmos_strategies.find((s) => s.id === subStrategyId)!;
  const originalCreatorId = stratRow.creator_id;
  const reassignRes = await harness.invoke(
    {
      action: 'reassign-gtmos-owner',
      organization_id: IDS.orgA,
      strategyId: subStrategyId,
      new_owner_membership_id: IDS.mems.mgr1
    },
    TOKENS.vp
  );
  assert.equal(reassignRes.status, 200);
  assert.equal(stratRow.owner_membership_id, IDS.mems.mgr1);
  assert.equal(stratRow.creator_id, originalCreatorId);
});

test('Engine 4 (Revenue Intelligence Anti-Leak Layer): Scope ceiling blocks lower-scope users from executive runs & honors personal scope KPI filtering', async () => {
  const { TOKENS, IDS, authUsers, db } = buildPhase6EnterpriseFixture();
  const harness = createEdgeHarness('supabase/functions/revenue-intelligence/index.ts', db, authUsers);

  // Seed an executive org-wide saved RI run owned by Org Owner
  const execRunUuid = '77777777-0001-4000-8000-000000000001';
  const execAnalysisId = 'RI_RUN_EXEC_ORGWIDE';
  db.ri_analysis_runs.push({
    id: execRunUuid,
    analysis_id: execAnalysisId,
    analysis_title: 'Board-Level Full Org Audit',
    analysis_scope: 'All Engines',
    scope_type: 'organization',
    scope_unit_id: null,
    scope_membership_id: IDS.mems.orgOwner,
    org_id: IDS.orgA,
    owner_membership_id: IDS.mems.orgOwner,
    organizational_unit_id: IDS.units.salesDiv,
    created_by: IDS.users.orgOwner,
    selected_domains: ['gtmos', 'qualification', 'pipeline', 'outcomes'],
    time_period: 'All Time',
    execution_status: 'full_analysis',
    overall_maturity_score: 88,
    overall_maturity_level: 'Optimized',
    is_saved: true,
    generated_at: new Date().toISOString(),
    saved_at: new Date().toISOString()
  });

  // 1. Org Owner CAN list & open organization-scoped RI run
  const ownerList = await harness.invoke(
    { action: 'list_saved_analyses', organization_id: IDS.orgA, scope_type: 'organization' },
    TOKENS.orgOwner
  );
  assert.equal(ownerList.status, 200);
  assert.equal(ownerList.data.analyses.length, 1);
  assert.equal(ownerList.data.analyses[0].scope_type, 'organization');

  // 2. Lower-scope users (dept_admin, manager/VP, member) NEVER see the executive org-wide RI run
  for (const lowerToken of [TOKENS.deptAdmin, TOKENS.vp, TOKENS.mgr1, TOKENS.member]) {
    const listLower = await harness.invoke(
      { action: 'list_saved_analyses', organization_id: IDS.orgA, scope_type: 'organization' },
      lowerToken
    );
    assert.equal(listLower.status, 200);
    assert.equal(listLower.data.analyses.length, 0);

    const directGet = await harness.invoke(
      { action: 'get_analysis_detail', organization_id: IDS.orgA, analysis_id: execAnalysisId },
      lowerToken
    );
    assert.equal(directGet.status, 403);
    assert.equal(directGet.data.code, 'RI_SCOPE_CEILING_DENIED');
  }

  // 3. Explicit share of the RI run UUID grants Manager read-only access (still cannot delete)
  db.record_access_shares.push({
    id: 'share-mgr1-ri-1',
    organization_id: IDS.orgA,
    resource_type: 'ri_analysis_run',
    resource_id: execRunUuid,
    target_membership_id: IDS.mems.mgr1,
    access_level: 'view'
  });

  const sharedDetail = await harness.invoke(
    { action: 'get_analysis_detail', organization_id: IDS.orgA, analysis_id: execAnalysisId },
    TOKENS.mgr1
  );
  assert.equal(sharedDetail.status, 200);
  assert.equal(sharedDetail.data.run.can_edit, false);
  assert.equal(sharedDetail.data.run.can_delete, false);

  const sharedDelete = await harness.invoke(
    { action: 'delete_analysis', organization_id: IDS.orgA, analysis_id: execAnalysisId },
    TOKENS.mgr1
  );
  assert.equal(sharedDelete.status, 403);

  // 4. Deterministic evaluate_readiness strictly scopes dataset records & clamps lower-role requested scope
  const mgr1Personal = await harness.invoke(
    { action: 'evaluate_readiness', organization_id: IDS.orgA, scope_type: 'personal' },
    TOKENS.mgr1
  );
  assert.equal(mgr1Personal.status, 200);
  assert.equal(mgr1Personal.data.scope_type, 'personal');
  assert.equal(mgr1Personal.data.kpis.gtmos.strategyCount, 1); // Only mgr1's 1 strategy
  assert.equal(mgr1Personal.data.kpis.pipeline.totalOpportunities, 3); // Only mgr1's 3 deals

  const mgr1Subtree = await harness.invoke(
    { action: 'evaluate_readiness', organization_id: IDS.orgA, scope_type: 'reporting_subtree' },
    TOKENS.mgr1
  );
  assert.equal(mgr1Subtree.status, 200);
  assert.equal(mgr1Subtree.data.scope_type, 'reporting_subtree');
  assert.equal(mgr1Subtree.data.kpis.gtmos.strategyCount, 2); // mgr1's + member's strategy

  // Member attempting to request 'organization' is clamped to 'personal' and cannot see mgr1/vp/dept data
  const memberAttemptOrg = await harness.invoke(
    { action: 'evaluate_readiness', organization_id: IDS.orgA, scope_type: 'organization' },
    TOKENS.member
  );
  assert.equal(memberAttemptOrg.status, 200);
  assert.equal(memberAttemptOrg.data.scope_type, 'personal');
  assert.deepEqual(memberAttemptOrg.data.allowed_scope_types, ['personal']);
  assert.equal(memberAttemptOrg.data.kpis.gtmos.strategyCount, 1); // Strictly member's own strategy
  assert.equal(memberAttemptOrg.data.kpis.pipeline.totalOpportunities, 0);
});

test('Phase 6 SQL Migration & Executive Dashboard Scope Parity Checks', () => {
  const sql = readWorkspaceFile('supabase/migrations/20261214_uoam_phase6_scope_isolation.sql');
  assert.match(sql, /ADD COLUMN IF NOT EXISTS scope_type TEXT NOT NULL DEFAULT 'personal'/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS scope_unit_id UUID/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS scope_membership_id UUID/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_can_access_ri_run_row\(/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.can_access_revos_record\(/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.uoam_can_access_ri_run_row[\s\S]*FROM PUBLIC, anon;/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.can_access_revos_record[\s\S]*FROM PUBLIC, anon;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.can_access_revos_record[\s\S]*TO authenticated, service_role;/);

  const dashboardService = readWorkspaceFile('src/apps/revos/dashboard/services/revosDashboardService.ts');
  assert.match(dashboardService, /isRecordVisibleInScope/);
  assert.match(dashboardService, /resolveDashboardScopeContext/);
  assert.match(dashboardService, /owner_membership_id/);

  const dashboardPage = readWorkspaceFile('src/apps/revos/dashboard/RevOSDashboardPage.tsx');
  assert.match(dashboardPage, /Team View:/);
  assert.match(dashboardPage, /loadRevOSVisibilityContext/);
  assert.match(dashboardPage, /clampVisibilityScope/);
});
