import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

type Row = Record<string, any>;

function createPipelineBciHarness(options: {
  db?: Record<string, Row[]>;
  authUsers?: Record<string, { id: string; email: string }>;
  geminiImpl?: (params: any) => Promise<any>;
} = {}) {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/pipeline-assessment/index.ts'),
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
    membership_role_assignments: [],
    organization_roles: [],
    membership_reporting_closure: [],
    membership_reporting_relationships: [],
    organization_units: [],
    organization_unit_closure: [],
    record_access_shares: [],
    organization_subscriptions: [],
    organization_engine_entitlements: [],
    membership_license_allocations: [],
    user_entitlements: [],
    feature_catalog: [],
    role_feature_matrix: [],
    pipeline_opportunities: [],
    pipeline_business_case_integrations: [],
    pipeline_business_case_snapshots: [],
    ve_projects: [],
    ve_business_cases: [],
    ve_business_case_versions: [],
    ve_financial_models: [],
    ve_financial_calculation_runs: [],
    ve_solution_profiles: [],
    ve_solution_capabilities: [],
    ve_business_problems: [],
    ve_root_causes: [],
    ve_business_impacts: [],
    ve_value_drivers: [],
    ve_solution_mappings: [],
    ve_value_hypotheses: [],
    ve_baselines_kpis: [],
    ve_assumptions: [],
    ve_benefit_streams: [],
    ve_cost_streams: [],
    ve_financial_scenarios: [],
    ve_executive_communications: [],
    ve_realization_plans: [],
    ve_realization_activities: [],
    ve_evidence: [],
    gemini_usage_logs: [],
    gemini_usage_buckets: [],
    ...(options.db || {})
  };

  const geminiCalls: any[] = [];
  const rpcUsageEvents: any[] = [];
  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: any = null;
    let onConflictCols: string[] = ['id'];
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitCount: number | null = null;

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
          const idx = rows.findIndex((existing) =>
            onConflictCols.every((col) => existing[col] !== undefined && existing[col] === item[col])
          );
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...item };
            out.push(rows[idx]);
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
    rpc: async (fnName: string, args: any) => {
      if (fnName === 'record_gemini_usage') {
        rpcUsageEvents.push(args);
        db.gemini_usage_logs.push({
          id: crypto.randomUUID(),
          user_id: args.p_user_id,
          org_id: args.p_org_id,
          engine: args.p_engine,
          action: args.p_action,
          model: args.p_model,
          trace_id: args.p_trace_id,
          request_status: args.p_request_status,
          http_status: args.p_http_status,
          input_tokens: args.p_input_tokens,
          output_tokens: args.p_output_tokens,
          total_tokens: args.p_total_tokens
        });
        return { data: { ok: true }, error: null };
      }
      return { data: null, error: { message: 'rpc_mock_fallback' } };
    },
    auth: {
      getUser: async (token: string) => {
        const u = options.authUsers?.[token];
        if (!u) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user: u }, error: null };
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
              geminiCalls.push(params);
              if (options.geminiImpl) return options.geminiImpl(params);
              return {
                text: JSON.stringify({
                  business_context: {
                    business_objectives: ['Reduce unplanned downtime by 30%'],
                    strategic_priorities: ['Modernize predictive maintenance'],
                    business_situation_summary: 'Customer operates 4 manufacturing plants.'
                  },
                  business_problems: [
                    {
                      problem_id: 'prob-1',
                      description: 'High unplanned equipment downtime across assembly lines.',
                      root_causes: ['Manual reactive maintenance scheduling'],
                      evidence_references: ['ev-1', 'hallucinated-fake-ev'],
                      epistemic_classification: 'confirmed_customer_evidence'
                    }
                  ],
                  value_drivers: [
                    {
                      value_driver_id: 'vd-1',
                      name: 'Asset Uptime Optimization',
                      description: 'Predictive telemetry minimizes line stoppages.',
                      associated_dimensions: ['OPERATIONAL_EXCELLENCE'],
                      expected_improvements: ['25% fewer emergency outages'],
                      epistemic_classification: 'user_confirmed_information'
                    }
                  ],
                  business_benefits: [
                    {
                      benefit_id: 'ben-1',
                      benefit_type: 'BT-02',
                      description: 'Avoided overtime and emergency parts cost',
                      value: 9999999,
                      currency: 'EUR',
                      frequency: 'recurring',
                      epistemic_classification: 'business_case_assumption'
                    }
                  ],
                  financial_interpretation_notes: 'Payback under 14 months supports Q4 budget.',
                  stakeholder_value: [
                    {
                      stakeholder_role: 'VP Manufacturing',
                      business_priority: 'Plant availability',
                      expected_value: 'Higher throughput and fewer line stops',
                      validation_status: 'unreviewed',
                      epistemic_classification: 'ai_generated_hypothesis'
                    }
                  ],
                  solution_alignment: [
                    {
                      solution_capability: 'Anomaly Telemetry Engine',
                      associated_value_drivers: ['Asset Uptime Optimization'],
                      differentiation_evidence: ['Documented sensor integration'],
                      differentiation_status: 'documented',
                      epistemic_classification: 'user_confirmed_information'
                    }
                  ],
                  value_realization: {
                    expected_improvements: ['25% downtime reduction within 9 months'],
                    milestones: ['Pilot line rollout in Month 2'],
                    dependencies: ['OPC-UA gateway provisioning'],
                    assumptions: ['Baseline OEE accuracy within 5%'],
                    risks: ['Sensor calibration delays']
                  }
                }),
                usageMetadata: {
                  promptTokenCount: 420,
                  candidatesTokenCount: 210,
                  thoughtsTokenCount: 0,
                  totalTokenCount: 630
                }
              };
            }
          };
        }
      };
    }
    return {};
  };

  const moduleObj: { exports: Record<string, any> } = { exports: {} };
  const sandbox: Record<string, any> = {
    module: moduleObj,
    exports: moduleObj.exports,
    require: customRequire,
    Deno: { env: { get: (k: string) => envMap[k] || '' } },
    process: { env: envMap },
    crypto: globalThis.crypto,
    TextEncoder: globalThis.TextEncoder,
    Request: globalThis.Request,
    Response: globalThis.Response,
    URL: globalThis.URL,
    Headers: globalThis.Headers,
    console,
    setTimeout,
    clearTimeout,
    Intl
  };

  vm.runInNewContext(transformed.code, sandbox);

  const invoke = async (body: Record<string, any>, token?: string) => {
    assert.ok(capturedHandler, 'Edge handler should be registered');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = new Request('https://edge.local/pipeline-assessment', {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    const res = await capturedHandler!(req);
    const json = await res.json();
    return { status: res.status, json };
  };

  return { db, geminiCalls, rpcUsageEvents, invoke, exports: moduleObj.exports };
}

function seedBaselineFixture() {
  const orgA = '11111111-1111-1111-1111-111111111111';
  const orgB = '22222222-2222-2222-2222-222222222222';
  const uPaid = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
  const uFree = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2';
  const uColleague = 'cccccccc-cccc-cccc-cccc-ccccccccccc3';
  const uSuperOtherOrg = 'dddddddd-dddd-dddd-dddd-ddddddddddd4';
  const uManager = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee5';

  const memPaid = 'm-paid-1';
  const memFree = 'm-free-1';
  const memColleague = 'm-col-1';
  const memManager = 'm-mgr-1';
  const memOther = 'm-other-1';

  const roleOwner = 'role-owner';
  const roleMember = 'role-member';
  const roleManager = 'role-manager';

  const pipeOppId = 'pipe-opp-uuid-1';
  const pipeId = 'PIPE-CUST-001';

  const veProjMatchId = 've-proj-1';
  const veProjWrongCustId = 've-proj-wrong-cust';
  const veProjDeletedId = 've-proj-deleted';
  const veProjUnsharedColleagueId = 've-proj-colleague';

  const bcApprovedId = 'bc-approved-1';
  const bcInReviewId = 'bc-in-review-1';
  const bcDraftId = 'bc-draft-1';
  const bcArchivedId = 'bc-archived-1';
  const bcOutdatedId = 'bc-outdated-1';
  const bcWrongCustId = 'bc-wrong-cust-1';
  const bcDeletedProjId = 'bc-deleted-proj-1';
  const bcColleagueUnsharedId = 'bc-colleague-unshared-1';

  const db = {
    organizations: [
      { id: orgA, status: 'active', org_type: 'Enterprise' },
      { id: orgB, status: 'active', org_type: 'Personal' }
    ],
    organization_subscriptions: [
      { organization_id: orgA, status: 'active', org_ai_credit_pool: 1500, org_ai_credits_used: 10 },
      { organization_id: orgB, status: 'active', org_ai_credit_pool: 500, org_ai_credits_used: 0 }
    ],
    organization_engine_entitlements: [
      { organization_id: orgA, engine_key: 'pipeline_assessment', is_enabled: true },
      { organization_id: orgB, engine_key: 'pipeline_assessment', is_enabled: true }
    ],
    organization_memberships: [
      { id: memPaid, organization_id: orgA, user_id: uPaid, status: 'active', membership_role: 'member' },
      { id: memFree, organization_id: orgA, user_id: uFree, status: 'active', membership_role: 'member' },
      { id: memColleague, organization_id: orgA, user_id: uColleague, status: 'active', membership_role: 'member' },
      { id: memManager, organization_id: orgA, user_id: uManager, status: 'active', membership_role: 'member' },
      { id: memOther, organization_id: orgB, user_id: uSuperOtherOrg, status: 'active', membership_role: 'owner' }
    ],
    membership_license_allocations: [
      { organization_id: orgA, membership_id: memPaid, status: 'active' },
      { organization_id: orgA, membership_id: memFree, status: 'active' },
      { organization_id: orgA, membership_id: memColleague, status: 'active' },
      { organization_id: orgA, membership_id: memManager, status: 'active' }
    ],
    organization_roles: [
      { id: roleOwner, role_key: 'org_owner' },
      { id: roleMember, role_key: 'member' },
      { id: roleManager, role_key: 'manager' }
    ],
    membership_role_assignments: [
      { organization_id: orgA, membership_id: memPaid, role_id: roleMember },
      { organization_id: orgA, membership_id: memFree, role_id: roleMember },
      { organization_id: orgA, membership_id: memColleague, role_id: roleMember },
      { organization_id: orgA, membership_id: memManager, role_id: roleManager },
      { organization_id: orgB, membership_id: memOther, role_id: roleOwner }
    ],
    membership_reporting_closure: [
      { organization_id: orgA, ancestor_membership_id: memManager, descendant_membership_id: memPaid }
    ],
    revos_profiles: [
      { id: uPaid, role: 'paid_user', is_active: true, account_status: 'active', org_id: orgA, organization_type: 'Enterprise', ai_credit_monthly_limit: 500 },
      { id: uFree, role: 'free_user', is_active: true, account_status: 'active', org_id: orgA, organization_type: 'Enterprise', ai_credit_monthly_limit: 100 },
      { id: uColleague, role: 'paid_user', is_active: true, account_status: 'active', org_id: orgA, organization_type: 'Enterprise', ai_credit_monthly_limit: 500 },
      { id: uManager, role: 'paid_user', is_active: true, account_status: 'active', org_id: orgA, organization_type: 'Enterprise', ai_credit_monthly_limit: 500 },
      { id: uSuperOtherOrg, role: 'super_admin', is_active: true, account_status: 'active', org_id: orgB, organization_type: 'Personal', ai_credit_monthly_limit: 1000 }
    ],
    pipeline_opportunities: [
      {
        id: pipeOppId,
        pipeline_id: pipeId,
        org_id: orgA,
        owner_membership_id: memPaid,
        created_by: uPaid,
        opportunity_name: 'Acme Smart Factory Transformation',
        customer_id: 'CUST-ACME-001',
        customer_name: 'Acme Manufacturing, Inc.'
      }
    ],
    ve_projects: [
      {
        id: veProjMatchId,
        org_id: orgA,
        owner_membership_id: memPaid,
        created_by: uPaid,
        project_name: 'Acme Predictive Maintenance VE',
        customer_organization_name: 'Acme Manufacturing Inc',
        customer_id: 'CUST-ACME-001',
        primary_opportunity_id: pipeOppId,
        primary_opportunity_source: 'pipeline_opportunities',
        workflow_status: 'in_progress',
        project_objective: 'Reduce unplanned downtime by 30%',
        updated_at: '2026-12-20T10:00:00Z'
      },
      {
        id: veProjWrongCustId,
        org_id: orgA,
        owner_membership_id: memPaid,
        created_by: uPaid,
        project_name: 'Globex Logistics VE',
        customer_organization_name: 'Globex Logistics',
        customer_id: 'CUST-GLOBEX-999',
        workflow_status: 'in_progress',
        updated_at: '2026-12-20T10:00:00Z'
      },
      {
        id: veProjDeletedId,
        org_id: orgA,
        owner_membership_id: memPaid,
        created_by: uPaid,
        project_name: 'Acme Deleted VE',
        customer_organization_name: 'Acme Manufacturing, Inc.',
        customer_id: 'CUST-ACME-001',
        workflow_status: 'in_progress',
        deleted_at: '2026-12-21T00:00:00Z',
        updated_at: '2026-12-21T00:00:00Z'
      },
      {
        id: veProjUnsharedColleagueId,
        org_id: orgA,
        owner_membership_id: memColleague,
        created_by: uColleague,
        project_name: 'Acme Colleague Private VE',
        customer_organization_name: 'Acme Manufacturing, Inc.',
        customer_id: 'CUST-ACME-001',
        workflow_status: 'in_progress',
        updated_at: '2026-12-21T00:00:00Z'
      }
    ],
    ve_financial_models: [
      {
        id: 'fm-1',
        org_id: orgA,
        ve_project_id: veProjMatchId,
        reporting_currency: 'USD',
        analysis_period_count: 3,
        analysis_period_unit: 'year',
        latest_calculation_run_id: 'run-1'
      }
    ],
    ve_financial_calculation_runs: [
      {
        id: 'run-1',
        org_id: orgA,
        ve_project_id: veProjMatchId,
        financial_model_id: 'fm-1',
        run_number: 1,
        calculation_status: 'completed',
        calculated_at: '2026-12-20T09:00:00Z',
        metric_results: {
          total_initial_investment: 450000,
          total_recurring_costs: 750000,
          total_tco: 1200000,
          total_gross_benefits: 3420000,
          total_net_benefit: 2220000,
          roi_percentage: 185,
          npv: 1950000,
          irr_percentage: 64.2,
          payback_period_months: 14,
          benefit_to_cost_ratio: 2.85,
          analysis_period_count: 3,
          analysis_period_unit: 'year',
          is_viable: true
        }
      }
    ],
    ve_business_cases: [
      {
        id: bcApprovedId,
        org_id: orgA,
        ve_project_id: veProjMatchId,
        business_case_name: 'Acme Approved Business Case',
        business_case_status: 'approved',
        current_version: 2,
        selected_calculation_run_id: 'run-1',
        updated_at: '2026-12-20T12:00:00Z'
      },
      {
        id: bcInReviewId,
        org_id: orgA,
        ve_project_id: veProjMatchId,
        business_case_name: 'Acme In-Review Case',
        business_case_status: 'in_review',
        current_version: 1,
        selected_calculation_run_id: 'run-1',
        updated_at: '2026-12-21T12:00:00Z'
      },
      {
        id: bcDraftId,
        org_id: orgA,
        ve_project_id: veProjMatchId,
        business_case_name: 'Acme Draft Case',
        business_case_status: 'draft',
        current_version: 1,
        selected_calculation_run_id: 'run-1',
        updated_at: '2026-12-21T15:00:00Z'
      },
      {
        id: bcArchivedId,
        org_id: orgA,
        ve_project_id: veProjMatchId,
        business_case_name: 'Acme Archived Case',
        business_case_status: 'archived',
        current_version: 1,
        archived_at: '2026-12-19T00:00:00Z',
        updated_at: '2026-12-19T00:00:00Z'
      },
      {
        id: bcOutdatedId,
        org_id: orgA,
        ve_project_id: veProjMatchId,
        business_case_name: 'Acme Outdated Case',
        business_case_status: 'outdated',
        current_version: 1,
        updated_at: '2026-12-18T00:00:00Z'
      },
      {
        id: bcWrongCustId,
        org_id: orgA,
        ve_project_id: veProjWrongCustId,
        business_case_name: 'Globex Wrong Customer Case',
        business_case_status: 'approved',
        current_version: 1,
        updated_at: '2026-12-21T00:00:00Z'
      },
      {
        id: bcDeletedProjId,
        org_id: orgA,
        ve_project_id: veProjDeletedId,
        business_case_name: 'Acme Deleted Project Case',
        business_case_status: 'approved',
        current_version: 1,
        updated_at: '2026-12-21T00:00:00Z'
      },
      {
        id: bcColleagueUnsharedId,
        org_id: orgA,
        ve_project_id: veProjUnsharedColleagueId,
        business_case_name: 'Acme Colleague Unshared Case',
        business_case_status: 'approved',
        current_version: 1,
        updated_at: '2026-12-21T00:00:00Z'
      }
    ],
    ve_business_case_versions: [
      { id: 'ver-app-2', org_id: orgA, ve_project_id: veProjMatchId, business_case_id: bcApprovedId, version_number: 2, version_status: 'approved', selected_calculation_run_id: 'run-1', created_at: '2026-12-20T12:00:00Z' },
      { id: 'ver-rev-1', org_id: orgA, ve_project_id: veProjMatchId, business_case_id: bcInReviewId, version_number: 1, version_status: 'draft', selected_calculation_run_id: 'run-1', created_at: '2026-12-21T12:00:00Z' },
      { id: 'ver-drf-1', org_id: orgA, ve_project_id: veProjMatchId, business_case_id: bcDraftId, version_number: 1, version_status: 'draft', selected_calculation_run_id: 'run-1', created_at: '2026-12-21T15:00:00Z' },
      { id: 'ver-arc-1', org_id: orgA, ve_project_id: veProjMatchId, business_case_id: bcArchivedId, version_number: 1, version_status: 'archived', created_at: '2026-12-19T00:00:00Z' },
      { id: 'ver-out-1', org_id: orgA, ve_project_id: veProjMatchId, business_case_id: bcOutdatedId, version_number: 1, version_status: 'superseded', created_at: '2026-12-18T00:00:00Z' },
      { id: 'ver-wc-1', org_id: orgA, ve_project_id: veProjWrongCustId, business_case_id: bcWrongCustId, version_number: 1, version_status: 'approved', created_at: '2026-12-21T00:00:00Z' },
      { id: 'ver-del-1', org_id: orgA, ve_project_id: veProjDeletedId, business_case_id: bcDeletedProjId, version_number: 1, version_status: 'approved', created_at: '2026-12-21T00:00:00Z' },
      { id: 'ver-col-1', org_id: orgA, ve_project_id: veProjUnsharedColleagueId, business_case_id: bcColleagueUnsharedId, version_number: 1, version_status: 'approved', created_at: '2026-12-21T00:00:00Z' }
    ],
    ve_business_problems: [
      { id: 'prob-1', ve_project_id: veProjMatchId, problem_name: 'Unplanned downtime', problem_description: 'Line stops cost $40k/hr', priority: 'high', validation_status: 'confirmed', updated_at: '2026-12-20T08:00:00Z' }
    ],
    ve_evidence: [
      { id: 'ev-1', ve_project_id: veProjMatchId, evidence_name: 'Maintenance logs Q3', evidence_type: 'verified_evidence', validation_status: 'validated', confidence_level: 'high' }
    ],
    ve_value_drivers: [
      { id: 'vd-1', ve_project_id: veProjMatchId, value_driver_code: 'VD-01', value_driver_name: 'Asset Uptime Optimization', validation_status: 'confirmed' }
    ],
    ve_benefit_streams: [
      { id: 'ben-1', ve_project_id: veProjMatchId, benefit_name: 'Avoided downtime', benefit_type: 'BT-02', full_run_rate_value: 1140000, currency_code: 'USD', recurrence_type: 'recurring', validation_status: 'validated', is_active: true }
    ],
    ve_cost_streams: [
      { id: 'cost-1', ve_project_id: veProjMatchId, cost_name: 'Platform license', cost_category: 'recurring_cost', cost_type: 'subscription', amount: 250000, currency_code: 'USD', recurrence_type: 'recurring', is_active: true }
    ]
  };

  const authUsers: Record<string, { id: string; email: string }> = {
    'hdr.paid.sig': { id: uPaid, email: 'paid@acme-revos.test' },
    'hdr.free.sig': { id: uFree, email: 'free@acme-revos.test' },
    'hdr.colleague.sig': { id: uColleague, email: 'colleague@acme-revos.test' },
    'hdr.manager.sig': { id: uManager, email: 'manager@acme-revos.test' },
    'hdr.superother.sig': { id: uSuperOtherOrg, email: 'super@other.test' }
  };

  return {
    db,
    authUsers,
    ids: {
      orgA,
      orgB,
      pipeId,
      pipeOppId,
      uPaid,
      memColleague,
      veProjMatchId,
      veProjUnsharedColleagueId,
      bcApprovedId,
      bcInReviewId,
      bcDraftId,
      bcArchivedId,
      bcOutdatedId,
      bcWrongCustId,
      bcDeletedProjId,
      bcColleagueUnsharedId
    }
  };
}

test('Phase 2 BCI: rejects unauthenticated (401), PIPE-006 free_user (403), and cross-org super_admin bypass (403) with zero Gemini calls', async () => {
  const { db, authUsers, ids } = seedBaselineFixture();
  const harness = createPipelineBciHarness({ db, authUsers });

  // 1. Unauthenticated 401 across all 5 actions
  for (const action of [
    'list-eligible-business-cases',
    'get-business-case-integration',
    'save-business-case-selection',
    'extract-business-case-intelligence',
    'refresh-business-case-intelligence'
  ]) {
    const res = await harness.invoke({ action, pipeline_id: ids.pipeId });
    assert.equal(res.status, 401, `${action} must reject unauthenticated callers`);
  }

  // 2. Free user blocked by PIPE-006 even before Gemini
  const freeList = await harness.invoke(
    { action: 'list-eligible-business-cases', pipeline_id: ids.pipeId, organization_id: ids.orgA },
    'hdr.free.sig'
  );
  assert.equal(freeList.status, 403);
  assert.equal(freeList.json.code, 'FEATURE_ENTITLEMENT_DENIED');

  const freeExtract = await harness.invoke(
    {
      action: 'extract-business-case-intelligence',
      pipeline_id: ids.pipeId,
      ve_business_case_id: ids.bcApprovedId,
      organization_id: ids.orgA
    },
    'hdr.free.sig'
  );
  assert.equal(freeExtract.status, 403);
  assert.equal(freeExtract.json.code, 'FEATURE_ENTITLEMENT_DENIED');

  // 3. Cross-org super_admin has zero bypass
  const crossOrg = await harness.invoke(
    { action: 'list-eligible-business-cases', pipeline_id: ids.pipeId },
    'hdr.superother.sig'
  );
  assert.equal(crossOrg.status, 403);

  assert.equal(harness.geminiCalls.length, 0);
});

test('Phase 2 BCI: list-eligible-business-cases filters by customer, UOAMS VE access, deleted/archived exclusion, and approved+in_review+draft warnings', async () => {
  const { db, authUsers, ids } = seedBaselineFixture();
  const harness = createPipelineBciHarness({ db, authUsers });

  const res = await harness.invoke(
    { action: 'list-eligible-business-cases', pipeline_id: ids.pipeId, organization_id: ids.orgA },
    'hdr.paid.sig'
  );
  assert.equal(res.status, 200);
  const returnedIds = res.json.eligible_business_cases.map((c: any) => c.business_case_id);
  assert.deepEqual(returnedIds, [ids.bcApprovedId, ids.bcInReviewId, ids.bcDraftId]);

  // Excluded: archived, outdated, wrong customer, deleted VE project, unshared colleague VE project
  assert.equal(returnedIds.includes(ids.bcArchivedId), false);
  assert.equal(returnedIds.includes(ids.bcOutdatedId), false);
  assert.equal(returnedIds.includes(ids.bcWrongCustId), false);
  assert.equal(returnedIds.includes(ids.bcDeletedProjId), false);
  assert.equal(returnedIds.includes(ids.bcColleagueUnsharedId), false);

  const [approvedCase, inReviewCase, draftCase] = res.json.eligible_business_cases;
  assert.equal(approvedCase.is_approved, true);
  assert.equal(approvedCase.reliability_warning, null);
  assert.equal(inReviewCase.is_approved, false);
  assert.match(inReviewCase.reliability_warning, /In Review/i);
  assert.equal(draftCase.is_approved, false);
  assert.match(draftCase.reliability_warning, /Draft/i);
  assert.equal(approvedCase.financial_preview.roi, 185);
});

test('Phase 2 BCI: dual UOAMS & customer checks enforce VE access, customer matching, manager read-only vs view, and selection-switch cleanup', async () => {
  const { db, authUsers, ids } = seedBaselineFixture();
  const harness = createPipelineBciHarness({ db, authUsers });

  // Selecting wrong-customer business case rejected with 403 CUSTOMER_ID_MISMATCH
  const wrongCust = await harness.invoke(
    {
      action: 'save-business-case-selection',
      pipeline_id: ids.pipeId,
      is_enabled: true,
      ve_business_case_id: ids.bcWrongCustId
    },
    'hdr.paid.sig'
  );
  assert.equal(wrongCust.status, 403);
  assert.equal(wrongCust.json.code, 'CUSTOMER_ID_MISMATCH');

  // Selecting unshared colleague VE project rejected with 403 VE_ACCESS_DENIED
  const unsharedVe = await harness.invoke(
    {
      action: 'save-business-case-selection',
      pipeline_id: ids.pipeId,
      is_enabled: true,
      ve_business_case_id: ids.bcColleagueUnsharedId
    },
    'hdr.paid.sig'
  );
  assert.equal(unsharedVe.status, 403);
  assert.equal(unsharedVe.json.code, 'VE_ACCESS_DENIED');

  // Selecting deleted VE project or archived business case rejected with 409
  const deletedProj = await harness.invoke(
    {
      action: 'save-business-case-selection',
      pipeline_id: ids.pipeId,
      is_enabled: true,
      ve_business_case_id: ids.bcDeletedProjId
    },
    'hdr.paid.sig'
  );
  assert.equal(deletedProj.status, 409);

  // Manager with hierarchy view can list (200) but cannot mutate selection (403 READ_ONLY_MANAGER_ACCESS)
  const mgrList = await harness.invoke(
    { action: 'list-eligible-business-cases', pipeline_id: ids.pipeId },
    'hdr.manager.sig'
  );
  assert.equal(mgrList.status, 200);
  const mgrMutate = await harness.invoke(
    {
      action: 'save-business-case-selection',
      pipeline_id: ids.pipeId,
      is_enabled: true,
      ve_business_case_id: ids.bcApprovedId
    },
    'hdr.manager.sig'
  );
  assert.equal(mgrMutate.status, 403);
  assert.equal(mgrMutate.json.code, 'READ_ONLY_MANAGER_ACCESS');

  // Owner selects and extracts first business case, then switches -> extracted_intelligence cleared!
  const sel1 = await harness.invoke(
    {
      action: 'save-business-case-selection',
      pipeline_id: ids.pipeId,
      is_enabled: true,
      ve_business_case_id: ids.bcApprovedId
    },
    'hdr.paid.sig'
  );
  assert.equal(sel1.status, 200);

  const ext1 = await harness.invoke(
    { action: 'extract-business-case-intelligence', pipeline_id: ids.pipeId },
    'hdr.paid.sig'
  );
  assert.equal(ext1.status, 200);
  assert.ok(ext1.json.integration.extracted_at);

  const sel2 = await harness.invoke(
    {
      action: 'save-business-case-selection',
      pipeline_id: ids.pipeId,
      is_enabled: true,
      ve_business_case_id: ids.bcInReviewId
    },
    'hdr.paid.sig'
  );
  assert.equal(sel2.status, 200);
  assert.equal(sel2.json.selection_changed, true);
  assert.deepEqual(sel2.json.integration.extracted_intelligence, {});
  assert.equal(sel2.json.integration.extracted_at, null);
});

test('Phase 2 BCI: extract & refresh monitor AI Credits, pin authoritative VE financials, filter fake IDs, and detect staleness cleanly', async () => {
  const { db, authUsers, ids } = seedBaselineFixture();
  const harness = createPipelineBciHarness({ db, authUsers });

  // 1. Extract approved business case
  const extRes = await harness.invoke(
    {
      action: 'extract-business-case-intelligence',
      pipeline_id: ids.pipeId,
      ve_business_case_id: ids.bcApprovedId,
      organization_id: ids.orgA
    },
    'hdr.paid.sig'
  );
  assert.equal(extRes.status, 200);
  assert.equal(harness.geminiCalls.length, 1);
  assert.equal(harness.geminiCalls[0].model, 'gemini-3.1-flash-lite');

  // Usage Monitoring recorded with engine = 'pipeline-assessment', userId, orgId
  assert.equal(harness.rpcUsageEvents.length, 1);
  assert.equal(harness.rpcUsageEvents[0].p_engine, 'pipeline-assessment');
  assert.equal(harness.rpcUsageEvents[0].p_action, 'extract-business-case-intelligence');
  assert.equal(harness.rpcUsageEvents[0].p_user_id, ids.uPaid);
  assert.equal(harness.rpcUsageEvents[0].p_org_id, ids.orgA);
  assert.equal(extRes.json.usage_recorded.tracked, true);

  // Authoritative financials pinned (mock Gemini benefit value 9999999 overridden by VE benefit stream 1140000!)
  const intel = extRes.json.extracted_intelligence;
  assert.equal(intel.financial_summary.roi, 185);
  assert.equal(intel.financial_summary.npv, 1950000);
  assert.equal(intel.financial_summary.total_cost_of_ownership, 1200000);
  assert.equal(intel.financial_summary.payback_period, 14);
  assert.equal(intel.business_benefits[0].value, 1140000);
  assert.deepEqual(intel.business_problems[0].evidence_references, ['ev-1']);

  // 2. Clean get-business-case-integration reports is_stale = false
  const getClean = await harness.invoke(
    { action: 'get-business-case-integration', pipeline_id: ids.pipeId },
    'hdr.paid.sig'
  );
  assert.equal(getClean.status, 200);
  assert.equal(getClean.json.staleness.is_stale, false);

  // 3. Simulate VE publishing v3 -> get-business-case-integration detects staleness automatically
  db.ve_business_cases[0].current_version = 3;
  db.ve_business_case_versions.push({
    id: 'ver-app-3',
    org_id: ids.orgA,
    ve_project_id: ids.veProjMatchId,
    business_case_id: ids.bcApprovedId,
    version_number: 3,
    version_status: 'approved',
    selected_calculation_run_id: 'run-1',
    created_at: '2026-12-22T00:00:00Z'
  });

  const getStale = await harness.invoke(
    { action: 'get-business-case-integration', pipeline_id: ids.pipeId },
    'hdr.paid.sig'
  );
  assert.equal(getStale.status, 200);
  assert.equal(getStale.json.staleness.is_stale, true);
  assert.match(getStale.json.staleness.stale_reason, /v2 to v3/);

  // 4. Refresh picks up v3, clears is_stale, and records AI Credits usage
  const refreshRes = await harness.invoke(
    { action: 'refresh-business-case-intelligence', pipeline_id: ids.pipeId, organization_id: ids.orgA },
    'hdr.paid.sig'
  );
  assert.equal(refreshRes.status, 200);
  assert.equal(refreshRes.json.integration.ve_business_case_version_number, 3);
  assert.equal(refreshRes.json.integration.is_stale, false);
  assert.equal(harness.rpcUsageEvents.length, 2);
  assert.equal(harness.rpcUsageEvents[1].p_action, 'refresh-business-case-intelligence');

  // 5. Quota exhaustion blocks Gemini before execution (429 QUOTA_EXCEEDED)
  db.organization_subscriptions[0].org_ai_credits_used = 1500;
  const quotaBlocked = await harness.invoke(
    { action: 'refresh-business-case-intelligence', pipeline_id: ids.pipeId, organization_id: ids.orgA },
    'hdr.paid.sig'
  );
  assert.equal(quotaBlocked.status, 429);
  assert.equal(quotaBlocked.json.code, 'QUOTA_EXCEEDED');
  assert.equal(harness.geminiCalls.length, 2);
});
