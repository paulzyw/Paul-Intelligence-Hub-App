import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

type Row = Record<string, any>;

const PHASE4_SQL_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261213_uoam_phase4_record_visibility_rls.sql'
);

const SYSTEM_ROLES: Row[] = [
  { id: 'role-owner', organization_id: null, role_key: 'org_owner', role_name: 'Organization Owner', default_data_scope: 'organization', is_system_role: true },
  { id: 'role-admin', organization_id: null, role_key: 'org_admin', role_name: 'Organization Administrator', default_data_scope: 'organization', is_system_role: true },
  { id: 'role-dept', organization_id: null, role_key: 'dept_admin', role_name: 'Department Administrator', default_data_scope: 'department', is_system_role: true },
  { id: 'role-mgr', organization_id: null, role_key: 'manager', role_name: 'Manager', default_data_scope: 'hierarchical_descendants', is_system_role: true },
  { id: 'role-mem', organization_id: null, role_key: 'member', role_name: 'Member', default_data_scope: 'personal', is_system_role: true }
];

const V1_PERMISSIONS: Row[] = [
  { id: 'perm-view', permission_key: 'revenue_record.view' },
  { id: 'perm-create', permission_key: 'revenue_record.create' },
  { id: 'perm-upd-own', permission_key: 'revenue_record.update_owned' },
  { id: 'perm-upd-all', permission_key: 'revenue_record.update_all' },
  { id: 'perm-del-own', permission_key: 'revenue_record.delete_owned' },
  { id: 'perm-del-all', permission_key: 'revenue_record.delete_all' },
  { id: 'perm-reassign', permission_key: 'revenue_record.reassign' },
  { id: 'perm-share', permission_key: 'revenue_record.share' }
];

const V1_ROLE_PERMISSIONS: Row[] = [
  // org_owner -> all
  ...V1_PERMISSIONS.map((p) => ({ id: `rp-owner-${p.id}`, role_id: 'role-owner', permission_id: p.id })),
  // org_admin -> all
  ...V1_PERMISSIONS.map((p) => ({ id: `rp-admin-${p.id}`, role_id: 'role-admin', permission_id: p.id })),
  // dept_admin -> view, create, update_owned, delete_owned, reassign, share
  ...['perm-view', 'perm-create', 'perm-upd-own', 'perm-del-own', 'perm-reassign', 'perm-share'].map((pid) => ({
    id: `rp-dept-${pid}`,
    role_id: 'role-dept',
    permission_id: pid
  })),
  // manager -> view, create, update_owned, delete_owned, reassign, share
  ...['perm-view', 'perm-create', 'perm-upd-own', 'perm-del-own', 'perm-reassign', 'perm-share'].map((pid) => ({
    id: `rp-mgr-${pid}`,
    role_id: 'role-mgr',
    permission_id: pid
  })),
  // member -> view, create, update_owned, delete_owned, share (NO reassign)
  ...['perm-view', 'perm-create', 'perm-upd-own', 'perm-del-own', 'perm-share'].map((pid) => ({
    id: `rp-mem-${pid}`,
    role_id: 'role-mem',
    permission_id: pid
  }))
];

function createEdgeHarness(
  edgeFileRelPath: string,
  sharedDb: Record<string, Row[]>,
  authUsers: Record<string, { id: string; email: string; user_metadata?: Record<string, any> }>
) {
  const source = fs.readFileSync(path.resolve(process.cwd(), edgeFileRelPath), 'utf8');
  const transformed = esbuild.transformSync(source, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022'
  });

  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const enrichRow = (table: string, row: Row, selectClause: string): Row => {
    if (table === 'sql_assessments' && selectClause.includes('opportunities')) {
      const opp = (sharedDb.opportunities || []).find((o) => o.id === row.opportunity_id) || null;
      return { ...row, opportunities: opp };
    }
    if (table === 'opportunity_qualification_sessions' && selectClause.includes('opportunities')) {
      const opp = (sharedDb.opportunities || []).find((o) => o.id === row.opportunity_id) || null;
      return { ...row, opportunities: opp };
    }
    return { ...row };
  };

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let selectClause = '*';
    let payload: any = null;
    let onConflictCols: string[] = ['id'];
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
      const matched = rows
        .filter((r) => filters.every((f) => f(r)))
        .map((r) => enrichRow(table, r, selectClause));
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
      select: (cols?: string) => {
        if (cols) selectClause = cols;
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
        Type: { OBJECT: 'object', ARRAY: 'array', STRING: 'string', NUMBER: 'number', INTEGER: 'integer', BOOLEAN: 'boolean' },
        GoogleGenAI: class {
          models = {
            generateContent: async () => ({
              text: '{}',
              usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 }
            })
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

function buildPhase4Fixture() {
  const TOKENS = {
    orgAdmin: 'hdr.orgadmin.sig',
    manager: 'hdr.manager.sig',
    repC: 'hdr.repc.sig',
    peerB: 'hdr.peerb.sig',
    otherRep: 'hdr.otherrep.sig',
    orgBMember: 'hdr.orgb.sig',
    superAdmin: 'hdr.superadmin.sig'
  };

  const IDS = {
    orgA: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    orgB: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    unitEast: 'uuuuuuuu-0001-4000-8000-000000000001',
    unitWest: 'uuuuuuuu-0002-4000-8000-000000000002',
    unitOrgB: 'uuuuuuuu-0003-4000-8000-000000000003',
    users: {
      orgAdmin: '00000000-0000-4000-8000-000000000001',
      manager: '00000000-0000-4000-8000-000000000002',
      repC: '00000000-0000-4000-8000-000000000003',
      peerB: '00000000-0000-4000-8000-000000000004',
      otherRep: '00000000-0000-4000-8000-000000000005',
      orgBMember: '00000000-0000-4000-8000-000000000006',
      superAdmin: '00000000-0000-4000-8000-000000000099'
    },
    mems: {
      orgAdmin: '11111111-1111-4111-8111-111111111101',
      manager: '11111111-1111-4111-8111-111111111102',
      repC: '11111111-1111-4111-8111-111111111103',
      peerB: '11111111-1111-4111-8111-111111111104',
      otherRep: '11111111-1111-4111-8111-111111111105',
      inactiveMember: '11111111-1111-4111-8111-111111111106',
      orgBMember: '22222222-2222-4222-8222-222222222201'
    },
    records: {
      oppC: '33333333-3333-4333-8333-333333333301',
      sqlAssessC: '44444444-4444-4444-8444-444444444401',
      oppOther: '33333333-3333-4333-8333-333333333302',
      pipeRowC: '55555555-5555-4555-8555-555555555501',
      pipeIdC: 'PIPE_DIRECT_C_001',
      riRunRowC: '66666666-6666-4666-8666-666666666601',
      riAnalysisC: 'RI_RUN_C_001',
      riRunRowOther: '66666666-6666-4666-8666-666666666602',
      riAnalysisOther: 'RI_RUN_OTHER_002'
    }
  };

  const authUsers = {
    [TOKENS.orgAdmin]: { id: IDS.users.orgAdmin, email: 'admin@orga.io' },
    [TOKENS.manager]: { id: IDS.users.manager, email: 'manager@orga.io' },
    [TOKENS.repC]: { id: IDS.users.repC, email: 'repc@orga.io' },
    [TOKENS.peerB]: { id: IDS.users.peerB, email: 'peerb@orga.io' },
    [TOKENS.otherRep]: { id: IDS.users.otherRep, email: 'other@orga.io' },
    [TOKENS.orgBMember]: { id: IDS.users.orgBMember, email: 'user@orgb.io' },
    [TOKENS.superAdmin]: { id: IDS.users.superAdmin, email: 'super@revos.io' }
  };

  const db: Record<string, Row[]> = {
    profiles: [
      { id: IDS.users.orgAdmin, email: 'admin@orga.io', full_name: 'Org Admin', role: 'enterprise_user' },
      { id: IDS.users.manager, email: 'manager@orga.io', full_name: 'Sales Manager', role: 'enterprise_user' },
      { id: IDS.users.repC, email: 'repc@orga.io', full_name: 'Rep C', role: 'enterprise_user' },
      { id: IDS.users.peerB, email: 'peerb@orga.io', full_name: 'Peer B', role: 'enterprise_user' },
      { id: IDS.users.otherRep, email: 'other@orga.io', full_name: 'Other Rep', role: 'enterprise_user' },
      { id: IDS.users.orgBMember, email: 'user@orgb.io', full_name: 'Org B Member', role: 'enterprise_user' },
      { id: IDS.users.superAdmin, email: 'super@revos.io', full_name: 'Platform Super Admin', role: 'super_admin' }
    ],
    revos_profiles: [
      { id: IDS.users.orgAdmin, email: 'admin@orga.io', org_id: IDS.orgA, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
      { id: IDS.users.manager, email: 'manager@orga.io', org_id: IDS.orgA, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
      { id: IDS.users.repC, email: 'repc@orga.io', org_id: IDS.orgA, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
      { id: IDS.users.peerB, email: 'peerb@orga.io', org_id: IDS.orgA, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
      { id: IDS.users.otherRep, email: 'other@orga.io', org_id: IDS.orgA, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
      { id: IDS.users.orgBMember, email: 'user@orgb.io', org_id: IDS.orgB, role: 'enterprise_user', is_active: true, account_status: 'active', organization_type: 'Enterprise' },
      { id: IDS.users.superAdmin, email: 'super@revos.io', org_id: null, role: 'super_admin', is_active: true, account_status: 'active', organization_type: 'Enterprise' }
    ],
    organizations: [
      { id: IDS.orgA, name: 'Org Alpha', org_type: 'Enterprise', status: 'active', owner_user_id: IDS.users.orgAdmin },
      { id: IDS.orgB, name: 'Org Beta', org_type: 'Enterprise', status: 'active', owner_user_id: IDS.users.orgBMember }
    ],
    organization_units: [
      { id: IDS.unitEast, organization_id: IDS.orgA, unit_name: 'Sales East', status: 'active', parent_unit_id: null, manager_membership_id: IDS.mems.manager },
      { id: IDS.unitWest, organization_id: IDS.orgA, unit_name: 'Sales West', status: 'active', parent_unit_id: null, manager_membership_id: null },
      { id: IDS.unitOrgB, organization_id: IDS.orgB, unit_name: 'Beta Core', status: 'active', parent_unit_id: null, manager_membership_id: IDS.mems.orgBMember }
    ],
    organization_unit_closure: [
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.unitEast, descendant_unit_id: IDS.unitEast, depth: 0 },
      { organization_id: IDS.orgA, ancestor_unit_id: IDS.unitWest, descendant_unit_id: IDS.unitWest, depth: 0 }
    ],
    organization_memberships: [
      { id: IDS.mems.orgAdmin, organization_id: IDS.orgA, user_id: IDS.users.orgAdmin, membership_role: 'admin', status: 'active', organizational_unit_id: IDS.unitEast },
      { id: IDS.mems.manager, organization_id: IDS.orgA, user_id: IDS.users.manager, membership_role: 'member', status: 'active', organizational_unit_id: IDS.unitEast },
      { id: IDS.mems.repC, organization_id: IDS.orgA, user_id: IDS.users.repC, membership_role: 'member', status: 'active', organizational_unit_id: IDS.unitEast },
      { id: IDS.mems.peerB, organization_id: IDS.orgA, user_id: IDS.users.peerB, membership_role: 'member', status: 'active', organizational_unit_id: IDS.unitWest },
      { id: IDS.mems.otherRep, organization_id: IDS.orgA, user_id: IDS.users.otherRep, membership_role: 'member', status: 'active', organizational_unit_id: IDS.unitWest },
      { id: IDS.mems.inactiveMember, organization_id: IDS.orgA, user_id: '00000000-0000-4000-8000-000000000088', membership_role: 'member', status: 'suspended', organizational_unit_id: IDS.unitWest },
      { id: IDS.mems.orgBMember, organization_id: IDS.orgB, user_id: IDS.users.orgBMember, membership_role: 'owner', status: 'active', organizational_unit_id: IDS.unitOrgB }
    ],
    membership_reporting_relationships: [
      { organization_id: IDS.orgA, membership_id: IDS.mems.repC, manager_membership_id: IDS.mems.manager }
    ],
    membership_reporting_closure: [
      { organization_id: IDS.orgA, ancestor_membership_id: IDS.mems.manager, descendant_membership_id: IDS.mems.repC, depth: 1 }
    ],
    organization_roles: [...SYSTEM_ROLES],
    permissions: [...V1_PERMISSIONS],
    organization_role_permissions: [...V1_ROLE_PERMISSIONS],
    membership_role_assignments: [
      { organization_id: IDS.orgA, membership_id: IDS.mems.orgAdmin, role_id: 'role-admin' },
      { organization_id: IDS.orgA, membership_id: IDS.mems.manager, role_id: 'role-mgr' },
      { organization_id: IDS.orgA, membership_id: IDS.mems.repC, role_id: 'role-mem' },
      { organization_id: IDS.orgA, membership_id: IDS.mems.peerB, role_id: 'role-mem' },
      { organization_id: IDS.orgA, membership_id: IDS.mems.otherRep, role_id: 'role-mem' },
      { organization_id: IDS.orgB, membership_id: IDS.mems.orgBMember, role_id: 'role-owner' }
    ],
    organization_subscriptions: [
      { id: 'sub-orga', organization_id: IDS.orgA, status: 'active', purchased_licenses: 25 },
      { id: 'sub-orgb', organization_id: IDS.orgB, status: 'active', purchased_licenses: 10 }
    ],
    organization_engine_entitlements: [
      { organization_id: IDS.orgA, engine_key: 'lead_qualification', is_enabled: true },
      { organization_id: IDS.orgA, engine_key: 'pipeline_assessment', is_enabled: true },
      { organization_id: IDS.orgA, engine_key: 'revenue_intelligence', is_enabled: true },
      { organization_id: IDS.orgA, engine_key: 'gtmos', is_enabled: true }
    ],
    membership_license_allocations: [
      { organization_id: IDS.orgA, membership_id: IDS.mems.orgAdmin, status: 'active' },
      { organization_id: IDS.orgA, membership_id: IDS.mems.manager, status: 'active' },
      { organization_id: IDS.orgA, membership_id: IDS.mems.repC, status: 'active' },
      { organization_id: IDS.orgA, membership_id: IDS.mems.peerB, status: 'active' },
      { organization_id: IDS.orgA, membership_id: IDS.mems.otherRep, status: 'active' },
      { organization_id: IDS.orgB, membership_id: IDS.mems.orgBMember, status: 'active' }
    ],
    record_access_shares: [],
    organization_audit_events: [],
    opportunities: [
      {
        id: IDS.records.oppC,
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.repC,
        organizational_unit_id: IDS.unitEast,
        created_by: IDS.users.repC,
        account_name: 'Rep C Enterprise Deal',
        deal_value: 250000
      },
      {
        id: IDS.records.oppOther,
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.otherRep,
        organizational_unit_id: IDS.unitWest,
        created_by: IDS.users.otherRep,
        account_name: 'Unrelated West Deal',
        deal_value: 150000
      }
    ],
    sql_assessments: [
      { id: IDS.records.sqlAssessC, opportunity_id: IDS.records.oppC, assessment_status: 'completed' }
    ],
    sql_dimension_results: [],
    sql_recommendations: [],
    sql_evidence_records: [],
    pipeline_opportunities: [
      {
        id: IDS.records.pipeRowC,
        pipeline_id: IDS.records.pipeIdC,
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.repC,
        organizational_unit_id: IDS.unitEast,
        created_by: IDS.users.repC,
        customer_name: 'Northstar Corp',
        opportunity_name: 'Northstar RevOS Expansion',
        deal_value: 320000,
        currency: 'USD',
        revenue_motion_id: 'RM01_Digital_Solution_Selling',
        industry_id: 'IND_SaaS_Software',
        source: 'Created',
        source_system: 'RevOS_Pipeline_Direct_Creation'
      }
    ],
    pipeline_form_records: [
      { id: 'form-c', pipeline_id: IDS.records.pipeIdC, org_id: IDS.orgA, owner_membership_id: IDS.mems.repC, organizational_unit_id: IDS.unitEast, created_by: IDS.users.repC }
    ],
    pipeline_opportunity_handover_details: [
      { id: 'ho-c', pipeline_id: IDS.records.pipeIdC, org_id: IDS.orgA, owner_membership_id: IDS.mems.repC, organizational_unit_id: IDS.unitEast, created_by: IDS.users.repC }
    ],
    pipeline_evidence: [],
    ri_analysis_runs: [
      {
        id: IDS.records.riRunRowC,
        analysis_id: IDS.records.riAnalysisC,
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.repC,
        organizational_unit_id: IDS.unitEast,
        created_by: IDS.users.repC,
        analysis_title: 'Rep C Q4 Forecast Review',
        is_saved: true,
        overall_maturity_score: 78,
        overall_maturity_level: 'Structured',
        saved_at: new Date().toISOString(),
        generated_at: new Date().toISOString()
      },
      {
        id: IDS.records.riRunRowOther,
        analysis_id: IDS.records.riAnalysisOther,
        org_id: IDS.orgA,
        owner_membership_id: IDS.mems.otherRep,
        organizational_unit_id: IDS.unitWest,
        created_by: IDS.users.otherRep,
        analysis_title: 'Other Rep West Review',
        is_saved: true,
        overall_maturity_score: 65,
        overall_maturity_level: 'Developing',
        saved_at: new Date().toISOString(),
        generated_at: new Date().toISOString()
      }
    ],
    ri_data_maturity_snapshots: [],
    ri_insights: [],
    ri_recommendations: [],
    ri_user_feedback: [],
    ri_actions: [],
    revos_gtmos_strategies: [],
    mql_campaigns: [],
    mql_leads: [],
    mql_sql_promotions: [],
    sql_opportunity_promotions: []
  };

  return { TOKENS, IDS, authUsers, db };
}

test('Phase 4 SQL migration enforces zero-anon business RLS, non-recursive SECURITY DEFINER checks, update triggers, and RPC permissions', () => {
  const sql = fs.readFileSync(PHASE4_SQL_PATH, 'utf8');

  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_user_has_permission/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_can_insert_in_org/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_can_access_record/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_can_access_mql_lead/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_can_access_pipeline/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_can_access_ri_run/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_can_view_share_row/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_can_manage_share_row/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.uoam_guard_record_update/i);
  assert.match(sql, /trg_uoam_guard_update_/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.record_access_shares FROM anon;/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.uoam_share_record.*FROM PUBLIC, anon, authenticated;/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.uoam_revoke_record_share.*FROM PUBLIC, anon, authenticated;/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.uoam_reassign_record_owner.*FROM PUBLIC, anon, authenticated;/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.uoam_share_record.*TO service_role;/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.uoam_reassign_record_owner.*TO service_role;/i);

  // Zero authenticated policies may use USING (true)
  const authUsingTrueMatches = sql.match(/TO\s+authenticated[\s\S]{0,160}USING\s*\(\s*true\s*\)/gi);
  assert.equal(authUsingTrueMatches, null, 'Authenticated policies must never use permissive USING (true)');
});

test('Phase 4 sharing & ownership reassignment enforce hierarchy, anti-escalation, same-org rules, and historical creator preservation', async () => {
  const { TOKENS, IDS, authUsers, db } = buildPhase4Fixture();
  const uoam = createEdgeHarness('supabase/functions/revos-uoam-admin/index.ts', db, authUsers);

  // 1. Read-only Manager viewing subordinate Rep C's opportunity CANNOT self-escalate to 'edit' (403)
  const mgrEscalate = await uoam.invoke(
    {
      action: 'share-business-record',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppC,
      target_membership_id: IDS.mems.manager,
      access_level: 'edit'
    },
    TOKENS.manager
  );
  assert.equal(mgrEscalate.status, 403);
  assert.equal(mgrEscalate.data.code, 'SHARE_ESCALATION_FORBIDDEN');

  // 2. Cross-org share target (Org B member) is blocked (403)
  const crossOrgShare = await uoam.invoke(
    {
      action: 'share-business-record',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppC,
      target_membership_id: IDS.mems.orgBMember,
      access_level: 'view'
    },
    TOKENS.repC
  );
  assert.equal(crossOrgShare.status, 403);
  assert.equal(crossOrgShare.data.code, 'CROSS_ORG_SHARE_FORBIDDEN');

  // 3. Inactive target member is blocked (403)
  const inactiveShare = await uoam.invoke(
    {
      action: 'share-business-record',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppC,
      target_membership_id: IDS.mems.inactiveMember,
      access_level: 'view'
    },
    TOKENS.repC
  );
  assert.equal(inactiveShare.status, 403);
  assert.equal(inactiveShare.data.code, 'TARGET_MEMBERSHIP_INACTIVE');

  // 4. Owner (Rep C) grants Peer B 'view' then upgrades to 'edit'
  const peerViewGrant = await uoam.invoke(
    {
      action: 'share-business-record',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppC,
      target_membership_id: IDS.mems.peerB,
      access_level: 'view'
    },
    TOKENS.repC
  );
  assert.equal(peerViewGrant.status, 200);
  assert.equal(peerViewGrant.data.share.access_level, 'view');

  const listSharesRes = await uoam.invoke(
    {
      action: 'list-record-shares',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppC
    },
    TOKENS.manager
  );
  assert.equal(listSharesRes.status, 200);
  assert.equal(listSharesRes.data.shares.length, 1);
  assert.equal(listSharesRes.data.shares[0].target_membership_id, IDS.mems.peerB);

  const revokeShareRes = await uoam.invoke(
    {
      action: 'revoke-record-share',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppC,
      target_membership_id: IDS.mems.peerB
    },
    TOKENS.repC
  );
  assert.equal(revokeShareRes.status, 200);
  assert.equal(revokeShareRes.data.revoked, true);

  // 5. Manager cannot reassign out-of-subtree opportunity owned by Other Rep (403 REASSIGN_OUT_OF_SCOPE)
  const outOfScopeReassign = await uoam.invoke(
    {
      action: 'reassign-record-owner',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppOther,
      new_owner_membership_id: IDS.mems.repC
    },
    TOKENS.manager
  );
  assert.equal(outOfScopeReassign.status, 403);
  assert.equal(outOfScopeReassign.data.code, 'REASSIGN_OUT_OF_SCOPE');

  // 6. Member lacks revenue_record.reassign permission (403)
  const memberReassign = await uoam.invoke(
    {
      action: 'reassign-record-owner',
      organization_id: IDS.orgA,
      resource_type: 'pipeline_opportunity',
      resource_id: IDS.records.pipeIdC,
      new_owner_membership_id: IDS.mems.peerB
    },
    TOKENS.repC
  );
  assert.equal(memberReassign.status, 403);

  // 7. Cross-org owner reassignment blocked (403)
  const crossOrgReassign = await uoam.invoke(
    {
      action: 'reassign-record-owner',
      organization_id: IDS.orgA,
      resource_type: 'pipeline_opportunity',
      resource_id: IDS.records.pipeIdC,
      new_owner_membership_id: IDS.mems.orgBMember
    },
    TOKENS.manager
  );
  assert.equal(crossOrgReassign.status, 403);
  assert.equal(crossOrgReassign.data.code, 'CROSS_ORG_REASSIGN_FORBIDDEN');

  // 8. Manager reassigns subordinate Rep C's pipeline opportunity -> updates owner_membership_id & unit across child records while preserving created_by
  const mgrReassign = await uoam.invoke(
    {
      action: 'reassign-record-owner',
      organization_id: IDS.orgA,
      resource_type: 'pipeline_opportunity',
      resource_id: IDS.records.pipeIdC,
      new_owner_membership_id: IDS.mems.peerB
    },
    TOKENS.manager
  );
  assert.equal(mgrReassign.status, 200);
  const updatedPipe = db.pipeline_opportunities.find((p) => p.pipeline_id === IDS.records.pipeIdC)!;
  const updatedForm = db.pipeline_form_records.find((f) => f.pipeline_id === IDS.records.pipeIdC)!;
  const updatedHandover = db.pipeline_opportunity_handover_details.find((h) => h.pipeline_id === IDS.records.pipeIdC)!;
  assert.equal(updatedPipe.owner_membership_id, IDS.mems.peerB);
  assert.equal(updatedPipe.organizational_unit_id, IDS.unitWest);
  assert.equal(updatedPipe.created_by, IDS.users.repC, 'Historical created_by must remain untouched on reassignment');
  assert.equal(updatedForm.owner_membership_id, IDS.mems.peerB);
  assert.equal(updatedHandover.owner_membership_id, IDS.mems.peerB);
});

test('Engine Edge Functions enforce read-only manager default, explicit share elevation, peer blocking, and zero super_admin bypass', async () => {
  const { TOKENS, IDS, authUsers, db } = buildPhase4Fixture();

  const uoam = createEdgeHarness('supabase/functions/revos-uoam-admin/index.ts', db, authUsers);
  const leadQual = createEdgeHarness('supabase/functions/lead-qualification/index.ts', db, authUsers);
  const pipeline = createEdgeHarness('supabase/functions/pipeline-assessment/index.ts', db, authUsers);
  const ri = createEdgeHarness('supabase/functions/revenue-intelligence/index.ts', db, authUsers);

  // --- LEAD QUALIFICATION ---
  // Manager can VIEW subordinate Rep C's SQL assessment (200)
  const lqMgrView = await leadQual.invoke(
    { action: 'retrieve-sql-assessment-result', organization_id: IDS.orgA, assessment_id: IDS.records.sqlAssessC },
    TOKENS.manager
  );
  assert.equal(lqMgrView.status, 200);

  // Manager CANNOT EDIT subordinate Rep C's SQL assessment by default (403 READ_ONLY_MANAGER_ACCESS)
  const lqMgrEditDenied = await leadQual.invoke(
    {
      action: 'submit-sql-evidence',
      organization_id: IDS.orgA,
      assessment_id: IDS.records.sqlAssessC,
      evidence: [{ dimension_code: 'metrics', evidence_object_id: 'EV_1', evidence_content: '20% ROI' }]
    },
    TOKENS.manager
  );
  assert.equal(lqMgrEditDenied.status, 403);
  assert.equal(lqMgrEditDenied.data.code, 'READ_ONLY_MANAGER_ACCESS');

  // Unshared Peer B is blocked from both viewing and editing Rep C's assessment (403)
  const lqPeerDenied = await leadQual.invoke(
    { action: 'retrieve-sql-assessment-result', organization_id: IDS.orgA, assessment_id: IDS.records.sqlAssessC },
    TOKENS.peerB
  );
  assert.equal(lqPeerDenied.status, 403);

  // Super Admin without active membership in Org A is blocked (403 ORGANIZATION_ACCESS_DENIED)
  const lqSuperDenied = await leadQual.invoke(
    { action: 'retrieve-sql-assessment-result', organization_id: IDS.orgA, assessment_id: IDS.records.sqlAssessC },
    TOKENS.superAdmin
  );
  assert.equal(lqSuperDenied.status, 403);
  assert.equal(lqSuperDenied.data.code, 'ORGANIZATION_ACCESS_DENIED');

  // Peer B granted 'view' share -> can view (200) but cannot edit (403 READ_ONLY_SHARE_ACCESS)
  await uoam.invoke(
    {
      action: 'share-business-record',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppC,
      target_membership_id: IDS.mems.peerB,
      access_level: 'view'
    },
    TOKENS.repC
  );
  const lqPeerView = await leadQual.invoke(
    { action: 'retrieve-sql-assessment-result', organization_id: IDS.orgA, assessment_id: IDS.records.sqlAssessC },
    TOKENS.peerB
  );
  assert.equal(lqPeerView.status, 200);
  const lqPeerEditDenied = await leadQual.invoke(
    {
      action: 'submit-sql-evidence',
      organization_id: IDS.orgA,
      assessment_id: IDS.records.sqlAssessC,
      evidence: [{ dimension_code: 'metrics', evidence_object_id: 'EV_1', evidence_content: '20% ROI' }]
    },
    TOKENS.peerB
  );
  assert.equal(lqPeerEditDenied.status, 403);
  assert.equal(lqPeerEditDenied.data.code, 'READ_ONLY_SHARE_ACCESS');

  // Rep C explicitly grants Manager 'edit' share -> Manager can now submit SQL evidence (200)
  const grantMgrSqlEdit = await uoam.invoke(
    {
      action: 'share-business-record',
      organization_id: IDS.orgA,
      resource_type: 'opportunity',
      resource_id: IDS.records.oppC,
      target_membership_id: IDS.mems.manager,
      access_level: 'edit'
    },
    TOKENS.repC
  );
  assert.equal(grantMgrSqlEdit.status, 200);
  const lqMgrEditAllowed = await leadQual.invoke(
    {
      action: 'submit-sql-evidence',
      organization_id: IDS.orgA,
      assessment_id: IDS.records.sqlAssessC,
      evidence: [{ dimension_code: 'metrics', evidence_object_id: 'EV_1', evidence_content: '20% ROI' }]
    },
    TOKENS.manager
  );
  assert.equal(lqMgrEditAllowed.status, 200);

  // --- PIPELINE ASSESSMENT ---
  const pipeMgrView = await pipeline.invoke(
    { action: 'get-assessment-context', organization_id: IDS.orgA, pipeline_id: IDS.records.pipeIdC },
    TOKENS.manager
  );
  assert.equal(pipeMgrView.status, 200);

  const pipeMgrEditDenied = await pipeline.invoke(
    {
      action: 'submit-pipeline-evidence',
      organization_id: IDS.orgA,
      pipeline_id: IDS.records.pipeIdC,
      evidence_records: [{ evidence_object_id: 'E1', dimension_code: 'PA1', evidence_statement: 'Confirmed timeline' }]
    },
    TOKENS.manager
  );
  assert.equal(pipeMgrEditDenied.status, 403);
  assert.equal(pipeMgrEditDenied.data.code, 'READ_ONLY_MANAGER_ACCESS');

  const pipePeerDenied = await pipeline.invoke(
    { action: 'get-assessment-context', organization_id: IDS.orgA, pipeline_id: IDS.records.pipeIdC },
    TOKENS.peerB
  );
  assert.equal(pipePeerDenied.status, 403);

  const pipeSuperDenied = await pipeline.invoke(
    { action: 'get-assessment-context', organization_id: IDS.orgA, pipeline_id: IDS.records.pipeIdC },
    TOKENS.superAdmin
  );
  assert.equal(pipeSuperDenied.status, 403);
  assert.equal(pipeSuperDenied.data.code, 'ORGANIZATION_ACCESS_DENIED');

  // Rep C shares pipeline_opportunity with Manager ('edit') -> Manager can now submit evidence (200)
  await uoam.invoke(
    {
      action: 'share-business-record',
      organization_id: IDS.orgA,
      resource_type: 'pipeline_opportunity',
      resource_id: IDS.records.pipeIdC,
      target_membership_id: IDS.mems.manager,
      access_level: 'edit'
    },
    TOKENS.repC
  );
  const pipeMgrEditAllowed = await pipeline.invoke(
    {
      action: 'submit-pipeline-evidence',
      organization_id: IDS.orgA,
      pipeline_id: IDS.records.pipeIdC,
      evidence_records: [{ evidence_object_id: 'E1', dimension_code: 'PA1', evidence_statement: 'Confirmed timeline' }]
    },
    TOKENS.manager
  );
  assert.equal(pipeMgrEditAllowed.status, 200);

  // --- REVENUE INTELLIGENCE ---
  // Manager views saved analyses -> sees subordinate Rep C's run, does NOT see unrelated Other Rep's run
  const riMgrList = await ri.invoke(
    { action: 'list_saved_analyses', organization_id: IDS.orgA },
    TOKENS.manager
  );
  assert.equal(riMgrList.status, 200);
  const listedIds = (riMgrList.data.analyses || []).map((a: any) => a.analysis_id);
  assert.ok(listedIds.includes(IDS.records.riAnalysisC), 'Manager should see subordinate Rep C RI run');
  assert.ok(!listedIds.includes(IDS.records.riAnalysisOther), 'Manager must not see non-subordinate RI run');

  const riMgrDetail = await ri.invoke(
    { action: 'get_analysis_detail', organization_id: IDS.orgA, analysis_id: IDS.records.riAnalysisC },
    TOKENS.manager
  );
  assert.equal(riMgrDetail.status, 200);

  const riMgrReadiness = await ri.invoke(
    { action: 'evaluate_readiness', organization_id: IDS.orgA },
    TOKENS.manager
  );
  assert.equal(riMgrReadiness.status, 200);

  // Manager CANNOT delete subordinate's RI run (403 READ_ONLY_MANAGER_ACCESS)
  const riMgrDeleteDenied = await ri.invoke(
    { action: 'delete_analysis', organization_id: IDS.orgA, analysis_id: IDS.records.riAnalysisC },
    TOKENS.manager
  );
  assert.equal(riMgrDeleteDenied.status, 403);
  assert.equal(riMgrDeleteDenied.data.code, 'READ_ONLY_MANAGER_ACCESS');

  // Unshared Peer B cannot access Rep C's RI run and sees empty saved analyses
  const riPeerList = await ri.invoke(
    { action: 'list_saved_analyses', organization_id: IDS.orgA },
    TOKENS.peerB
  );
  assert.equal(riPeerList.status, 200);
  assert.equal((riPeerList.data.analyses || []).length, 0);

  const riPeerDetailDenied = await ri.invoke(
    { action: 'get_analysis_detail', organization_id: IDS.orgA, analysis_id: IDS.records.riAnalysisC },
    TOKENS.peerB
  );
  assert.equal(riPeerDetailDenied.status, 403);

  // Non-member Super Admin blocked (403 ORGANIZATION_ACCESS_DENIED)
  const riSuperDenied = await ri.invoke(
    { action: 'get_analysis_detail', organization_id: IDS.orgA, analysis_id: IDS.records.riAnalysisC },
    TOKENS.superAdmin
  );
  assert.equal(riSuperDenied.status, 403);
  assert.equal(riSuperDenied.data.code, 'ORGANIZATION_ACCESS_DENIED');
});

test('Browser org/user workspace isolation scrubs revos_uo_* caches on org/user switches while preserving scopedStorageKey', async () => {
  const storageMap = new Map<string, string>();
  const listeners = new Map<string, Array<(evt: any) => void>>();

  (globalThis as any).CustomEvent = class {
    type: string;
    detail: any;
    constructor(type: string, init?: { detail?: any }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };

  (globalThis as any).window = {
    localStorage: {
      get length() {
        return storageMap.size;
      },
      key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageMap.set(k, v);
      },
      removeItem: (k: string) => {
        storageMap.delete(k);
      }
    },
    addEventListener: (type: string, fn: (evt: any) => void) => {
      const list = listeners.get(type) || [];
      list.push(fn);
      listeners.set(type, list);
    },
    removeEventListener: (type: string, fn: (evt: any) => void) => {
      listeners.set(
        type,
        (listeners.get(type) || []).filter((f) => f !== fn)
      );
    },
    dispatchEvent: (evt: any) => {
      for (const fn of listeners.get(evt.type) || []) {
        fn(evt);
      }
      return true;
    }
  };

  const iso = await import('../src/apps/revos/utils/userIsolation');

  const orgChanges: Array<string | null> = [];
  const unsub = iso.subscribeRevOSOrgChange((orgId) => orgChanges.push(orgId));

  iso.setActiveRevOSUserId('user-1');
  iso.setActiveRevOSOrganizationId('org-alpha');

  assert.equal(iso.scopedStorageKey('mql_deleted_lead_ids', 'user-1'), 'revos_u_user-1__mql_deleted_lead_ids');
  assert.equal(
    iso.scopedOrgStorageKey('gtmos_projects', 'org-alpha', 'user-1'),
    'revos_uo_user-1__org_org-alpha__gtmos_projects'
  );

  iso.setScopedOrgStorageItem('gtmos_projects', '[{"id":"p1"}]');
  assert.equal(
    storageMap.get('revos_uo_user-1__org_org-alpha__gtmos_projects'),
    '[{"id":"p1"}]'
  );

  // Switching organization scrubs revos_uo_* caches and fires event
  iso.setActiveRevOSOrganizationId('org-beta');
  assert.equal(storageMap.has('revos_uo_user-1__org_org-alpha__gtmos_projects'), false);
  assert.deepEqual(orgChanges, ['org-alpha', 'org-beta']);

  // Switching user scrubs workspace caches and resets active org to null
  iso.setScopedOrgStorageItem('gtmos_projects', '[{"id":"p2"}]');
  iso.setActiveRevOSUserId('user-2');
  assert.equal(iso.getActiveRevOSOrganizationId(), null);
  assert.equal(storageMap.has('revos_uo_user-1__org_org-beta__gtmos_projects'), false);

  unsub();
  delete (globalThis as any).window;
});
