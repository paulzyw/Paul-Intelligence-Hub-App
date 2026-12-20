import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import { buildSelfContainedVeEdgeBundle } from '../scripts/bundle-ve-edge';

type Row = Record<string, any>;

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261227_value_engineering_foundation.sql'
);
const EDGE_FN_PATH = path.resolve(
  process.cwd(),
  'supabase/functions/value-engineering/index.ts'
);
const UOAM_TYPES_PATH = path.resolve(process.cwd(), 'src/apps/revos/types/uoam.ts');

const ALL_35_VE_TABLES = [
  've_projects',
  've_project_context_snapshots',
  've_solution_profiles',
  've_solution_capabilities',
  've_solution_mappings',
  've_workflow_steps',
  've_workshops',
  've_workshop_questions',
  've_workshop_responses',
  've_workshop_reports',
  've_evidence',
  've_evidence_links',
  've_dimension_assessments',
  've_business_problems',
  've_root_causes',
  've_business_impacts',
  've_value_drivers',
  've_value_driver_relationships',
  've_value_hypotheses',
  've_baselines_kpis',
  've_assumptions',
  've_financial_models',
  've_benefit_streams',
  've_cost_streams',
  've_financial_scenarios',
  've_financial_calculation_runs',
  've_financial_sensitivities',
  've_business_cases',
  've_business_case_versions',
  've_executive_communications',
  've_realization_plans',
  've_realization_activities',
  've_realization_measurements',
  've_ai_reasoning_runs',
  've_impact_flags',
] as const;

function createMockSupabaseClient(
  db: Record<string, Row[]>,
  options: {
    authUsers: Record<string, { id: string; email: string }>;
    callerUserId?: string | null;
    authorizedByUser?: Record<string, { authorized: boolean; org_id?: string; membership_id?: string; organizational_unit_id?: string; code?: string; http_status?: number; message?: string }>;
    geminiResponseText?: string;
    canEditProject?: (userId: string | null, projectId: string) => boolean;
    canViewProject?: (userId: string | null, projectId: string) => boolean;
    quotaLimitByOrg?: Record<string, number>;
    geminiCalls?: Array<Record<string, any>>;
    simulateMissingDeletedColumns?: boolean;
  }
) {
  const ensureTable = (t: string) => {
    if (!db[t]) db[t] = [];
    return db[t];
  };

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let payload: any = null;
    let isCountHead = false;
    let orderCol: string | null = null;
    let orderAsc = true;
    let rowLimit: number | null = null;

    const applyFilterVisibility = (rows: Row[]): Row[] => {
      // Simulate strict UOAMS RLS when using userClient (callerUserId set)
      if (!options.callerUserId) return rows;
      if (table === 've_projects') {
        return rows.filter((r) =>
          options.canViewProject ? options.canViewProject(options.callerUserId ?? null, r.id) : false
        );
      }
      if (table.startsWith('ve_')) {
        return rows.filter((r) =>
          options.canViewProject ? options.canViewProject(options.callerUserId ?? null, r.ve_project_id) : false
        );
      }
      if (table === 'opportunities' || table === 'pipeline_opportunities') {
        const callerAuth = options.authorizedByUser?.[options.callerUserId];
        return rows.filter((r) => r.org_id && callerAuth?.org_id && r.org_id === callerAuth.org_id);
      }
      return rows;
    };

    const exec = async (mode?: 'single' | 'maybeSingle') => {
      const rows = ensureTable(table);
      if (op === 'insert') {
        const items = (Array.isArray(payload) ? payload : [payload]).map((r) => ({
          id: r.id || crypto.randomUUID(),
          created_at: r.created_at || new Date().toISOString(),
          updated_at: r.updated_at || new Date().toISOString(),
          ...r,
        }));
        rows.push(...items);
        if (mode) return { data: items[0] || null, error: null };
        return { data: items, error: null };
      }
      if (op === 'update') {
        if (
          options.simulateMissingDeletedColumns &&
          table === 've_projects' &&
          payload &&
          ('deleted_at' in payload || 'deleted_by' in payload)
        ) {
          return {
            data: null,
            error: {
              code: 'PGRST204',
              message: "Could not find the 'deleted_at' column of 've_projects' in the schema cache",
            },
          };
        }
        const matched = rows.filter((r) => filters.every((fn) => fn(r)));
        for (const row of matched) {
          Object.assign(row, payload);
        }
        if (mode) return { data: matched[0] || null, error: null };
        return { data: matched, error: null };
      }
      if (op === 'delete') {
        const remaining = rows.filter((r) => !filters.every((fn) => fn(r)));
        db[table] = remaining;
        return { data: null, error: null };
      }

      let matched = applyFilterVisibility(rows).filter((r) => filters.every((fn) => fn(r)));
      if (orderCol) {
        matched = [...matched].sort((a, b) => {
          const av = a[orderCol!];
          const bv = b[orderCol!];
          if (av === bv) return 0;
          return (av < bv ? -1 : 1) * (orderAsc ? 1 : -1);
        });
      }
      const totalCount = matched.length;
      if (rowLimit !== null) matched = matched.slice(0, rowLimit);
      if (isCountHead) return { data: null, count: totalCount, error: null };
      if (mode === 'single') return { data: matched[0] || null, error: matched[0] ? null : { message: 'Not found' } };
      if (mode === 'maybeSingle') return { data: matched[0] || null, error: null };
      return { data: matched.map((r) => ({ ...r })), error: null, count: totalCount };
    };

    const builder: any = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) isCountHead = true;
        return builder;
      },
      insert(data: any) {
        op = 'insert';
        payload = data;
        return builder;
      },
      update(data: any) {
        op = 'update';
        payload = data;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: any) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: any) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      is(col: string, val: any) {
        filters.push((r) => (val === null ? r[col] == null : r[col] === val));
        return builder;
      },
      in(col: string, vals: any[]) {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending !== false;
        return builder;
      },
      limit(n: number) {
        rowLimit = n;
        return builder;
      },
      single: () => exec('single'),
      maybeSingle: () => exec('maybeSingle'),
      then: (resolve: any, reject: any) => exec().then(resolve, reject),
    };
    return builder;
  };

  return {
    auth: {
      async getUser(token: string) {
        const user = options.authUsers[token];
        if (!user) return { data: { user: null }, error: { message: 'Invalid token' } };
        return { data: { user }, error: null };
      },
    },
    from: (table: string) => makeBuilder(table),
    async rpc(fnName: string, args: Record<string, any>) {
      if (fnName === 'verify_revos_authorization') {
        const verdict = options.authorizedByUser?.[args.p_user_id];
        if (!verdict) {
          return { data: { authorized: false, http_status: 403, code: 'FORBIDDEN', message: 'Denied' }, error: null };
        }
        return { data: verdict, error: null };
      }
      if (fnName === 'uoam_can_access_ve_project') {
        if (args.p_access_mode === 'edit' && options.canEditProject) {
          return { data: options.canEditProject(options.callerUserId ?? null, args.p_project_id), error: null };
        }
        return { data: options.canViewProject ? options.canViewProject(options.callerUserId ?? null, args.p_project_id) : false, error: null };
      }
      if (fnName === 'check_revos_quantity_quota') {
        const orgId = args.p_org_id || '';
        const used = (db.ve_business_cases || []).filter((bc) => !orgId || bc.org_id === orgId).length;
        const limit = options.quotaLimitByOrg?.[orgId] ?? 5;
        return {
          data: {
            allowed: used + Number(args.p_delta ?? 1) <= limit,
            used,
            limit,
            remaining: Math.max(0, limit - used),
          },
          error: null,
        };
      }
      if (fnName === 'check_gemini_quota_access') {
        return { data: { allowed: true, http_status: 200 }, error: null };
      }
      if (fnName === 'record_gemini_usage') {
        options.geminiCalls?.push(args);
        return { data: null, error: null };
      }
      return { data: null, error: null };
    },
  };
}

function loadVeEdgeHandler(options: {
  db: Record<string, Row[]>;
  authUsers: Record<string, { id: string; email: string }>;
  authorizedByUser: Record<string, any>;
  geminiResponseText?: string;
  canViewProject?: (userId: string | null, projectId: string) => boolean;
  canEditProject?: (userId: string | null, projectId: string) => boolean;
  quotaLimitByOrg?: Record<string, number>;
  geminiCalls?: Array<Record<string, any>>;
  simulateMissingDeletedColumns?: boolean;
}) {
  const buildResult = esbuild.buildSync({
    entryPoints: [EDGE_FN_PATH],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'es2022',
    external: [
      'https://deno.land/*',
      'https://esm.sh/*',
      'npm:@google/genai',
    ],
  });

  const code = buildResult.outputFiles[0].text;
  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const envMap: Record<string, string> = {
    SUPABASE_URL: 'https://mock.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-secret',
    SUPABASE_ANON_KEY: 'anon-public-key',
    GEMINI_API_KEY: 'mock-gemini-key',
  };

  const sandbox: any = {
    Deno: {
      env: {
        get: (k: string) => envMap[k] || '',
      },
    },
    crypto,
    Response,
    Request,
    Headers,
    URL,
    console,
    Date,
    Set,
    Map,
    Promise,
    JSON,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Error,
    RegExp,
    module: { exports: {} },
    exports: {},
    require: (id: string) => {
      if (id.startsWith('https://deno.land/')) {
        return {
          serve: (fn: (req: Request) => Promise<Response>) => {
            capturedHandler = fn;
          },
        };
      }
      if (id.startsWith('https://esm.sh/@supabase/supabase-js')) {
        return {
          createClient: (_url: string, _key: string, clientOpts?: any) => {
            const hdrAuth = clientOpts?.global?.headers?.Authorization || '';
            const token = hdrAuth.startsWith('Bearer ') ? hdrAuth.slice(7).trim() : null;
            const caller = token ? options.authUsers[token]?.id || null : null;
            return createMockSupabaseClient(options.db, {
              ...options,
              callerUserId: caller,
            });
          },
        };
      }
      if (id === 'npm:@google/genai') {
        return {
          Type: {
            OBJECT: 'OBJECT',
            STRING: 'STRING',
            ARRAY: 'ARRAY',
            BOOLEAN: 'BOOLEAN',
          },
          GoogleGenAI: class MockGoogleGenAI {
            models = {
              generateContent: async () => ({
                text: options.geminiResponseText || '{}',
                usageMetadata: {
                  promptTokenCount: 410,
                  candidatesTokenCount: 220,
                  thoughtsTokenCount: 15,
                  totalTokenCount: 645,
                  cachedContentTokenCount: 0,
                },
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected runtime import in VE Edge Function: ${id}`);
    },
  };

  vm.runInNewContext(code, sandbox, { filename: 'value-engineering-edge.cjs' });
  assert.ok(capturedHandler, 'Edge Function must register serve() handler');
  return capturedHandler!;
}

test('SQL Migration: defines all 35 VE tables, revokes anon, enables RLS, and enforces zero super_admin bypass', () => {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

  for (const tbl of ALL_35_VE_TABLES) {
    assert.match(
      sql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`),
      `Missing VE table definition: ${tbl}`
    );
    assert.ok(
      sql.includes(`'${tbl}'`),
      `Missing ${tbl} in RLS hardening array`
    );
  }

  assert.match(sql, /REVOKE ALL ON TABLE public\.%I FROM anon/);
  assert.match(sql, /ALTER TABLE public\.%I ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /'engine\.value_engineering\.access'/);
  assert.match(sql, /'ve_project'/);

  const nonCommentSql = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  // Confirm zero super_admin bypass or unauthenticated USING (true)
  assert.doesNotMatch(nonCommentSql, /super_admin/i);
  assert.doesNotMatch(nonCommentSql, /TO\s+(anon|authenticated)\s+USING\s*\(\s*true\s*\)/i);
  assert.doesNotMatch(sql, /ABC Pharmaceutical|Clinical Trial/i);
});

test('SQL Migration: enforces immutability triggers, private ve-evidence bucket, and ENT-005 quota counting active + archived cases', () => {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

  // Immutability triggers
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.ve_guard_immutable_records\(\)/);
  assert.match(sql, /CREATE TRIGGER trg_ve_guard_immutable_calc_runs/);
  assert.match(sql, /CREATE TRIGGER trg_ve_guard_immutable_bc_versions/);
  assert.match(sql, /VE_VERSION_CONFLICT/);

  // Private storage bucket + UUID-guarded paths
  assert.match(sql, /'ve-evidence',\s*'ve-evidence',\s*false/s);
  assert.match(sql, /uoam_can_access_ve_project\(split_part\(name, '\/', 2\)::uuid/);

  // ENT-005 quota counting rule: ALL rows under org (no archived filter)
  assert.match(
    sql,
    /SELECT COUNT\(\*\)::INTEGER INTO v_ve_cases\s+FROM public\.ve_business_cases bc\s+WHERE bc\.org_id = p_org_id;/s
  );
  assert.match(sql, /v_key IN \('ve', 've_case', 've_business_case', 've_business_case_quantity'\)/);
  assert.match(sql, /CREATE TRIGGER trg_zz_enforce_quantity_quota_ve_business_cases/);
  assert.match(sql, /CREATE TRIGGER trg_sync_ve_business_cases_used/);
});

test('UOAMS Types: includes ve_project in RecordShareResourceType', () => {
  const uoamTypes = fs.readFileSync(UOAM_TYPES_PATH, 'utf8');
  assert.match(uoamTypes, /\| 've_project'/);
});

test('Edge Function Bundle: index.ts is self-contained (zero relative imports) and synced with app.ts + _shared/ve-config', async () => {
  const actualIndex = fs.readFileSync(EDGE_FN_PATH, 'utf8');
  const expectedBundle = await buildSelfContainedVeEdgeBundle();
  assert.equal(
    actualIndex,
    expectedBundle,
    'supabase/functions/value-engineering/index.ts is out of sync; run npx tsx scripts/bundle-ve-edge.ts'
  );
  assert.doesNotMatch(
    actualIndex,
    /^\s*(import|export)\b.*from\s+["']\.\.?\//m,
    'Deployable index.ts must not contain relative ./ or ../ imports'
  );
});

test('Edge Function Security: rejects unauthenticated/anon requests (401) and non-entitled users (403)', async () => {
  const handler = loadVeEdgeHandler({
    db: {},
    authUsers: {
      'tok-denied': { id: 'user-denied', email: 'denied@example.com' },
    },
    authorizedByUser: {
      'user-denied': {
        authorized: false,
        http_status: 403,
        code: 'FEATURE_NOT_ENTITLED',
        message: 'Value Engineering engine is disabled for your organization.',
      },
    },
  });

  // 1. Health endpoint works without user token
  const healthRes = await handler(new Request('https://edge.local?action=health', { method: 'GET' }));
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.success, true);
  assert.equal(healthJson.data.counts.value_drivers, 29);

  // 2. Missing bearer token -> 401 VE_AUTHENTICATION_REQUIRED
  const unauthRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'list_projects' }),
    })
  );
  assert.equal(unauthRes.status, 401);
  const unauthJson = await unauthRes.json();
  assert.equal(unauthJson.success, false);
  assert.equal(unauthJson.error.code, 'VE_AUTHENTICATION_REQUIRED');

  // 3. Anon key masquerading as user token -> 401
  const anonRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer anon-public-key',
      },
      body: JSON.stringify({ action: 'list_projects' }),
    })
  );
  assert.equal(anonRes.status, 401);

  // 4. Non-entitled user -> 403 VE_FEATURE_NOT_ENTITLED
  const deniedRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-denied',
      },
      body: JSON.stringify({ action: 'list_projects' }),
    })
  );
  assert.equal(deniedRes.status, 403);
  const deniedJson = await deniedRes.json();
  assert.equal(deniedJson.error.code, 'VE_FEATURE_NOT_ENTITLED');
});

test('Edge Function Lifecycle: creates project (14 steps + 6 workshops + v1 snapshot), validates IDs, isolates orgs, tracks quota, and runs VE-AI-01 safely', async () => {
  const orgA = '11111111-1111-4111-8111-111111111111';
  const orgB = '22222222-2222-4222-8222-222222222222';
  const userA = 'aaaaaaa1-1111-4111-8111-111111111111';
  const userB = 'bbbbbbb2-2222-4222-8222-222222222222';
  const oppA = '99999999-1111-4111-8111-111111111111';

  const db: Record<string, Row[]> = {
    opportunities: [
      {
        id: oppA,
        org_id: orgA,
        company_name: 'Acme Grid Corp',
        industry: 'Utilities',
        revenue_motion: 'Enterprise New Logo',
        opportunity_name: 'Grid Operations Modernization',
        description: 'Modernizing dispatch visibility across regional substations.',
        updated_at: new Date().toISOString(),
      },
    ],
    ve_business_cases: [
      { id: 'bc-active', org_id: orgA, business_case_status: 'approved' },
      { id: 'bc-archived', org_id: orgA, business_case_status: 'archived', archived_at: new Date().toISOString() },
    ],
  };

  const geminiCalls: Array<Record<string, any>> = [];
  const validAiOutput = JSON.stringify({
    analysis_summary: 'Customer operates capital-intensive grid operations under reliability pressure.',
    customer_context: {
      business_segment_id: 'SEG-UTL-01',
      business_context: 'Regulated utility distribution network seeking dispatch modernization.',
      operating_characteristics: ['Multi-region field dispatch', 'Strict outage SLA targets'],
      relevant_business_processes: ['Outage response', 'Crew scheduling'],
    },
    revenue_motion_context: {
      solution_engagement_motion_id: 'SEM-01',
      customer_growth_motion_id: 'CGM-01',
      interpretation: 'Consultative enterprise new-logo evaluation requiring cross-functional justification.',
    },
    solution_context: {
      solution_category_id: 'SOL-EAM-01',
      actual_proposed_solution: 'GridOps Unified Platform',
      documented_capabilities: ['Real-time substation telemetry'],
      unverified_capability_claims: ['Automated crew rerouting'],
      missing_solution_information: ['Current dispatch dispatch cycle time baseline'],
    },
    discovery_priorities: ['Verify outage dispatch latency'],
    classification_inconsistencies: [],
    information_gaps: ['No verified customer downtime KPI baseline supplied yet'],
    evidence_references: ['FABRICATED-EVIDENCE-ID'],
    confidence: 'medium',
    recommended_actions: ['Schedule WS-01 Business Context workshop'],
    user_confirmation_required: true,
  });

  const handler = loadVeEdgeHandler({
    db,
    authUsers: {
      'tok-a': { id: userA, email: 'alice@orga.com' },
      'tok-b': { id: userB, email: 'bob@orgb.com' },
    },
    authorizedByUser: {
      [userA]: {
        authorized: true,
        org_id: orgA,
        membership_id: 'mem-a',
        organizational_unit_id: 'unit-a',
        organization_type: 'Enterprise',
      },
      [userB]: {
        authorized: true,
        org_id: orgB,
        membership_id: 'mem-b',
        organizational_unit_id: 'unit-b',
        organization_type: 'Enterprise',
      },
    },
    canViewProject: (uid, pid) => {
      const p = (db.ve_projects || []).find((r) => r.id === pid);
      if (!p) return false;
      if (uid === userA) return p.org_id === orgA;
      if (uid === userB) return p.org_id === orgB;
      return false;
    },
    canEditProject: (uid, pid) => {
      const p = (db.ve_projects || []).find((r) => r.id === pid);
      if (!p) return false;
      if (uid === userA) return p.org_id === orgA;
      if (uid === userB) return p.org_id === orgB;
      return false;
    },
    quotaLimitByOrg: { [orgA]: 20 },
    geminiResponseText: validAiOutput,
    geminiCalls,
  });

  // 1. Check quota counts both active + archived business cases (2 total)
  const quotaRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'get_quota_status' }),
    })
  );
  const quotaJson = await quotaRes.json();
  assert.equal(quotaRes.status, 200);
  assert.equal(quotaJson.data.used, 2);
  assert.equal(quotaJson.data.limit, 20);

  // 2. Reject invalid classification ID cleanly with VE_VALIDATION_ERROR
  const invalidClassRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({
        action: 'create_project',
        project_name: 'Bad Config Test',
        customer_organization_name: 'Acme Grid Corp',
        customer_business_segment_id: 'SEG-DOES-NOT-EXIST',
      }),
    })
  );
  assert.equal(invalidClassRes.status, 400);
  assert.equal((await invalidClassRes.json()).error.code, 'VE_VALIDATION_ERROR');

  // 3. Create VE Project with linked opportunity
  const createRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({
        action: 'create_project',
        project_name: 'Acme Grid Modernization Value Case',
        customer_organization_name: 'Acme Grid Corp',
        project_objective: 'Quantify dispatch productivity and outage duration savings.',
        primary_opportunity_id: oppA,
        primary_opportunity_source: 'opportunities',
        customer_business_segment_id: 'not_yet_determined',
        initial_solution_profile: {
          solution_name: 'GridOps Unified Platform',
          vendor_name: 'GridTech',
          deployment_model: 'Cloud SaaS',
        },
      }),
    })
  );
  assert.equal(createRes.status, 201);
  const createdJson = await createRes.json();
  assert.equal(createdJson.success, true);
  const projectId = createdJson.data.project.id;
  assert.equal(createdJson.data.workflow_steps.length, 14);
  assert.equal(createdJson.data.workshops.length, 6);
  assert.equal(createdJson.data.latest_snapshot.version_number, 1);
  assert.equal(createdJson.data.solution_profile.solution_name, 'GridOps Unified Platform');

  // 4. Cross-org user B CANNOT read or mutate User A's VE project
  const crossOrgRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-b' },
      body: JSON.stringify({ action: 'get_project', ve_project_id: projectId }),
    })
  );
  assert.equal(crossOrgRes.status, 404);
  assert.equal((await crossOrgRes.json()).error.code, 'VE_PROJECT_NOT_FOUND');

  // 5. Update project classifications -> triggers v2 snapshot + downstream impact flag
  const updateRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({
        action: 'update_project',
        ve_project_id: projectId,
        customer_business_segment_id: 'not_yet_determined',
        project_objective: 'Quantify outage response time reduction and field dispatch efficiency.',
      }),
    })
  );
  assert.equal(updateRes.status, 200);
  const updJson = await updateRes.json();
  assert.equal(updJson.data.new_snapshot.version_number, 2);
  assert.ok((db.ve_impact_flags || []).some((f) => f.ve_project_id === projectId && f.flag_status === 'open'));

  // 6. Run VE-AI-01 Customer Context Analyzer -> strips fabricated evidence IDs, invalid taxonomy IDs fallback cleanly, meters tokens
  const aiRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({
        action: 'run_ai_context_analysis',
        ve_project_id: projectId,
      }),
    })
  );
  assert.equal(aiRes.status, 200);
  const aiJson = await aiRes.json();
  assert.equal(aiJson.data.user_confirmation_required, true);
  assert.deepEqual(aiJson.data.analysis.evidence_references, []);
  assert.equal(aiJson.data.reasoning_run.output_status, 'completed');
  assert.equal(geminiCalls.length, 1);
  assert.equal(geminiCalls[0].p_engine, 'value_engineering');
  assert.equal(geminiCalls[0].p_model, 'gemini-3.1-flash-lite');
});

test('Project updated_at sync: child mutations/AI runs refresh ve_projects.updated_at and list_projects/get_project surface latest child activity', async () => {
  const orgA = crypto.randomUUID();
  const userA = crypto.randomUUID();
  const memberA = crypto.randomUUID();
  const unitA = crypto.randomUUID();
  const proj1 = crypto.randomUUID();
  const proj2 = crypto.randomUUID();

  const createdOld = '2026-01-10T00:00:00.000Z';
  const createdMid = '2026-01-15T00:00:00.000Z';
  const childNewer = '2026-06-20T12:34:56.000Z';

  const db: Record<string, Row[]> = {
    ve_projects: [
      {
        id: proj1,
        org_id: orgA,
        owner_membership_id: memberA,
        organizational_unit_id: unitA,
        project_name: 'Legacy Project With Newer Child',
        customer_organization_name: 'Customer One',
        customer_business_segment_id: 'not_yet_determined',
        solution_engagement_motion_id: 'not_yet_determined',
        customer_growth_motion_id: 'not_yet_determined',
        primary_solution_category_id: 'not_yet_determined',
        classification_status: 'complete',
        workflow_status: 'in_progress',
        current_phase: 'PHASE_1',
        project_health: 'on_track',
        archived_at: null,
        created_by: userA,
        updated_by: userA,
        created_at: createdOld,
        updated_at: createdOld,
      },
      {
        id: proj2,
        org_id: orgA,
        owner_membership_id: memberA,
        organizational_unit_id: unitA,
        project_name: 'Newer Project With No Child Edits',
        customer_organization_name: 'Customer Two',
        customer_business_segment_id: 'not_yet_determined',
        solution_engagement_motion_id: 'not_yet_determined',
        customer_growth_motion_id: 'not_yet_determined',
        primary_solution_category_id: 'not_yet_determined',
        classification_status: 'complete',
        workflow_status: 'in_progress',
        current_phase: 'PHASE_1',
        project_health: 'on_track',
        archived_at: null,
        created_by: userA,
        updated_by: userA,
        created_at: createdMid,
        updated_at: createdMid,
      },
    ],
    ve_business_problems: [
      {
        id: crypto.randomUUID(),
        org_id: orgA,
        ve_project_id: proj1,
        problem_title: 'Manual triage delay',
        created_at: childNewer,
        updated_at: childNewer,
      },
    ],
  };

  const handler = loadVeEdgeHandler({
    db,
    authUsers: { 'tok-a': { id: userA, email: 'a@example.com' } },
    authorizedByUser: {
      [userA]: {
        authorized: true,
        org_id: orgA,
        membership_id: memberA,
        organizational_unit_id: unitA,
        organization_type: 'Enterprise',
      },
    },
    geminiResponseText: JSON.stringify({
      analysis_summary: 'Customer operates regional operations under modernization pressure.',
      customer_context: {
        business_segment_id: 'not_yet_determined',
        business_context: 'Customer context analysis.',
        operating_characteristics: ['Regional ops'],
        relevant_business_processes: ['Core ops'],
      },
      revenue_motion_context: {
        solution_engagement_motion_id: 'not_yet_determined',
        customer_growth_motion_id: 'not_yet_determined',
        interpretation: 'Standard evaluation motion.',
      },
      solution_context: {
        solution_category_id: 'not_yet_determined',
        actual_proposed_solution: 'Proposed platform',
        documented_capabilities: [],
        unverified_capability_claims: [],
        missing_solution_information: [],
      },
      discovery_priorities: ['Validate KPI baseline'],
      classification_inconsistencies: [],
      information_gaps: [],
      evidence_references: [],
      confidence: 'medium',
      recommended_actions: ['Complete WS-01'],
      user_confirmation_required: true,
    }),
    canEditProject: (uid, pid) => uid === userA && (pid === proj1 || pid === proj2),
    canViewProject: (uid, pid) => uid === userA && (pid === proj1 || pid === proj2),
  });

  // 1. list_projects surfaces childNewer for proj1, sorts proj1 before proj2, and does NOT mutate ve_projects row
  const listRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'list_projects' }),
    })
  );
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.equal(listJson.data.projects[0].id, proj1);
  assert.equal(listJson.data.projects[0].updated_at, childNewer);
  assert.equal(listJson.data.projects[1].id, proj2);
  assert.equal(listJson.data.projects[1].updated_at, createdMid);
  assert.equal(db.ve_projects.find((p) => p.id === proj2)!.updated_at, createdMid);

  // 2. get_project surfaces childNewer for proj1 without mutating proj2
  const getRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'get_project', ve_project_id: proj1 }),
    })
  );
  const getJson = await getRes.json();
  assert.equal(getRes.status, 200, JSON.stringify(getJson));
  assert.equal(getJson.data.project.updated_at, childNewer);
  assert.equal(db.ve_projects.find((p) => p.id === proj1)!.updated_at, createdOld);

  // 3. Unauthorized mutation (401) does NOT bump ve_projects.updated_at
  const unauthRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upsert_solution_profile',
        ve_project_id: proj2,
        solution_name: 'Should Fail',
      }),
    })
  );
  assert.equal(unauthRes.status, 401);
  assert.equal(db.ve_projects.find((p) => p.id === proj2)!.updated_at, createdMid);

  // 4. Child mutation (upsert_solution_profile) DOES refresh ve_projects.updated_at on proj2
  const mutateRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({
        action: 'upsert_solution_profile',
        ve_project_id: proj2,
        solution_name: 'Updated Solution Name',
      }),
    })
  );
  assert.equal(mutateRes.status, 200);
  const updatedProj2At = db.ve_projects.find((p) => p.id === proj2)!.updated_at;
  assert.ok(Date.parse(updatedProj2At) > Date.parse(createdMid), 'expected proj2 updated_at to advance after child mutation');

  // 5. AI run (run_ai_context_analysis) refreshes ve_projects.updated_at on proj1
  const beforeAiMs = Date.parse(db.ve_projects.find((p) => p.id === proj1)!.updated_at);
  const aiRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'run_ai_context_analysis', ve_project_id: proj1 }),
    })
  );
  const aiJson = await aiRes.json();
  assert.equal(aiRes.status, 200, JSON.stringify(aiJson));
  const afterAiMs = Date.parse(db.ve_projects.find((p) => p.id === proj1)!.updated_at);
  assert.ok(afterAiMs > beforeAiMs, 'expected proj1 updated_at to advance after AI run');
});

test('delete_project: rejects unauthenticated (401) and cross-org (404), deletes active and archived projects with RESTRICT children cleanly', async () => {
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const userA = crypto.randomUUID();
  const userB = crypto.randomUUID();
  const activeProj = crypto.randomUUID();
  const archivedProj = crypto.randomUUID();
  const bcId = crypto.randomUUID();
  const bcVerId = crypto.randomUUID();

  const db: Record<string, Row[]> = {
    ve_projects: [
      {
        id: activeProj,
        org_id: orgA,
        project_name: 'Active Delete Target',
        customer_organization_name: 'Customer A',
        workflow_status: 'in_progress',
        archived_at: null,
        current_context_version_id: null,
        created_by: userA,
        updated_by: userA,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: archivedProj,
        org_id: orgA,
        project_name: 'Archived Delete Target',
        customer_organization_name: 'Customer B',
        workflow_status: 'archived',
        archived_at: new Date().toISOString(),
        current_context_version_id: null,
        created_by: userA,
        updated_by: userA,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    ve_business_cases: [{ id: bcId, org_id: orgA, ve_project_id: archivedProj }],
    ve_business_case_versions: [{ id: bcVerId, org_id: orgA, ve_project_id: archivedProj, business_case_id: bcId }],
  };

  const handler = loadVeEdgeHandler({
    db,
    authUsers: {
      'tok-a': { id: userA, email: 'a@example.com' },
      'tok-b': { id: userB, email: 'b@example.com' },
    },
    authorizedByUser: {
      [userA]: { authorized: true, org_id: orgA, membership_id: 'm-a', organizational_unit_id: 'u-a', organization_type: 'Enterprise' },
      [userB]: { authorized: true, org_id: orgB, membership_id: 'm-b', organizational_unit_id: 'u-b', organization_type: 'Enterprise' },
    },
    canEditProject: (uid, pid) => {
      const p = (db.ve_projects || []).find((r) => r.id === pid);
      if (!p) return false;
      return (uid === userA && p.org_id === orgA) || (uid === userB && p.org_id === orgB);
    },
    canViewProject: (uid, pid) => {
      const p = (db.ve_projects || []).find((r) => r.id === pid);
      if (!p) return false;
      return (uid === userA && p.org_id === orgA) || (uid === userB && p.org_id === orgB);
    },
  });

  // Unauthenticated caller rejected
  const unauthRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_project', ve_project_id: activeProj }),
    })
  );
  assert.equal(unauthRes.status, 401);
  assert.equal(db.ve_projects.length, 2);

  // Cross-org caller rejected without deleting
  const crossOrgRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-b' },
      body: JSON.stringify({ action: 'delete_project', ve_project_id: activeProj }),
    })
  );
  assert.equal(crossOrgRes.status, 404);
  assert.equal(db.ve_projects.length, 2);

  // Owner deletes active project
  const delActiveRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'delete_project', ve_project_id: activeProj }),
    })
  );
  assert.equal(delActiveRes.status, 200);
  assert.equal(db.ve_projects.some((p) => p.id === activeProj), false);

  // Owner deletes archived project along with RESTRICT-referenced business case + version
  const delArchivedRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'delete_project', ve_project_id: archivedProj }),
    })
  );
  assert.equal(delArchivedRes.status, 200);
  assert.equal(db.ve_projects.length, 0);
  assert.equal(db.ve_business_cases.length, 0);
  assert.equal(db.ve_business_case_versions.length, 0);
});

test('trash_project and restore_project: enforces auth/org isolation, preserves active vs archived status, supports schema fallback, and allows permanent delete from Trash', async () => {
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const userA = crypto.randomUUID();
  const userB = crypto.randomUUID();
  const activeProj = crypto.randomUUID();
  const archivedProj = crypto.randomUUID();

  const db: Record<string, Row[]> = {
    ve_projects: [
      {
        id: activeProj,
        org_id: orgA,
        project_name: 'Active Trash Candidate',
        customer_organization_name: 'Customer Alpha',
        workflow_status: 'in_progress',
        archived_at: null,
        archived_by: null,
        current_context_version_id: null,
        opportunity_context: {},
        created_by: userA,
        updated_by: userA,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: archivedProj,
        org_id: orgA,
        project_name: 'Archived Trash Candidate',
        customer_organization_name: 'Customer Beta',
        workflow_status: 'archived',
        archived_at: '2026-12-01T00:00:00.000Z',
        archived_by: userA,
        current_context_version_id: null,
        opportunity_context: {},
        created_by: userA,
        updated_by: userA,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
  };

  const handler = loadVeEdgeHandler({
    db,
    simulateMissingDeletedColumns: true,
    authUsers: {
      'tok-a': { id: userA, email: 'a@example.com' },
      'tok-b': { id: userB, email: 'b@example.com' },
    },
    authorizedByUser: {
      [userA]: { authorized: true, org_id: orgA, membership_id: 'm-a', organizational_unit_id: 'u-a', organization_type: 'Enterprise' },
      [userB]: { authorized: true, org_id: orgB, membership_id: 'm-b', organizational_unit_id: 'u-b', organization_type: 'Enterprise' },
    },
    canEditProject: (uid, pid) => {
      const p = (db.ve_projects || []).find((r) => r.id === pid);
      if (!p) return false;
      return (uid === userA && p.org_id === orgA) || (uid === userB && p.org_id === orgB);
    },
    canViewProject: (uid, pid) => {
      const p = (db.ve_projects || []).find((r) => r.id === pid);
      if (!p) return false;
      return (uid === userA && p.org_id === orgA) || (uid === userB && p.org_id === orgB);
    },
  });

  // 1. Unauthenticated / cross-org trash & restore blocked
  const unauthTrash = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'trash_project', ve_project_id: activeProj }),
    })
  );
  assert.equal(unauthTrash.status, 401);

  const crossOrgTrash = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-b' },
      body: JSON.stringify({ action: 'trash_project', ve_project_id: activeProj }),
    })
  );
  assert.equal(crossOrgTrash.status, 404);

  // 2. Owner trashes both active and archived projects (exercising missing deleted_at fallback)
  const trashActiveRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'trash_project', ve_project_id: activeProj }),
    })
  );
  assert.equal(trashActiveRes.status, 200);
  const trashActiveJson = await trashActiveRes.json();
  assert.ok(trashActiveJson.data.project.deleted_at);
  assert.equal(trashActiveJson.data.project.workflow_status, 'in_progress');

  const trashArchivedRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'trash_project', ve_project_id: archivedProj }),
    })
  );
  assert.equal(trashArchivedRes.status, 200);
  const trashArchivedJson = await trashArchivedRes.json();
  assert.ok(trashArchivedJson.data.project.deleted_at);
  assert.equal(trashArchivedJson.data.project.workflow_status, 'archived');
  assert.equal(trashArchivedJson.data.project.archived_at, '2026-12-01T00:00:00.000Z');

  // 3. list_projects hides trashed rows by default while reporting accurate trash_count
  const listDefaultRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'list_projects', include_archived: true, include_trashed: false }),
    })
  );
  assert.equal(listDefaultRes.status, 200);
  const listDefaultJson = await listDefaultRes.json();
  assert.equal(listDefaultJson.data.projects.length, 0);
  assert.equal(listDefaultJson.data.trash_count, 2);

  // 4. list_projects with include_trashed: true returns both trashed projects
  const listTrashRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'list_projects', include_archived: true, include_trashed: true }),
    })
  );
  assert.equal(listTrashRes.status, 200);
  const listTrashJson = await listTrashRes.json();
  assert.equal(listTrashJson.data.projects.length, 2);
  assert.equal(listTrashJson.data.trash_count, 2);

  // 5. Cross-org restore blocked
  const crossOrgRestore = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-b' },
      body: JSON.stringify({ action: 'restore_project', ve_project_id: archivedProj }),
    })
  );
  assert.equal(crossOrgRestore.status, 404);

  // 6. Owner restores archived project -> retains archived status and leaves activeProj in Trash
  const restoreArchivedRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'restore_project', ve_project_id: archivedProj }),
    })
  );
  assert.equal(restoreArchivedRes.status, 200);
  const restoreArchivedJson = await restoreArchivedRes.json();
  assert.equal(restoreArchivedJson.data.project.deleted_at, null);
  assert.equal(restoreArchivedJson.data.project.workflow_status, 'archived');
  assert.equal(restoreArchivedJson.data.project.archived_at, '2026-12-01T00:00:00.000Z');

  // 7. Restore active project -> returns cleanly with trash_count = 0
  const restoreActiveRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'restore_project', ve_project_id: activeProj }),
    })
  );
  assert.equal(restoreActiveRes.status, 200);
  const restoreActiveJson = await restoreActiveRes.json();
  assert.equal(restoreActiveJson.data.project.deleted_at, null);
  assert.equal(restoreActiveJson.data.project.workflow_status, 'in_progress');

  const listAfterRestoreRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'list_projects', include_archived: true, include_trashed: false }),
    })
  );
  const listAfterRestoreJson = await listAfterRestoreRes.json();
  assert.equal(listAfterRestoreJson.data.projects.length, 2);
  assert.equal(listAfterRestoreJson.data.trash_count, 0);

  // 8. Trash again then permanently delete from Trash
  await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'trash_project', ve_project_id: activeProj }),
    })
  );
  const permDeleteRes = await handler(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-a' },
      body: JSON.stringify({ action: 'delete_project', ve_project_id: activeProj }),
    })
  );
  assert.equal(permDeleteRes.status, 200);
  assert.equal(db.ve_projects.some((p) => p.id === activeProj), false);
});



