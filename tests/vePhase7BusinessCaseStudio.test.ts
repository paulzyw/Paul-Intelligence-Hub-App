import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import { getVEConfigurationService } from '../src/apps/revos/value-engineering/config';
import {
  VE_REALIZATION_GENERAL_KPI_FILTER,
  buildRealizationVarianceChartData,
  computeRealizationVariance,
  isRealizationVarianceFavorable,
  resolveKpiAutoFillTarget,
} from '../src/apps/revos/value-engineering/services/valueEngineeringService';

type Row = Record<string, any>;

const EDGE_FN_PATH = path.resolve(
  process.cwd(),
  'supabase/functions/value-engineering/index.ts'
);

function createMockSupabaseClient(
  db: Record<string, Row[]>,
  options: {
    authUsers: Record<string, { id: string; email: string }>;
    callerUserId?: string | null;
    authorizedByUser?: Record<string, any>;
    geminiResponder?: (prompt: string) => string;
    canEditProject?: (userId: string | null, projectId: string) => boolean;
    canViewProject?: (userId: string | null, projectId: string) => boolean;
    onRpc?: (fnName: string, args: Record<string, any>) => any;
  }
) {
  const ensureTable = (t: string) => {
    if (!db[t]) db[t] = [];
    return db[t];
  };

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: any = null;
    let upsertConflictCols: string[] = [];
    let isCountHead = false;
    let orderCol: string | null = null;
    let orderAsc = true;
    let rowLimit: number | null = null;

    const applyFilterVisibility = (rows: Row[]): Row[] => {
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

      if (op === 'upsert') {
        const incoming = Array.isArray(payload) ? payload : [payload];
        const affected: Row[] = [];
        for (const item of incoming) {
          const existing = rows.find(
            (r) => upsertConflictCols.length > 0 && upsertConflictCols.every((c) => r[c] === item[c])
          );
          if (existing) {
            Object.assign(existing, item, { updated_at: new Date().toISOString() });
            affected.push(existing);
          } else {
            const inserted = {
              id: item.id || crypto.randomUUID(),
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...item,
            };
            rows.push(inserted);
            affected.push(inserted);
          }
        }
        if (mode) return { data: affected[0] || null, error: null };
        return { data: affected, error: null };
      }

      if (op === 'update') {
        const matched = rows.filter((r) => filters.every((fn) => fn(r)));
        for (const row of matched) {
          for (const [k, v] of Object.entries(payload)) {
            if (v !== undefined) row[k] = v;
          }
        }
        if (mode) return { data: matched[0] || null, error: null };
        return { data: matched, error: null };
      }

      if (op === 'delete') {
        db[table] = rows.filter((r) => !filters.every((fn) => fn(r)));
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
      select(_cols = '*', opts?: { count?: string; head?: boolean }) {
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
      upsert(data: any, opts?: { onConflict?: string }) {
        op = 'upsert';
        payload = data;
        upsertConflictCols = (opts?.onConflict || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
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
      if (options.onRpc) {
        const override = options.onRpc(fnName, args);
        if (override !== undefined) return override;
      }
      if (fnName === 'verify_revos_authorization') {
        return { data: options.authorizedByUser?.[args.p_user_id], error: null };
      }
      if (fnName === 'uoam_can_access_ve_project') {
        if (args.p_access_mode === 'edit' && options.canEditProject) {
          return { data: options.canEditProject(options.callerUserId ?? null, args.p_project_id), error: null };
        }
        return {
          data: options.canViewProject ? options.canViewProject(options.callerUserId ?? null, args.p_project_id) : false,
          error: null,
        };
      }
      if (fnName === 'check_revos_quantity_quota') {
        const orgId = args.p_org_id;
        const used = (db.ve_business_cases || []).filter((bc) => bc.org_id === orgId).length;
        return {
          data: { allowed: true, used, limit: 10, remaining: Math.max(0, 10 - used), http_status: 200 },
          error: null,
        };
      }
      if (fnName === 'check_gemini_quota_access') {
        return { data: { allowed: true, http_status: 200 }, error: null };
      }
      if (fnName === 'record_gemini_usage') {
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
  geminiResponder?: (prompt: string) => string;
  canViewProject?: (userId: string | null, projectId: string) => boolean;
  canEditProject?: (userId: string | null, projectId: string) => boolean;
  onRpc?: (fnName: string, args: Record<string, any>) => any;
}) {
  const buildResult = esbuild.buildSync({
    entryPoints: [EDGE_FN_PATH],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'es2022',
    external: ['https://deno.land/*', 'https://esm.sh/*', 'npm:@google/genai'],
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
    Deno: { env: { get: (k: string) => envMap[k] || '' } },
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
          Type: { OBJECT: 'OBJECT', STRING: 'STRING', ARRAY: 'ARRAY', BOOLEAN: 'BOOLEAN' },
          GoogleGenAI: class MockGoogleGenAI {
            models = {
              generateContent: async (req: any) => ({
                text: options.geminiResponder ? options.geminiResponder(String(req?.contents || '')) : '{}',
                usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 300, totalTokenCount: 700 },
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected import: ${id}`);
    },
  };

  vm.runInNewContext(code, sandbox, { filename: 'value-engineering-phase7-edge.cjs' });
  assert.ok(capturedHandler);
  return capturedHandler!;
}

async function callAction(
  handler: (req: Request) => Promise<Response>,
  token: string | null,
  body: Record<string, any>
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const req = new Request('https://mock.edge.local/functions/v1/value-engineering', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const res = await handler(req);
  const json = await res.json();
  return { status: res.status, json };
}

function createPhase7Harness() {
  const orgA = '11111111-1111-4111-8111-111111111111';
  const orgB = '22222222-2222-4222-8222-222222222222';
  const userA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const userB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const superAdmin = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const projectA = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  const veCfg = getVEConfigurationService();
  const realSegId = veCfg.listBusinessSectors()[0].segments[0].id;
  const realSemId = veCfg.listRevenueMotions().solution_engagement_motions[0].id;
  const realCgmId = veCfg.listRevenueMotions().customer_growth_motions[0].id;
  const realCatId = veCfg.listSolutionDomains()[0].categories[0].id;

  const db: Record<string, Row[]> = {
    ve_projects: [
      {
        id: projectA,
        org_id: orgA,
        project_name: 'Atlas Global Procurement Optimization',
        customer_organization_name: 'Atlas Industrial Supply',
        workflow_status: 'in_progress',
        current_phase: 'PHASE_4',
        classification_status: 'confirmed',
        customer_business_segment_id: realSegId,
        solution_engagement_motion_id: realSemId,
        customer_growth_motion_id: realCgmId,
        primary_solution_category_id: realCatId,
        secondary_segment_ids: [],
        secondary_solution_category_ids: [],
        created_by: userA,
        owner_user_id: userA,
        archived_at: null,
        updated_at: new Date().toISOString(),
      },
    ],
    ve_workflow_steps: Array.from({ length: 14 }, (_, idx) => ({
      id: crypto.randomUUID(),
      org_id: orgA,
      ve_project_id: projectA,
      step_number: idx + 1,
      workflow_step_id: `VE-STEP-${String(idx + 1).padStart(2, '0')}`,
      workflow_phase_id: idx < 2 ? 'PHASE_1' : idx < 8 ? 'PHASE_2' : idx < 11 ? 'PHASE_3' : 'PHASE_4',
      step_name: `Step ${idx + 1}`,
      workflow_status: idx < 12 ? 'completed' : 'not_started',
    })),
    ve_solution_profiles: [],
    ve_solution_capabilities: [{ id: crypto.randomUUID(), org_id: orgA, ve_project_id: projectA, capability_name: 'Automated Vendor Matching' }],
    ve_business_problems: [{ id: crypto.randomUUID(), org_id: orgA, ve_project_id: projectA, problem_name: 'Maverick PO Spend' }],
    ve_root_causes: [],
    ve_value_drivers: [{ id: crypto.randomUUID(), org_id: orgA, ve_project_id: projectA, value_driver_code: 'VD-CE-002', value_driver_name: 'Procurement Compliance' }],
    ve_value_hypotheses: [],
    ve_baselines_kpis: [],
    ve_assumptions: [],
    ve_financial_models: [],
    ve_benefit_streams: [],
    ve_cost_streams: [],
    ve_financial_calculation_runs: [],
    ve_financial_scenarios: [],
    ve_financial_sensitivities: [],
    ve_business_cases: [],
    ve_business_case_versions: [],
    ve_executive_communications: [],
    ve_realization_plans: [],
    ve_realization_activities: [],
    ve_realization_measurements: [],
    ve_ai_reasoning_runs: [],
  };

  const handler = loadVeEdgeHandler({
    db,
    authUsers: {
      'token-a': { id: userA, email: 'usera@orgA.example' },
      'token-b': { id: userB, email: 'userb@orgB.example' },
      'token-super': { id: superAdmin, email: 'superadmin@platform.example' },
    },
    authorizedByUser: {
      [userA]: { authorized: true, role: 'enterprise_user', org_id: orgA, license_allocated: true, org_permissions: ['engine.value_engineering.access'] },
      [userB]: { authorized: true, role: 'enterprise_user', org_id: orgB, license_allocated: true, org_permissions: ['engine.value_engineering.access'] },
      [superAdmin]: { authorized: true, role: 'super_admin', org_id: orgB, license_allocated: true, org_permissions: ['engine.value_engineering.access'] },
    },
    canViewProject: (uid, pid) => uid === userA && pid === projectA,
    canEditProject: (uid, pid) => uid === userA && pid === projectA,
    geminiResponder: (prompt) => {
      if (prompt.includes('TARGET_AUDIENCE:')) {
        return JSON.stringify({
          headline: 'Atlas CFO Capital Efficiency & Payback Brief',
          key_takeaways: [
            'Modeled net benefit of $2.15M over 3 years on $450k total TCO',
            'Payback achieved in under 8 months with Conservative scenario still NPV positive'
          ],
          audience_specific_value_narrative: 'Focusing strictly on working-capital discipline and TCO control, the deployment retires $850k/yr in preventable spend leakage.',
          financial_proof_points: ['ROI: 477%', 'Payback: 7.4 months', '3-Year TCO: $450,000'],
          anticipated_objections_and_responses: [
            { objection: 'How sensitive is ROI to slower site rollout?', response: 'Even at 75% realization, conservative NPV remains above $1.4M.' }
          ],
          recommended_next_steps: ['Sign off Q1 implementation tranche', 'Freeze baseline PO compliance KPI'],
          confidence: 'medium',
        });
      }
      if (prompt.includes('REALIZATION_PLANNING_AND_TELEMETRY_DATA')) {
        return JSON.stringify({
          realization_summary: 'Recommend gating Phase 2 ERP connector sign-off before Q2 procurement wave.',
          variance_assessment: 'Current Q1 telemetry runs +8.3% above baseline target compliance.',
          recommended_activities: [
            {
              phase: 'Phase 1 — Baseline',
              activity_name: 'Establish Telemetry Data Feed',
              activity_description: 'Verify 90-day trailing spend exception rate prior to cutover.',
              suggested_owner_role: 'Procurement Operations Lead',
              milestone: true,
              measurement_frequency: 'monthly',
              risks: ['Incomplete ERP vendor categorization']
            },
            {
              phase: 'Phase 2 — Deploy',
              activity_name: 'Site Performance Dashboard Rollout',
              activity_description: 'Deploy automated PO compliance connectors and reporting views.',
              suggested_owner_role: 'IT Integration Lead',
              milestone: true,
              measurement_frequency: 'weekly',
              risks: ['Connector API throttling']
            },
            {
              phase: 'Phase 3 — Adopt',
              activity_name: 'Corrective Action Workflow Training',
              activity_description: 'Enable regional procurement teams on exception triage workflows.',
              suggested_owner_role: 'Change Enablement Lead',
              milestone: true,
              measurement_frequency: 'monthly',
              risks: ['Low buyer adoption']
            },
            {
              phase: 'Phase 4 — Realize',
              activity_name: 'Benefit Realization Review',
              activity_description: 'Audit captured compliance savings against Year 1 baseline.',
              suggested_owner_role: 'Value Realization Lead',
              milestone: true,
              measurement_frequency: 'quarterly',
              risks: ['Delayed invoice reconciliation']
            },
            {
              phase: 'Phase 5 — Optimize',
              activity_name: 'Continuous Improvement Cycle',
              activity_description: 'Tune automated approval rules and expand indirect services coverage.',
              suggested_owner_role: 'Continuous Improvement Lead',
              milestone: true,
              measurement_frequency: 'quarterly',
              risks: ['Rule drift over time']
            }
          ],
          telemetry_alerts: ['Monitor catalog compliance weekly during first 60 days'],
          optimization_recommendations: ['Expand automated approval rules to indirect services tier'],
        });
      }
      return JSON.stringify({
        business_case_title: 'Atlas Procurement Case',
        executive_summary: { strategic_conclusion: 'Strong ROI' }
      });
    },
  });

  return { handler, db, projectA };
}

test('Phase 7 enforces 409 stale-run guard, approves/supersedes Business Case versions, and manages VE-AI-11 & VE-AI-12', async () => {
  const { handler, db, projectA } = createPhase7Harness();

  // 1. Setup model + benefit + cost + run calculation #1
  const modelRes = await callAction(handler, 'token-a', {
    action: 'upsert_financial_model',
    ve_project_id: projectA,
    reporting_currency: 'USD',
    analysis_period_count: 3,
    annual_discount_rate: 10,
  });
  const modelId = modelRes.json.data.financial_model.id;

  const benRes = await callAction(handler, 'token-a', {
    action: 'upsert_benefit_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    benefit_name: 'Spend Compliance Savings',
    benefit_type: 'BT-01',
    full_run_rate_value: 850000,
    start_period: 1,
    duration_periods: 3,
  });
  const benId = benRes.json.data.benefit_stream.id;

  await callAction(handler, 'token-a', {
    action: 'upsert_cost_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    cost_name: 'Implementation + Annual Platform',
    cost_category: 'initial_investment',
    amount: 450000,
    start_period: 0,
  });

  const run1Res = await callAction(handler, 'token-a', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectA,
    financial_model_id: modelId,
  });
  assert.equal(run1Res.status, 201);
  const run1Id = run1Res.json.data.calculation_run.id;

  // 2. Create Business Case v1 & approve it
  const bc1Res = await callAction(handler, 'token-a', {
    action: 'upsert_business_case',
    ve_project_id: projectA,
    business_case_name: 'Atlas Board Case',
    business_case_status: 'draft',
    selected_calculation_run_id: run1Id,
    business_case_content: { sections_html: { 'BC-01': '<p>Edited Executive Narrative</p>' } },
  });
  assert.equal(bc1Res.status, 201);
  const bcId = bc1Res.json.data.business_case.id;

  const approveV1Res = await callAction(handler, 'token-a', {
    action: 'review_business_case',
    ve_project_id: projectA,
    business_case_id: bcId,
    business_case_status: 'approved',
  });
  assert.equal(approveV1Res.status, 200);
  assert.equal(db.ve_business_case_versions.find((v) => v.version_number === 1)?.version_status, 'approved');

  // 3. Modify benefit stream -> MUST mark run1 stale & reject 409 VE_VERSION_CONFLICT on stale business case ops / VE-AI-11!
  await callAction(handler, 'token-a', {
    action: 'upsert_benefit_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    stream_id: benId,
    benefit_name: 'Spend Compliance Savings',
    benefit_type: 'BT-01',
    full_run_rate_value: 950000,
    start_period: 1,
  });

  assert.equal(db.ve_financial_calculation_runs.find((r) => r.id === run1Id)?.calculation_status, 'stale');

  const staleBcRes = await callAction(handler, 'token-a', {
    action: 'upsert_business_case',
    ve_project_id: projectA,
    business_case_id: bcId,
    business_case_name: 'Atlas Board Case',
    selected_calculation_run_id: run1Id,
  });
  assert.equal(staleBcRes.status, 409);
  assert.equal(staleBcRes.json.error.code, 'VE_VERSION_CONFLICT');

  const staleCommRes = await callAction(handler, 'token-a', {
    action: 'generate_executive_communication',
    ve_project_id: projectA,
    business_case_id: bcId,
    calculation_run_id: run1Id,
    target_audience: 'CFO',
  });
  assert.equal(staleCommRes.status, 409);
  assert.equal(staleCommRes.json.error.code, 'VE_VERSION_CONFLICT');

  // 4. Recalculate Step 12 (Run #2) -> update BC v2 & approve -> v1 version becomes 'superseded'
  const run2Res = await callAction(handler, 'token-a', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectA,
    financial_model_id: modelId,
  });
  assert.equal(run2Res.status, 201);
  const run2Id = run2Res.json.data.calculation_run.id;

  const bc2Res = await callAction(handler, 'token-a', {
    action: 'upsert_business_case',
    ve_project_id: projectA,
    business_case_id: bcId,
    business_case_name: 'Atlas Board Case Refreshed',
    business_case_status: 'approved',
    selected_calculation_run_id: run2Id,
    business_case_content: { sections_html: { 'BC-01': '<p>Refreshed Executive Narrative</p>' } },
  });
  assert.equal(bc2Res.status, 200);
  assert.equal(bc2Res.json.data.business_case.current_version, 2);
  assert.equal(db.ve_business_case_versions.find((v) => v.version_number === 1)?.version_status, 'superseded');
  assert.equal(db.ve_business_case_versions.find((v) => v.version_number === 2)?.version_status, 'approved');

  // 5. Generate VE-AI-11 CFO Brief -> Edit via Tiptap -> Accept -> Persist check
  const commRes = await callAction(handler, 'token-a', {
    action: 'generate_executive_communication',
    ve_project_id: projectA,
    business_case_id: bcId,
    calculation_run_id: run2Id,
    target_audience: 'CFO',
    communication_objective: 'Q4 investment committee sign-off',
  });
  assert.equal(commRes.status, 201);
  assert.equal(commRes.json.data.user_confirmation_required, true);
  assert.equal(commRes.json.data.communication.review_status, 'pending_review');
  const commId = commRes.json.data.communication.id;

  const editCommRes = await callAction(handler, 'token-a', {
    action: 'upsert_executive_communication',
    ve_project_id: projectA,
    communication_id: commId,
    business_case_id: bcId,
    calculation_run_id: run2Id,
    target_audience: 'CFO',
    narrative_content: { ...commRes.json.data.generated_narrative, rich_html: '<p>Refined CFO talking points.</p>' },
    review_status: 'edited',
  });
  assert.equal(editCommRes.status, 200);
  assert.equal(editCommRes.json.data.communication.version_number, 2);
  assert.equal(editCommRes.json.data.communication.review_status, 'edited');

  const acceptCommRes = await callAction(handler, 'token-a', {
    action: 'review_executive_communication',
    ve_project_id: projectA,
    communication_id: commId,
    review_status: 'accepted',
  });
  assert.equal(acceptCommRes.status, 200);
  assert.equal(acceptCommRes.json.data.communication.review_status, 'accepted');

  // 6. Generate VE-AI-12 Value Realization Insights
  const ai12Res = await callAction(handler, 'token-a', {
    action: 'generate_value_realization_insights',
    ve_project_id: projectA,
  });
  assert.equal(ai12Res.status, 200);
  assert.equal(ai12Res.json.data.user_confirmation_required, true);
  assert.deepEqual(
    ai12Res.json.data.insights.recommended_activities.map((a: any) => a.phase),
    [
      'Phase 1 — Baseline',
      'Phase 2 — Deploy',
      'Phase 3 — Adopt',
      'Phase 4 — Realize',
      'Phase 5 — Optimize',
    ]
  );

  // 7. get_project hydrates Phase 7 artifacts
  const detailRes = await callAction(handler, 'token-a', {
    action: 'get_project',
    ve_project_id: projectA,
  });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.json.data.business_case_versions.length, 2);
  assert.equal(detailRes.json.data.executive_communications.length, 1);
  assert.ok(detailRes.json.data.latest_ai_financial_runs.some((r: any) => r.reasoning_component_id === 'VE-AI-12'));

  // 8. Delete executive communication
  const delCommRes = await callAction(handler, 'token-a', {
    action: 'delete_executive_communication',
    ve_project_id: projectA,
    communication_id: commId,
  });
  assert.equal(delCommRes.status, 200);
  assert.equal(db.ve_executive_communications.length, 0);
});

test('Phase 7 strictly enforces unauthenticated (401), cross-tenant, and super_admin zero-bypass blocks', async () => {
  const { handler, projectA } = createPhase7Harness();

  const unauthRes = await callAction(handler, null, {
    action: 'generate_executive_communication',
    ve_project_id: projectA,
    target_audience: 'CFO',
  });
  assert.equal(unauthRes.status, 401);

  const crossOrgRes = await callAction(handler, 'token-b', {
    action: 'generate_value_realization_insights',
    ve_project_id: projectA,
  });
  assert.ok([403, 404].includes(crossOrgRes.status));

  const superAdminCommRes = await callAction(handler, 'token-super', {
    action: 'generate_executive_communication',
    ve_project_id: projectA,
    target_audience: 'CEO',
  });
  assert.ok([403, 404].includes(superAdminCommRes.status));

  const superAdminAi12Res = await callAction(handler, 'token-super', {
    action: 'generate_value_realization_insights',
    ve_project_id: projectA,
  });
  assert.ok([403, 404].includes(superAdminAi12Res.status));
});

test('Phase 7 UI modules integrate TiptapEditor, portaled A4 print studio, Tornado charts, BC-VAL, VE-AI-11 & VE-AI-12 without unsafe HTML injection or prohibited strings', () => {
  const studioCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/value-engineering/components/VEBusinessCaseSynthesisView.tsx'),
    'utf8'
  );
  assert.ok(studioCode.includes('TiptapEditor'));
  assert.ok(studioCode.includes('createPortal'));
  assert.ok(studioCode.includes('print-mode-active'));
  assert.ok(studioCode.includes('ve-print-root'));
  assert.ok(studioCode.includes('a4-page-canvas'));
  assert.equal(studioCode.includes('PagedjsPreview'), false, 'Should use native A4 print canvases instead of PagedjsPreview');
  assert.ok(studioCode.includes('BC-VAL-001'));
  assert.ok(studioCode.includes('BC-13'));
  assert.ok(studioCode.includes('VE-AI-11'));
  assert.ok(studioCode.includes('selectedRunId || activeCase?.selected_calculation_run_id || latestRun?.id'));
  assert.ok(studioCode.includes('targetNewCaseRun'));
  assert.ok(studioCode.includes('buildDeterministicCaseContent(targetNewCaseRun)'));
  assert.ok(studioCode.includes('Newer Step 12 Calculation Available'));
  assert.ok(studioCode.includes('Report Export'));
  assert.ok(studioCode.includes('JSON Download'));
  assert.ok(studioCode.includes('expectedNetBusinessValue'));
  assert.ok(studioCode.includes('7. Executive Decision Page'));
  assert.ok(studioCode.includes('4. Modeled Economics'));
  assert.ok(studioCode.includes('Expected Gross Business Value'));
  assert.ok(studioCode.includes('Expected Net Business Value'));
  assert.ok(studioCode.includes('5. Key Decision Considerations'));
  assert.equal(studioCode.includes('dangerouslySetInnerHTML'), false, 'Must use XSS-safe framework bindings, never dangerouslySetInnerHTML');

  const realizationCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/value-engineering/components/VEValueRealizationView.tsx'),
    'utf8'
  );
  assert.ok(realizationCode.includes('VE-AI-12'));
  assert.ok(realizationCode.includes('ComposedChart'));
  assert.ok(realizationCode.includes('Adopt into Plan'));
  assert.ok(realizationCode.includes('ve-realization-chart-kpi-filter'));
  assert.ok(realizationCode.includes('handleSelectMeasurementKpi'));
  assert.ok(realizationCode.includes('isRealizationVarianceFavorable'));

  assert.equal(computeRealizationVariance(14, 10), -4);
  assert.equal(computeRealizationVariance(80, 85), 5);
  assert.equal(isRealizationVarianceFavorable(-4, 'decrease_is_better'), true);
  assert.equal(isRealizationVarianceFavorable(4, 'decrease_is_better'), false);
  assert.equal(isRealizationVarianceFavorable(5, 'increase_is_better'), true);
  assert.equal(isRealizationVarianceFavorable(-5, 'increase_is_better'), false);
  assert.equal(isRealizationVarianceFavorable(0, 'target_range'), true);
  assert.equal(isRealizationVarianceFavorable(2, 'target_range'), false);
  assert.equal(isRealizationVarianceFavorable(2, 'context_dependent'), null);

  assert.equal(resolveKpiAutoFillTarget({ target_value: 14 }), '14');
  assert.equal(resolveKpiAutoFillTarget({ target_value: null }), '');
  assert.equal(resolveKpiAutoFillTarget(null), '');

  const sampleKpis: any[] = [
    { id: 'kpi-cycle', kpi_name: 'Activation Cycle Time', unit: 'Days', directionality: 'decrease_is_better', target_value: 14 },
    { id: 'kpi-adopt', kpi_name: 'Portal Adoption', unit: '%', directionality: 'increase_is_better', target_value: 85 },
  ];
  const sampleMeas: any[] = [
    { id: 'm1', kpi_baseline_id: 'kpi-cycle', measurement_period: 'Month 1', target_value: 14, actual_value: 10 },
    { id: 'm2', kpi_baseline_id: 'kpi-adopt', measurement_period: 'Month 1', target_value: 85, actual_value: 90 },
    { id: 'm3', kpi_baseline_id: null, measurement_period: 'Month 2', target_value: 100, actual_value: 95 },
  ];
  assert.equal(buildRealizationVarianceChartData(sampleMeas, sampleKpis, 'all').length, 3);
  const cycleOnly = buildRealizationVarianceChartData(sampleMeas, sampleKpis, 'kpi-cycle');
  assert.equal(cycleOnly.length, 1);
  assert.equal(cycleOnly[0].kpiName, 'Activation Cycle Time');
  assert.equal(cycleOnly[0].Variance, -4);
  assert.equal(cycleOnly[0].favorable, true);
  const generalOnly = buildRealizationVarianceChartData(sampleMeas, sampleKpis, VE_REALIZATION_GENERAL_KPI_FILTER);
  assert.equal(generalOnly.length, 1);
  assert.equal(generalOnly[0].kpiName, 'General');

  const outcomesCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/value-engineering/components/VEFinancialOutcomesView.tsx'),
    'utf8'
  );
  assert.ok(outcomesCode.includes('Tornado'));
  assert.ok(outcomesCode.includes('VAL-FIN'));

  const prohibitedPattern = new RegExp('abc\\s+pharma' + 'ceutical|clinical\\s+trial', 'i');
  for (const rel of [
    'src/apps/revos/value-engineering/components/VEBusinessCaseSynthesisView.tsx',
    'src/apps/revos/value-engineering/components/VEValueRealizationView.tsx',
    'src/apps/revos/value-engineering/components/VEFinancialOutcomesView.tsx',
    'src/apps/revos/value-engineering/components/VEEconomicBenefitsView.tsx',
    'src/apps/revos/value-engineering/components/VEInvestmentTCOView.tsx',
    'supabase/functions/value-engineering/app.ts',
  ]) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(prohibitedPattern.test(content), false, `Prohibited sample fixture text found in ${rel}`);
  }
});

test('EFME fixes: ENT-005 pre-checks before Gemini, Gemini failures map to valid request_status, and quota/license denials emit toast payload', async () => {
  const orgA = '11111111-1111-4111-8111-111111111111';
  const userA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const userInactive = 'dddddddd-1111-4111-8111-111111111111';
  const projectA = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const calcRunA = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

  const db: Record<string, Row[]> = {
    ve_projects: [
      {
        id: projectA,
        org_id: orgA,
        project_name: 'EFME Verification Project',
        customer_organization_name: 'Acme Industries',
        created_by: userA,
        owner_user_id: userA,
      },
    ],
    ve_financial_calculation_runs: [
      {
        id: calcRunA,
        org_id: orgA,
        ve_project_id: projectA,
        calculation_status: 'completed',
        metric_results: { net_npv: 100000 },
        cash_flow_results: {},
        scenario_results: {},
      },
    ],
    ve_business_problems: [],
    ve_root_causes: [],
    ve_solution_capabilities: [],
    ve_value_drivers: [],
    ve_value_hypotheses: [],
    ve_baselines_kpis: [],
    ve_ai_reasoning_runs: [],
    ve_business_cases: [],
    ve_business_case_versions: [],
  };

  let geminiCallCount = 0;
  let geminiErrorToThrow: Error | null = null;
  let quotaOverride: any = null;
  let geminiQuotaOverride: any = null;
  const recordedUsageCalls: Record<string, any>[] = [];

  const handler = loadVeEdgeHandler({
    db,
    authUsers: {
      'token-a': { id: userA, email: 'usera@orgA.example' },
      'token-inactive': { id: userInactive, email: 'inactive@orgA.example' },
    },
    authorizedByUser: {
      [userA]: { authorized: true, role: 'enterprise_user', org_id: orgA },
      [userInactive]: {
        authorized: false,
        code: 'LICENSE_INACTIVE',
        http_status: 403,
        message: 'RevOS License Active is disabled.',
      },
    },
    canViewProject: (uid, pid) => uid === userA && pid === projectA,
    canEditProject: (uid, pid) => uid === userA && pid === projectA,
    geminiResponder: () => {
      geminiCallCount += 1;
      if (geminiErrorToThrow) throw geminiErrorToThrow;
      return '{}';
    },
    onRpc: (fnName, args) => {
      if (fnName === 'check_revos_quantity_quota' && quotaOverride) {
        return { data: quotaOverride, error: null };
      }
      if (fnName === 'check_gemini_quota_access' && geminiQuotaOverride) {
        return { data: geminiQuotaOverride, error: null };
      }
      if (fnName === 'record_gemini_usage') {
        recordedUsageCalls.push(args);
        return { data: null, error: null };
      }
      return undefined;
    },
  });

  // 1) Bullet 5: save_as_new === true blocks on ENT-005 BEFORE Gemini precheck or Gemini invocation
  quotaOverride = {
    allowed: false,
    code: 'QUANTITY_QUOTA_EXCEEDED',
    used: 5,
    limit: 5,
    message: 'VE Business Case capacity reached (5 / 5).',
  };
  geminiQuotaOverride = { allowed: false, http_status: 429, code: 'QUOTA_EXCEEDED', limit_type: 'rpm', used: 15, limit: 15 };
  const entBlockRes = await callAction(handler, 'token-a', {
    action: 'generate_business_case',
    ve_project_id: projectA,
    calculation_run_id: calcRunA,
    save_as_new: true,
  });
  assert.equal(entBlockRes.status, 429);
  assert.equal(entBlockRes.json.error.code, 'VE_QUOTA_EXCEEDED');
  assert.equal(entBlockRes.json.code, undefined, 'ENT-005 block must not emit top-level Gemini QUOTA_EXCEEDED toast code');
  assert.equal(geminiCallCount, 0);
  assert.equal(recordedUsageCalls.length, 0);

  // 2) Bullet 1 + 3: Gemini precheck block logs blocked_by_quota + emits top-level toast payload
  quotaOverride = { allowed: true, used: 1, limit: 5, http_status: 200 };
  const geminiBlockRes = await callAction(handler, 'token-a', {
    action: 'generate_business_case',
    ve_project_id: projectA,
    calculation_run_id: calcRunA,
    save_as_new: true,
  });
  assert.equal(geminiBlockRes.status, 429);
  assert.equal(geminiBlockRes.json.error.code, 'VE_QUOTA_EXCEEDED');
  assert.equal(geminiBlockRes.json.code, 'QUOTA_EXCEEDED');
  assert.equal(geminiBlockRes.json.limit_type, 'rpm');
  assert.equal(recordedUsageCalls.length, 1);
  assert.equal(recordedUsageCalls[0].p_request_status, 'blocked_by_quota');
  assert.equal(recordedUsageCalls[0].p_counts_toward_quota, false);

  // 3) Bullet 1: Upstream Gemini 429/timeout/generic errors map to valid check-constraint request_status
  geminiQuotaOverride = { allowed: true, http_status: 200 };
  geminiErrorToThrow = new Error('429 RESOURCE_EXHAUSTED');
  const err429Res = await callAction(handler, 'token-a', {
    action: 'generate_business_case',
    ve_project_id: projectA,
    calculation_run_id: calcRunA,
    save_as_new: false,
  });
  assert.equal(err429Res.status, 502);
  assert.equal(recordedUsageCalls[1].p_request_status, 'rate_limited_429');
  assert.equal(recordedUsageCalls[1].p_counts_toward_quota, false);

  geminiErrorToThrow = new Error('Request timed out after 30000ms');
  await callAction(handler, 'token-a', {
    action: 'generate_business_case',
    ve_project_id: projectA,
    calculation_run_id: calcRunA,
    save_as_new: false,
  });
  assert.equal(recordedUsageCalls[2].p_request_status, 'timeout');

  // 4) Bullet 3: LICENSE_INACTIVE returns top-level code for GeminiQuotaNoticeToast
  const licenseRes = await callAction(handler, 'token-inactive', {
    action: 'list_projects',
  });
  assert.equal(licenseRes.status, 403);
  assert.equal(licenseRes.json.code, 'LICENSE_INACTIVE');
  assert.equal(licenseRes.json.limit_type, 'license');
});

