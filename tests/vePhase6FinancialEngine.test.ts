import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import { getVEConfigurationService } from '../src/apps/revos/value-engineering/config';
import {
  computeClientFinancialPreview,
  computeRecommendedNextAction,
} from '../src/apps/revos/value-engineering/services/valueEngineeringService';
import { VE_STEP_UNLOCK_INFO, type VEProjectDetailPayload } from '../src/apps/revos/value-engineering/types';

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
    businessCaseQuotaLimit?: number;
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

        if (table === 've_financial_models') {
          for (const item of items) {
            const dup = rows.some((existing) => existing.ve_project_id === item.ve_project_id);
            if (dup) {
              return {
                data: null,
                error: { message: 'duplicate key value violates unique constraint "uq_ve_financial_model_project"' },
              };
            }
          }
        }

        if (table === 've_financial_calculation_runs') {
          for (const item of items) {
            const dup = rows.some(
              (existing) =>
                existing.financial_model_id === item.financial_model_id &&
                existing.run_number === item.run_number
            );
            if (dup) {
              return {
                data: null,
                error: { message: 'duplicate key value violates unique constraint "uq_ve_calc_run_number"' },
              };
            }
          }
        }

        rows.push(...items);
        if (mode) return { data: items[0] || null, error: null };
        return { data: items, error: null };
      }

      if (op === 'upsert') {
        const incoming = (Array.isArray(payload) ? payload : [payload]);
        const affected: Row[] = [];
        for (const item of incoming) {
          const existing = rows.find((r) =>
            upsertConflictCols.length > 0 && upsertConflictCols.every((c) => r[c] === item[c])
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
      if (fnName === 'check_revos_quantity_quota' && args.p_resource_key === 've_business_case_quantity') {
        const orgId = args.p_org_id;
        // ENT-005 counts ALL business cases under org (active + archived)
        const used = (db.ve_business_cases || []).filter((bc) => bc.org_id === orgId).length;
        const limit = options.businessCaseQuotaLimit ?? 2;
        const delta = Number(args.p_delta ?? 0);
        const allowed = used + delta <= limit;
        return {
          data: {
            allowed,
            used,
            limit,
            remaining: Math.max(0, limit - used),
            http_status: allowed ? 200 : 429,
            code: allowed ? null : 'VE_QUOTA_EXCEEDED',
            message: allowed ? null : `Organization limit of ${limit} business cases reached (used: ${used}, includes archived).`,
          },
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
  businessCaseQuotaLimit?: number;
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
          Type: {
            OBJECT: 'OBJECT',
            STRING: 'STRING',
            ARRAY: 'ARRAY',
            BOOLEAN: 'BOOLEAN',
          },
          GoogleGenAI: class MockGoogleGenAI {
            models = {
              generateContent: async (req: any) => ({
                text: options.geminiResponder ? options.geminiResponder(String(req?.contents || '')) : '{}',
                usageMetadata: {
                  promptTokenCount: 510,
                  candidatesTokenCount: 280,
                  thoughtsTokenCount: 0,
                  totalTokenCount: 790,
                },
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected import: ${id}`);
    },
  };

  vm.runInNewContext(code, sandbox, { filename: 'value-engineering-phase6-edge.cjs' });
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

function createPhase6Harness(opts?: { businessCaseQuotaLimit?: number }) {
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
        project_name: 'Meridian Logistics Automation Case',
        customer_organization_name: 'Meridian Freight Corp',
        workflow_status: 'in_progress',
        current_phase: 'PHASE_2',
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
      workflow_status: idx < 8 ? 'completed' : 'not_started',
    })),
    ve_solution_profiles: [
      {
        id: '55555555-5555-4555-8555-555555555555',
        org_id: orgA,
        ve_project_id: projectA,
        solution_name: 'Autonomous Dispatch & Telemetry Suite',
        profile_status: 'confirmed',
      },
    ],
    ve_solution_capabilities: [
      {
        id: '66666666-6666-4666-8666-666666666666',
        org_id: orgA,
        ve_project_id: projectA,
        capability_name: 'Automated Route Reconciliation',
        capability_description: 'Eliminates manual dispatch invoice matching',
        validation_status: 'user_confirmed',
      },
    ],
    ve_business_problems: [
      {
        id: '77777777-7777-4777-8777-777777777777',
        org_id: orgA,
        ve_project_id: projectA,
        problem_name: 'Slow Invoice Settlement',
      },
    ],
    ve_root_causes: [
      {
        id: '88888888-8888-4888-8888-888888888888',
        org_id: orgA,
        ve_project_id: projectA,
        business_problem_id: '77777777-7777-4777-8777-777777777777',
        root_cause_name: 'Manual Spreadsheet Exceptions',
      },
    ],
    ve_value_drivers: [
      {
        id: '99999999-9999-4999-8999-999999999999',
        org_id: orgA,
        ve_project_id: projectA,
        value_driver_code: 'VD-CE-001',
        value_driver_name: 'Cycle Time & Labor Acceleration',
        validation_status: 'confirmed',
      },
    ],
    ve_value_hypotheses: [
      {
        id: 'abababab-abab-4bab-8bab-abababababab',
        org_id: orgA,
        ve_project_id: projectA,
        hypothesis_title: 'Automated matching cuts settlement cycle by 45%',
        validation_status: 'confirmed',
        review_status: 'accepted',
      },
    ],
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
    ve_realization_plans: [],
    ve_realization_activities: [],
    ve_realization_measurements: [],
    ve_ai_reasoning_runs: [],
  };

  const handler = loadVeEdgeHandler({
    db,
    businessCaseQuotaLimit: opts?.businessCaseQuotaLimit ?? 2,
    authUsers: {
      'token-a': { id: userA, email: 'usera@orgA.example' },
      'token-b': { id: userB, email: 'userb@orgB.example' },
      'token-super': { id: superAdmin, email: 'superadmin@platform.example' },
    },
    authorizedByUser: {
      [userA]: {
        authorized: true,
        role: 'enterprise_user',
        org_id: orgA,
        license_allocated: true,
        org_permissions: ['engine.value_engineering.access'],
      },
      [userB]: {
        authorized: true,
        role: 'enterprise_user',
        org_id: orgB,
        license_allocated: true,
        org_permissions: ['engine.value_engineering.access'],
      },
      [superAdmin]: {
        authorized: true,
        role: 'super_admin',
        org_id: orgB, // Different org: ZERO bypass across orgA!
        license_allocated: true,
        org_permissions: ['engine.value_engineering.access'],
      },
    },
    canViewProject: (uid, pid) => uid === userA && pid === projectA,
    canEditProject: (uid, pid) => uid === userA && pid === projectA,
    geminiResponder: (prompt) => {
      if (prompt.includes('generate complete 13-section business case')) {
        return JSON.stringify({
          business_case_title: 'Meridian Freight Automation Business Case',
          executive_summary: {
            business_challenge: 'Manual freight reconciliation delays collections and ties up working capital.',
            business_problem: 'Slow Invoice Settlement across regional hubs.',
            root_cause: 'Manual Spreadsheet Exceptions in dispatch close.',
            proposed_solution_components: ['Autonomous Dispatch & Telemetry Suite'],
            strategic_conclusion: 'Delivers $18.2M gross benefits and 833.33% ROI over 4 years.',
          },
          economic_benefits: [],
          implementation_costs: [],
          financial_results: { roi_percentage: 833.33, npv: 13880700 },
          risk_mitigation: ['Phased hub rollout mitigates cutover disruption.'],
        });
      }
      if (prompt.includes('PROJECT_FINANCIAL_RUN_DATA')) {
        return JSON.stringify({
          executive_financial_narrative: 'Base case delivers 833.33% ROI and $13,880,700 NPV on $1,950,000 TCO.',
          key_strengths: ['Rapid 7.2-month payback even with 6-month rollout buffer.'],
          key_financial_risks: ['Monitor Year 1 benefit capture milestones carefully.'],
          sensitivity_commentary: 'Remains NPV-positive across all discount rate and adoption scenarios.',
        });
      }
      return JSON.stringify({
        analysis_summary: 'Three-level KPI suite proposed for Step 9 calibration.',
        proposed_kpis: [
          {
            kpi_code: 'KPI-ACT-01',
            kpi_name: 'Exception Invoices Automatically Reconciled',
            definition: 'Percentage of dispatch invoices reconciled without manual intervention.',
            unit: '%',
            measurement_period: 'monthly',
            directionality: 'increase_is_better',
            suggested_baseline: 22,
            suggested_target: 88,
            validation_status: 'requires_customer_validation',
          },
        ],
        proposed_assumptions: [
          {
            assumption_name: 'Annual Invoice Exception Volume',
            assumption_category: 'operational',
            unit: 'invoices',
            numeric_value: 48000,
            rationale: 'Derived from WS-01 discovery operational throughput notes.',
            confidence_level: 'medium',
          },
        ],
      });
    },
  });

  return { handler, db, orgA, projectA, userA };
}

test('Phase 6 Deterministic Financial Engine produces exact ROI, NPV, IRR, Payback, Scenarios & Sensitivity', async () => {
  const { handler, projectA } = createPhase6Harness();

  // 1. Initialize 4-year financial model at 9.5% discount rate
  const modelRes = await callAction(handler, 'token-a', {
    action: 'upsert_financial_model',
    ve_project_id: projectA,
    model_name: 'Meridian 4-Year Economic Case',
    reporting_currency: 'USD',
    analysis_period_count: 4,
    annual_discount_rate: 9.5,
    cash_flow_timing: 'end_of_period',
    model_status: 'draft',
  });
  assert.equal(modelRes.status, 200);
  const modelId = modelRes.json.data.financial_model.id;
  assert.equal(modelRes.json.data.financial_model.annual_discount_rate, 0.095);

  // 2. Add Benefit Stream with explicit multi-year ramp [0, 9.2M, 1.7M, 1.7M, 5.6M] = $18.2M total
  const benRes = await callAction(handler, 'token-a', {
    action: 'upsert_benefit_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    benefit_name: 'Dispatch & Working Capital Acceleration',
    benefit_type: 'BT-04',
    full_run_rate_value: 9200000,
    start_period: 1,
    duration_periods: 4,
    recurrence_type: 'recurring',
    ramp_profile: {
      1: 9200000,
      2: 1700000,
      3: 1700000,
      4: 5600000,
    },
  });
  assert.equal(benRes.status, 201);

  // 3. Add Year 0 initial investment (-$600k) and Years 1..3 recurring subscription/services (-$450k/yr)
  const capRes = await callAction(handler, 'token-a', {
    action: 'upsert_cost_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    cost_name: 'Initial Implementation & Integration',
    cost_category: 'initial_investment',
    cost_type: 'implementation',
    amount: 600000,
    start_period: 0,
    recurrence_type: 'one_time',
  });
  assert.equal(capRes.status, 201);

  const recRes = await callAction(handler, 'token-a', {
    action: 'upsert_cost_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    cost_name: 'Enterprise Platform Subscription',
    cost_category: 'recurring_cost',
    cost_type: 'software_license',
    amount: 450000,
    start_period: 1,
    duration_periods: 3,
    recurrence_type: 'recurring',
  });
  assert.equal(recRes.status, 201);

  // 4. Execute authoritative backend deterministic calculation with 6-month rollout delay buffer
  const calcRes = await callAction(handler, 'token-a', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectA,
    financial_model_id: modelId,
    launch_delay_months: 6,
  });
  assert.equal(calcRes.status, 201);

  const metrics = calcRes.json.data.metrics;
  assert.equal(metrics.total_initial_investment, 600000);
  assert.equal(metrics.total_recurring_costs, 1350000);
  assert.equal(metrics.total_tco, 1950000);
  assert.equal(metrics.total_gross_benefits, 18200000);
  assert.equal(metrics.total_net_benefit, 16250000);
  assert.equal(metrics.roi_percentage, 833.33);
  assert.equal(metrics.npv, 13280665);
  assert.equal(metrics.payback_period_months, 6.8);
  assert.equal(metrics.standard_payback_months, 0.8);
  assert.equal(metrics.launch_delay_months, 6);
  assert.ok(metrics.irr_percentage && metrics.irr_percentage > 1300 && metrics.irr_percentage < 1450);
  assert.equal(metrics.is_viable, true);

  // Verify Conservative / Base / Upside scenarios, 4 Tornado sensitivity vectors & 20+10 validation rules
  assert.equal(calcRes.json.data.scenarios.conservative.gross_benefits, 13650000);
  assert.equal(calcRes.json.data.scenarios.upside.gross_benefits, 22750000);
  assert.equal(calcRes.json.data.sensitivities.length, 4);
  assert.equal(calcRes.json.data.calculation_run.run_number, 1);
  assert.equal(metrics.discounted_payback_months, 6.9);
  assert.equal(metrics.standard_discounted_payback_months, 0.9);
  assert.equal(calcRes.json.data.calculation_run.validation_results.val_checks.length, 20);
  assert.equal(calcRes.json.data.calculation_run.validation_results.rec_checks.length, 10);

  // 5. Run VE-AI-09 KPI/Baseline advisor & Financial Interpretation (requires user confirmation)
  const kpiAiRes = await callAction(handler, 'token-a', {
    action: 'run_ai_kpi_baseline_analysis',
    ve_project_id: projectA,
  });
  assert.equal(kpiAiRes.status, 200);
  assert.equal(kpiAiRes.json.data.user_confirmation_required, true);
  assert.equal(kpiAiRes.json.data.analysis.proposed_kpis.length, 1);

  const finAiRes = await callAction(handler, 'token-a', {
    action: 'run_ai_financial_interpretation',
    ve_project_id: projectA,
    calculation_run_id: calcRes.json.data.calculation_run.id,
  });
  assert.equal(finAiRes.status, 200);
  assert.equal(finAiRes.json.data.user_confirmation_required, true);
  assert.match(finAiRes.json.data.interpretation.executive_financial_narrative, /833\.33%/);

  // 6. Client-side preview utility reconciles identically for non-delayed payback & totals
  const preview = computeClientFinancialPreview({
    periodCount: 4,
    discountRate: 0.095,
    benefitStreams: [benRes.json.data.benefit_stream],
    costStreams: [capRes.json.data.cost_stream, recRes.json.data.cost_stream],
  });
  assert.equal(preview.metrics.total_gross_benefits, 18200000);
  assert.equal(preview.metrics.total_tco, 1950000);
  assert.equal(preview.metrics.roi_percentage, 833.33);
  assert.equal(preview.metrics.npv, 13280665);

  // 7. Monthly granularity check: effective monthly discount rate & FM-004 formula evaluation
  const monthlyModelRes = await callAction(handler, 'token-a', {
    action: 'upsert_financial_model',
    ve_project_id: projectA,
    model_name: 'Monthly Granularity Test Model',
    analysis_period_unit: 'month',
    analysis_period_count: 12,
    annual_discount_rate: 12,
  });
  assert.equal(monthlyModelRes.status, 200);

  const fm4BenRes = await callAction(handler, 'token-a', {
    action: 'upsert_benefit_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    benefit_name: 'Facility Energy Cost Reduction',
    benefit_type: 'BT-01',
    calculation_method_id: 'FM-004',
    calculation_inputs: {
      baseline_energy_consumption: 150000,
      expected_energy_consumption: 100000,
      energy_unit_price: 0.5,
    },
    start_period: 1,
    duration_periods: 12,
    recurrence_type: 'recurring',
  });
  assert.equal(fm4BenRes.status, 201);

  const monthlyCalcRes = await callAction(handler, 'token-a', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectA,
    financial_model_id: modelId,
  });
  assert.equal(monthlyCalcRes.status, 201);
  assert.equal(monthlyCalcRes.json.data.metrics.analysis_period_unit, 'month');
  const fm4Breakdown = (monthlyCalcRes.json.data.metrics.benefit_breakdown || []).find(
    (b: any) => b.label === 'Facility Energy Cost Reduction'
  );
  assert.equal(fm4Breakdown?.benefit_type, 'BT-01');
  assert.equal(fm4Breakdown?.total, 25000 * 12);
  assert.ok(monthlyCalcRes.json.data.metrics.periodic_discount_rate < 0.011 && monthlyCalcRes.json.data.metrics.periodic_discount_rate > 0.009);
});

test('Phase 6 enforces ENT-005 Business Case quota (counting archived) & allows editing existing cases', async () => {
  const { handler, projectA, db, orgA } = createPhase6Harness({ businessCaseQuotaLimit: 2 });

  // Seed KPI, Financial Model, and Calculation Run
  const kpiRes = await callAction(handler, 'token-a', {
    action: 'upsert_baseline_kpi',
    ve_project_id: projectA,
    kpi_name: 'Invoice Turnaround Time',
    directionality: 'decrease_is_better',
    baseline_value: 14,
    target_value: 3,
    unit: 'days',
  });
  assert.equal(kpiRes.status, 201);

  const modelRes = await callAction(handler, 'token-a', {
    action: 'upsert_financial_model',
    ve_project_id: projectA,
    analysis_period_count: 3,
    annual_discount_rate: 0.095,
  });
  const modelId = modelRes.json.data.financial_model.id;

  await callAction(handler, 'token-a', {
    action: 'upsert_benefit_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    benefit_name: 'Efficiency Savings',
    benefit_type: 'BT-01',
    full_run_rate_value: 500000,
    start_period: 1,
  });
  await callAction(handler, 'token-a', {
    action: 'upsert_cost_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    cost_name: 'Setup Fee',
    cost_category: 'initial_investment',
    amount: 200000,
    start_period: 0,
  });

  const calcRes = await callAction(handler, 'token-a', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectA,
    financial_model_id: modelId,
  });
  const calcRunId = calcRes.json.data.calculation_run.id;

  // Create Case #1 and archive it -> MUST still count toward ENT-005 limit!
  const bc1 = await callAction(handler, 'token-a', {
    action: 'upsert_business_case',
    ve_project_id: projectA,
    business_case_name: 'Draft Case V1',
    selected_calculation_run_id: calcRunId,
    executive_summary: { headline: 'Initial Case' },
    business_case_content: { section: 'Draft' },
  });
  assert.equal(bc1.status, 201);
  const bc1Id = bc1.json.data.business_case.id;

  const archivedBc1 = await callAction(handler, 'token-a', {
    action: 'review_business_case',
    ve_project_id: projectA,
    business_case_id: bc1Id,
    business_case_status: 'archived',
  });
  assert.equal(archivedBc1.status, 200);
  assert.equal(archivedBc1.json.data.business_case.business_case_status, 'archived');

  // Generate + Save Case #2 (uses remaining slot 2/2)
  const bc2 = await callAction(handler, 'token-a', {
    action: 'generate_business_case',
    ve_project_id: projectA,
    calculation_run_id: calcRunId,
    save_as_new: true,
  });
  assert.equal(bc2.status, 200);
  assert.ok(bc2.json.data.saved_business_case?.id);
  const bc2Id = bc2.json.data.saved_business_case.id;

  // Attempt Case #3 -> MUST return HTTP 429 VE_QUOTA_EXCEEDED even though Case #1 was archived!
  const bc3 = await callAction(handler, 'token-a', {
    action: 'upsert_business_case',
    ve_project_id: projectA,
    business_case_name: 'Over-Limit Case',
    selected_calculation_run_id: calcRunId,
  });
  assert.equal(bc3.status, 429);
  assert.equal(bc3.json.error.code, 'VE_QUOTA_EXCEEDED');

  const bc3Ai = await callAction(handler, 'token-a', {
    action: 'generate_business_case',
    ve_project_id: projectA,
    calculation_run_id: calcRunId,
    save_as_new: true,
  });
  assert.equal(bc3Ai.status, 429);

  // Updating EXISTING Case #2 does NOT increment ENT-005 count and increments version history
  const bc2Update = await callAction(handler, 'token-a', {
    action: 'upsert_business_case',
    ve_project_id: projectA,
    business_case_id: bc2Id,
    business_case_name: 'Board Approved Business Case',
    business_case_status: 'approved',
    selected_calculation_run_id: calcRunId,
  });
  assert.equal(bc2Update.status, 200);
  assert.equal(bc2Update.json.data.business_case.current_version, 2);
  assert.equal(db.ve_business_case_versions.filter((v) => v.business_case_id === bc2Id).length, 2);
  assert.equal(db.ve_business_cases.filter((c) => c.org_id === orgA).length, 2);

  // Step 14: Create Realization Plan, Milestone Activity, and Telemetry Measurement
  const planRes = await callAction(handler, 'token-a', {
    action: 'upsert_realization_plan',
    ve_project_id: projectA,
    business_case_id: bc2Id,
    plan_name: 'Meridian Rollout Realization Plan',
    plan_status: 'active',
  });
  assert.equal(planRes.status, 201);

  const actRes = await callAction(handler, 'token-a', {
    action: 'upsert_realization_activity',
    ve_project_id: projectA,
    realization_plan_id: planRes.json.data.realization_plan.id,
    activity_name: 'Regional Dispatch Go-Live',
    process_change_summary: 'Phase 2: Deploy — Enable auto-reconciliation',
    owner_name: 'VP Operations',
    milestone: true,
    activity_status: 'in_progress',
  });
  assert.equal(actRes.status, 201);

  const measRes = await callAction(handler, 'token-a', {
    action: 'record_realization_measurement',
    ve_project_id: projectA,
    realization_activity_id: actRes.json.data.realization_activity.id,
    kpi_baseline_id: kpiRes.json.data.baseline_kpi.id,
    measurement_period: 'Q1 Post-Go-Live',
    target_value: 3,
    actual_value: 3.5,
  });
  assert.equal(measRes.status, 201);

  // Verify get_project hydrates all Phase 6 structures cleanly
  const detailRes = await callAction(handler, 'token-a', {
    action: 'get_project',
    ve_project_id: projectA,
  });
  assert.equal(detailRes.status, 200, `Expected 200 from get_project, got ${detailRes.status}: ${JSON.stringify(detailRes.json)}`);
  assert.equal(detailRes.json.data.baselines_kpis.length, 1);
  assert.equal(detailRes.json.data.benefit_streams.length, 1);
  assert.equal(detailRes.json.data.cost_streams.length, 1);
  assert.equal(detailRes.json.data.calculation_runs.length, 1);
  assert.equal(detailRes.json.data.business_cases.length, 2);
  assert.equal(detailRes.json.data.realization_plans.length, 1);
  assert.equal(detailRes.json.data.realization_activities.length, 1);
  assert.equal(detailRes.json.data.realization_measurements.length, 1);
});

test('Phase 6 strictly blocks unauthenticated, cross-org, and super_admin cross-tenant access', async () => {
  const { handler, projectA } = createPhase6Harness();

  // Unauthenticated -> 401
  const unauthRes = await callAction(handler, null, {
    action: 'upsert_financial_model',
    ve_project_id: projectA,
  });
  assert.equal(unauthRes.status, 401);

  // Cross-org user B -> 403/404
  const crossOrgRes = await callAction(handler, 'token-b', {
    action: 'upsert_baseline_kpi',
    ve_project_id: projectA,
    kpi_name: 'Unauthorized KPI',
  });
  assert.ok([403, 404].includes(crossOrgRes.status));

  // Super Admin outside orgA -> MUST ALSO be denied (Zero Super-Admin Bypass)
  const superAdminRes = await callAction(handler, 'token-super', {
    action: 'upsert_business_case',
    ve_project_id: projectA,
    business_case_name: 'Bypass Attempt',
  });
  assert.ok([403, 404].includes(superAdminRes.status));

  const superAdminCalcRes = await callAction(handler, 'token-super', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectA,
    financial_model_id: crypto.randomUUID(),
  });
  assert.ok([403, 404].includes(superAdminCalcRes.status));
});

test('Phase 6 UI helpers activate Steps 9–14 unlock metadata and next-action progression', () => {
  for (let s = 9; s <= 14; s += 1) {
    assert.equal(VE_STEP_UNLOCK_INFO[s].unlockedInPhase, 'Phase 6 (Active)');
  }

  const baseDetail: VEProjectDetailPayload = {
    project: {
      id: 'p1',
      org_id: 'o1',
      project_name: 'Test Project',
      customer_organization_name: 'Northstar Manufacturing',
      customer_organization_reference: null,
      project_description: '',
      project_objective: 'Reduce cycle delays',
      customer_background: '',
      primary_opportunity_id: null,
      primary_opportunity_source: null,
      opportunity_context: {},
      customer_business_segment_id: 'seg_1',
      secondary_segment_ids: [],
      solution_engagement_motion_id: 'sem_1',
      customer_growth_motion_id: 'cgm_1',
      primary_solution_category_id: 'cat_1',
      secondary_solution_category_ids: [],
      classification_status: 'confirmed',
      classification_source: 'manual',
      current_phase: 'PHASE_3',
      workflow_status: 'in_progress',
      project_health: 'on_track',
      current_context_version_id: null,
      archived_at: null,
      created_by: 'u1',
      owner_user_id: 'u1',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    latest_snapshot: null,
    snapshots: [],
    solution_profile: {
      id: 'sp1',
      org_id: 'o1',
      ve_project_id: 'p1',
      solution_name: 'Telemetry Suite',
      vendor_name: '',
      solution_description: '',
      solution_category_id: 'cat_1',
      solution_form: 'SaaS',
      deployment_model: 'Cloud',
      expected_operational_improvements: [],
      expected_business_benefits: [],
      expected_business_value: {},
      profile_status: 'confirmed',
      version_number: 1,
      created_at: '',
      updated_at: '',
    },
    solution_capabilities: [{ id: 'c1' } as any],
    workflow_steps: [],
    workshops: [{ id: 'w1', workshop_type: 'WS-01', status: 'completed' } as any],
    open_impact_flags: [],
    latest_ai_context_runs: [{ id: 'r1' } as any],
    business_problems: [{ id: 'bp1', validation_status: 'confirmed' } as any],
    root_causes: [{ id: 'rc1', validation_status: 'confirmed' } as any],
    business_impacts: [{ id: 'bi1', validation_status: 'confirmed' } as any],
    dimension_assessments: [{ id: 'da1', relevance_level: 'high' } as any],
    value_drivers: [{ id: 'vd1', validation_status: 'confirmed' } as any],
    solution_mappings: [{ id: 'sm1', mapping_status: 'directly_addressed' } as any],
    value_hypotheses: [{ id: 'vh1', validation_status: 'confirmed', review_status: 'accepted' } as any],
    resolved_classification: {} as any,
    baselines_kpis: [],
    assumptions: [],
    financial_model: null,
    benefit_streams: [],
    cost_streams: [],
    calculation_runs: [],
    latest_calculation_run: null,
    business_cases: [],
    realization_plans: [],
    counts: { evidence: 1, business_cases: 0 },
  };

  assert.equal(computeRecommendedNextAction(baseDetail).targetSection, 'step_9');

  baseDetail.baselines_kpis = [{ id: 'k1' } as any];
  assert.equal(computeRecommendedNextAction(baseDetail).targetSection, 'step_10');

  baseDetail.financial_model = { id: 'fm1' } as any;
  baseDetail.benefit_streams = [{ id: 'bs1', is_active: true } as any];
  assert.equal(computeRecommendedNextAction(baseDetail).targetSection, 'step_11');

  baseDetail.cost_streams = [{ id: 'cs1', is_active: true } as any];
  assert.equal(computeRecommendedNextAction(baseDetail).targetSection, 'step_12');

  baseDetail.latest_calculation_run = { id: 'cr1' } as any;
  assert.equal(computeRecommendedNextAction(baseDetail).targetSection, 'step_13');

  baseDetail.business_cases = [{ id: 'bc1' } as any];
  assert.equal(computeRecommendedNextAction(baseDetail).targetSection, 'step_14');

  baseDetail.realization_plans = [{ id: 'rp1' } as any];
  assert.equal(computeRecommendedNextAction(baseDetail).targetSection, 'step_14');
});

test('Configurable financial analysis horizon (1-20 years, default 3) seeds model on create_project and sizes previews dynamically', async () => {
  const { handler, db } = createPhase6Harness();

  // 1. Default horizon = 3 years when omitted
  const defaultRes = await callAction(handler, 'token-a', {
    action: 'create_project',
    project_name: 'Horizon Default 3Y Project',
    customer_organization_name: 'Apex Logistics',
  });
  assert.equal(defaultRes.status, 201, `Expected 201 from create_project, got ${defaultRes.status}: ${JSON.stringify(defaultRes.json)}`);
  assert.equal(defaultRes.json.data.financial_model.analysis_period_count, 3);
  assert.equal(defaultRes.json.data.financial_model.analysis_period_unit, 'year');

  // 2. Custom 5-year horizon during initialization
  const fiveYearRes = await callAction(handler, 'token-a', {
    action: 'create_project',
    project_name: 'Horizon Custom 5Y Project',
    customer_organization_name: 'Apex Logistics',
    analysis_horizon_years: 5,
  });
  assert.equal(fiveYearRes.status, 201);
  assert.equal(fiveYearRes.json.data.financial_model.analysis_period_count, 5);
  const seededRow = db.ve_financial_models.find(
    (m) => m.ve_project_id === fiveYearRes.json.data.project.id
  );
  assert.equal(seededRow?.analysis_period_count, 5);

  // 3. Max boundary 20-year horizon accepted
  const twentyYearRes = await callAction(handler, 'token-a', {
    action: 'create_project',
    project_name: 'Horizon Max 20Y Project',
    customer_organization_name: 'Apex Logistics',
    analysis_horizon_years: 20,
  });
  assert.equal(twentyYearRes.status, 201);
  assert.equal(twentyYearRes.json.data.financial_model.analysis_period_count, 20);

  // 4. Out-of-range or non-integer values rejected cleanly with 400 VE_VALIDATION_ERROR
  for (const badHorizon of [0, -2, 21, 3.5, 'abc']) {
    const errRes = await callAction(handler, 'token-a', {
      action: 'create_project',
      project_name: 'Invalid Horizon Project',
      customer_organization_name: 'Apex Logistics',
      analysis_horizon_years: badHorizon,
    });
    assert.equal(errRes.status, 400, `Expected 400 for analysis_horizon_years=${String(badHorizon)}`);
    assert.equal(errRes.json.error.code, 'VE_VALIDATION_ERROR');
  }

  // 5. Client financial preview defaults to 3 years (Year 0 + Years 1..3 = 4 entries) and scales to N + 1
  const sampleStream: any = {
    id: 'bs-1',
    is_active: true,
    benefit_name: 'Ops Savings',
    benefit_type: 'BT-01',
    full_run_rate_value: 100000,
    start_period: 1,
    recurrence_type: 'recurring',
  };
  const previewDefault = computeClientFinancialPreview({
    periodUnit: 'year',
    discountRate: 0.095,
    benefitStreams: [sampleStream],
    costStreams: [],
  });
  assert.equal(previewDefault.metrics.analysis_period_count, 3);
  assert.equal(previewDefault.cashFlow.length, 4);
  assert.equal(previewDefault.metrics.total_gross_benefits, 300000);

  const preview5 = computeClientFinancialPreview({
    periodCount: 5,
    periodUnit: 'year',
    discountRate: 0.095,
    benefitStreams: [sampleStream],
    costStreams: [],
  });
  assert.equal(preview5.metrics.analysis_period_count, 5);
  assert.equal(preview5.cashFlow.length, 6);
  assert.equal(preview5.metrics.total_gross_benefits, 500000);

  const previewClamped20 = computeClientFinancialPreview({
    periodCount: 25,
    periodUnit: 'year',
    discountRate: 0.095,
    benefitStreams: [sampleStream],
    costStreams: [],
  });
  assert.equal(previewClamped20.metrics.analysis_period_count, 20);
  assert.equal(previewClamped20.cashFlow.length, 21);
});

test('Additive Ramp Offset (launch_delay_months) applies cleanly across both Period 1 and Period 2+ break-even', async () => {
  const { handler, projectA } = createPhase6Harness();

  const modelRes = await callAction(handler, 'token-a', {
    action: 'upsert_financial_model',
    ve_project_id: projectA,
    analysis_period_count: 4,
    annual_discount_rate: 10,
  });
  assert.equal(modelRes.status, 200);
  const modelId = modelRes.json.data.financial_model.id;

  // Year 0 cost = -$1,000,000; Year 1 benefit = +$500,000; Year 2+ benefit = +$1,000,000
  // CumCF_0 = -1,000,000; CumCF_1 = -500,000; CumCF_2 = +500,000 -> breaks even halfway through Year 2 (18.0 mo)
  await callAction(handler, 'token-a', {
    action: 'upsert_cost_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    cost_name: 'Upfront Deployment',
    cost_category: 'initial_investment',
    amount: 1000000,
    start_period: 0,
    recurrence_type: 'one_time',
  });
  await callAction(handler, 'token-a', {
    action: 'upsert_benefit_stream',
    ve_project_id: projectA,
    financial_model_id: modelId,
    benefit_name: 'Staged Efficiency Gains',
    benefit_type: 'BT-01',
    full_run_rate_value: 1000000,
    start_period: 1,
    duration_periods: 4,
    recurrence_type: 'recurring',
    ramp_profile: { 1: 500000, 2: 1000000, 3: 1000000, 4: 1000000 },
  });

  const runZeroDelay = await callAction(handler, 'token-a', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectA,
    financial_model_id: modelId,
    launch_delay_months: 0,
  });
  assert.equal(runZeroDelay.status, 201);
  assert.equal(runZeroDelay.json.data.metrics.standard_payback_months, 18);
  assert.equal(runZeroDelay.json.data.metrics.payback_period_months, 18);
  assert.equal(runZeroDelay.json.data.metrics.launch_delay_months, 0);

  const runThreeMonthDelay = await callAction(handler, 'token-a', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectA,
    financial_model_id: modelId,
    launch_delay_months: 3,
  });
  assert.equal(runThreeMonthDelay.status, 201);
  assert.equal(runThreeMonthDelay.json.data.metrics.standard_payback_months, 18);
  assert.equal(runThreeMonthDelay.json.data.metrics.payback_period_months, 21);
  assert.equal(runThreeMonthDelay.json.data.metrics.launch_delay_months, 3);
  assert.equal(
    runThreeMonthDelay.json.data.metrics.discounted_payback_months,
    Number((3 + runThreeMonthDelay.json.data.metrics.standard_discounted_payback_months).toFixed(1))
  );
});

test('Phase 6 codebase contains zero prohibited sample fixture strings', () => {
  const prohibitedPattern = new RegExp('abc\\s+pharma' + 'ceutical|clinical\\s+trial', 'i');
  const filesToCheck = [
    'src/apps/revos/value-engineering/ValueEngineeringModule.tsx',
    'src/apps/revos/value-engineering/types.ts',
    'src/apps/revos/value-engineering/services/valueEngineeringService.ts',
    'src/apps/revos/value-engineering/components/VEProjectOverviewView.tsx',
    'src/apps/revos/value-engineering/components/VEBaselinesKPIsView.tsx',
    'src/apps/revos/value-engineering/components/VEEconomicBenefitsView.tsx',
    'src/apps/revos/value-engineering/components/VEInvestmentTCOView.tsx',
    'src/apps/revos/value-engineering/components/VEFinancialOutcomesView.tsx',
    'src/apps/revos/value-engineering/components/VEBusinessCaseSynthesisView.tsx',
    'src/apps/revos/value-engineering/components/VEValueRealizationView.tsx',
    'supabase/functions/value-engineering/app.ts',
  ];

  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(prohibitedPattern.test(content), false, `Found prohibited fixture text in ${rel}`);
  }
});
