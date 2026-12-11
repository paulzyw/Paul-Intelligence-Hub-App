import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import {
  assessRunCompatibility,
  buildEvidenceRegistry,
  computeDeterministicKPIs,
  evaluateDataMaturityAndReadiness,
  validateRunOutputGrounding,
  type RawCrossEngineDataset
} from '../src/apps/revos/intelligence/services/revenueIntelligenceEngine';
import {
  clearAllRevOSWorkspaceCaches,
  setActiveRevOSUserId
} from '../src/apps/revos/utils/userIsolation';
import {
  readRevenueIntelligenceScopedState,
  writeRevenueIntelligenceScopedState
} from '../src/apps/revos/intelligence/services/revenueIntelligenceLayerService';

type Row = Record<string, any>;

function makeMemoryLocalStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    }
  };
}

function emptyRawDataset(): RawCrossEngineDataset {
  return {
    gtmosStrategies: [],
    mqlCampaigns: [],
    mqlLeads: [],
    mqlQualResults: [],
    mqlEvidence: [],
    mqlSqlPromotions: [],
    sqlOpportunities: [],
    sqlAssessments: [],
    sqlEvidence: [],
    sqlDimensions: [],
    oqSessions: [],
    oqResults: [],
    oqEvidence: [],
    sqlOppPromotions: [],
    pipelineOpportunities: [],
    pipelineAssessments: [],
    pipelinePadfResults: [],
    pipelineSwotResults: [],
    pipelineRisks: [],
    pipelineStrategies: [],
    pipelineActions: [],
    pipelineEvidence: [],
    pipelineSnapshots: [],
    riActions: [],
    riActionOutcomes: []
  };
}

function createRichDataset(): RawCrossEngineDataset {
  return {
    gtmosStrategies: [
      {
        id: 'gtm-1',
        title: 'Enterprise AI Cloud Expansion',
        market_segment: 'Enterprise SaaS',
        strategic_objective: 'Expand ARR in Financial Services',
        raw_input: {
          currentStep: 22,
          status: 'completed',
          onboarding: {
            industry: 'Financial Services',
            currentSalesMotion: 'Digital Solution Selling'
          },
          gtmStrategyDraft: {
            pillar_1_market_segmentation: ['S1', 'S2', 'S3', 'S4'],
            pillar_2_icp: ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'],
            pillar_3_buyer_personas: ['P1', 'P2', 'P3'],
            pillar_4_value_proposition: ['V1', 'V2', 'V3', 'V4', 'V5'],
            pillar_5_messaging_positioning: ['M1', 'M2', 'M3', 'M4', 'M5'],
            pillar_6_sales_channel: ['C1', 'C2', 'C3', 'C4', 'C5'],
            pillar_7_marketing_demand: ['D1', 'D2', 'D3', 'D4', 'D5'],
            pillar_8_enablement_execution: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7'],
            pillar_9_metrics_feedback: ['F1', 'F2', 'F3', 'F4', 'F5', 'F6']
          },
          gtmCanvas: {
            pillar_1_market_segmentation: 'Enterprise FinTech market focus',
            pillar_2_icp: 'High-ARR regulated banks',
            pillar_4_value_proposition: 'Automated compliance ROI'
          },
          tasks: [
            { title: 'Launch ABM pod', status: 'Completed' },
            { title: 'Publish security brief', status: 'In Progress' }
          ]
        },
        structured_intelligence: {
          readinessScore: 84
        },
        created_at: '2026-09-01T00:00:00Z'
      }
    ],
    mqlCampaigns: [],
    mqlLeads: [
      {
        id: 'mql-1',
        company_name: 'Acme FinTech',
        lead_industry: 'Financial Services',
        lifecycle_status: 'QUALIFIED',
        created_at: '2026-09-05T00:00:00Z'
      },
      {
        id: 'mql-2',
        company_name: 'Nova Health',
        lead_industry: 'Healthcare',
        lifecycle_status: 'QUALIFIED',
        created_at: '2026-09-07T00:00:00Z'
      },
      {
        id: 'mql-3',
        company_name: 'Cold Prospect',
        lead_industry: 'Retail',
        lifecycle_status: 'DISQUALIFIED',
        created_at: '2026-09-08T00:00:00Z'
      }
    ],
    mqlQualResults: [
      { lead_id: 'mql-1', qualification_score: 86, qualification_status: 'HANDOVER_READY', created_at: '2026-09-06T00:00:00Z' },
      { lead_id: 'mql-2', qualification_score: 79, qualification_status: 'QUALIFIED', created_at: '2026-09-08T00:00:00Z' },
      { lead_id: 'mql-3', qualification_score: 35, qualification_status: 'DISQUALIFIED', created_at: '2026-09-09T00:00:00Z' }
    ],
    mqlEvidence: [
      { id: 'mev-1', lead_id: 'mql-1', category: 'Trigger', validation_state: 'VERIFIED', created_at: '2026-09-06T00:00:00Z' }
    ],
    mqlSqlPromotions: [
      { source_lead_id: 'mql-1', target_opportunity_id: 'sql-opp-1', created_at: '2026-09-10T00:00:00Z' }
    ],
    sqlOpportunities: [
      {
        id: 'sql-opp-1',
        opportunity_name: 'Acme FinTech Rollout',
        industry: 'Financial Services',
        revenue_motion: 'Digital Solution Selling',
        source_lead_id: 'mql-1',
        created_at: '2026-09-10T00:00:00Z'
      }
    ],
    sqlAssessments: [
      {
        id: 'sql-asmt-1',
        opportunity_id: 'sql-opp-1',
        overall_sql_score: 82,
        qualification_outcome: 'QUALIFIED',
        created_at: '2026-09-11T00:00:00Z'
      }
    ],
    sqlEvidence: [
      { id: 'sev-1', assessment_id: 'sql-asmt-1', dimension_code: 'PAIN', evidence_content: 'Confirmed SLA failure', validation_status: 'verified', created_at: '2026-09-11T00:00:00Z' }
    ],
    sqlDimensions: [],
    oqSessions: [
      {
        id: 'oq-1',
        opportunity_id: 'sql-opp-1',
        company_name: 'Acme FinTech',
        revenue_motion: 'Digital Solution Selling',
        decision_state: 'PROMOTED',
        promoted_to_pipeline: true,
        pipeline_opportunity_id: 'PIPE-100',
        created_at: '2026-09-15T00:00:00Z'
      }
    ],
    oqResults: [
      { session_id: 'oq-1', overall_score: 85, qualification_status: 'PROMOTED', created_at: '2026-09-16T00:00:00Z' }
    ],
    oqEvidence: [
      { id: 'oev-1', session_id: 'oq-1', dimension_code: 'CHAMPION', question_text: 'Executive sponsor?', answer_value: 'VP Eng committed', evidence_strength: 'customer_confirmed', created_at: '2026-09-16T00:00:00Z' }
    ],
    sqlOppPromotions: [],
    pipelineOpportunities: [
      {
        pipeline_id: 'PIPE-100',
        opportunity_id: 'sql-opp-1',
        lead_id: 'mql-1',
        opportunity_name: 'Acme Enterprise Rollout',
        customer_name: 'Acme FinTech',
        industry_name: 'Financial Services',
        revenue_motion_name: 'Digital Solution Selling',
        pipeline_stage: 'Negotiation',
        lifecycle_status: 'ACTIVE',
        deal_value: 200000,
        currency: 'USD',
        source: 'Inherited',
        created_at: '2026-09-20T00:00:00Z'
      },
      {
        pipeline_id: 'PIPE-200',
        opportunity_id: 'sql-opp-2',
        lead_id: 'mql-2',
        opportunity_name: 'EuroBank Expansion',
        customer_name: 'EuroBank',
        industry_name: 'Financial Services',
        revenue_motion_name: 'Digital Solution Selling',
        pipeline_stage: 'Closed Won',
        lifecycle_status: 'CLOSED_WON',
        deal_value: 150000,
        currency: 'EUR',
        source: 'Inherited',
        creation_date: '2026-08-01T00:00:00Z',
        metadata: { closed_at: '2026-09-10T00:00:00Z' },
        created_at: '2026-08-01T00:00:00Z'
      },
      {
        pipeline_id: 'PIPE_DIRECT_300',
        opportunity_name: 'Direct Retail Modernize',
        customer_name: 'RetailCo',
        industry_name: 'Retail',
        revenue_motion_name: 'Fast Track',
        pipeline_stage: 'Closed Lost',
        lifecycle_status: 'CLOSED_LOST',
        deal_value: 100000,
        currency: 'USD',
        source: 'Created',
        creation_date: '2026-07-01T00:00:00Z',
        metadata: {
          creation_origin: 'RevOS_Pipeline_Direct_Creation',
          closed_at: '2026-09-09T00:00:00Z',
          closure_reason: 'Sponsor departed mid-cycle'
        },
        created_at: '2026-07-01T00:00:00Z'
      }
    ],
    pipelineAssessments: [
      {
        assessment_id: 'asmt-1',
        pipeline_id: 'PIPE-100',
        assessment_sequence: 1,
        assessment_status: 'COMPLETED',
        base_winability: 78,
        risk_adjusted_winability: 70,
        pipeline_health: 'AT_RISK',
        raw_reasoning_output: { confidence_adjusted_winability: 74 },
        created_at: '2026-09-22T00:00:00Z'
      },
      {
        assessment_id: 'asmt-2',
        pipeline_id: 'PIPE-200',
        assessment_sequence: 1,
        assessment_status: 'COMPLETED',
        base_winability: 88,
        risk_adjusted_winability: 82,
        pipeline_health: 'HEALTHY',
        created_at: '2026-09-05T00:00:00Z'
      },
      {
        assessment_id: 'asmt-3',
        pipeline_id: 'PIPE_DIRECT_300',
        assessment_sequence: 1,
        assessment_status: 'COMPLETED',
        base_winability: 42,
        risk_adjusted_winability: 30,
        pipeline_health: 'CRITICAL',
        created_at: '2026-08-25T00:00:00Z'
      }
    ],
    pipelinePadfResults: [
      { assessment_id: 'asmt-1', dimension_id: 'PA1', dimension_name: 'Strategic Fit', dimension_score: 82 },
      { assessment_id: 'asmt-1', dimension_id: 'PA2', dimension_name: 'Value Case', dimension_score: 76 }
    ],
    pipelineSwotResults: [],
    pipelineRisks: [
      {
        risk_instance_id: 'r-1',
        pipeline_id: 'PIPE-100',
        assessment_id: 'asmt-1',
        severity: 'CRITICAL',
        risk_status: 'ACTIVE',
        risk_category: 'Procurement',
        risk_description: 'Legal redline backlog'
      }
    ],
    pipelineStrategies: [],
    pipelineActions: [
      {
        action_id: 'pa-1',
        pipeline_id: 'PIPE-100',
        action_status: 'PENDING',
        target_date: '2020-01-01',
        action_description: 'Schedule CISO briefing'
      }
    ],
    pipelineEvidence: [
      {
        evidence_instance_id: 'pev-1',
        pipeline_id: 'PIPE-100',
        evidence_statement: 'CFO signed ROI memo',
        customer_confirmed: true,
        verification_status: 'VERIFIED',
        created_at: '2026-09-22T00:00:00Z'
      }
    ],
    pipelineSnapshots: [
      { snapshot_id: 'snap-1', pipeline_id: 'PIPE-100', created_at: '2026-09-22T00:00:00Z' },
      { snapshot_id: 'snap-2', pipeline_id: 'PIPE-200', created_at: '2026-09-10T00:00:00Z' }
    ],
    riActions: [],
    riActionOutcomes: []
  };
}

function createEdgeHarness(
  options: {
    db?: Record<string, Row[]>;
    authUsers?: Record<string, { id: string; email: string }>;
    geminiResponses?: string[];
  } = {}
) {
  const relPath = 'supabase/functions/revenue-intelligence/index.ts';
  const source = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
  const transformed = esbuild.transformSync(source, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022'
  });

  const db: Record<string, Row[]> = {
    profiles: [],
    revos_gtmos_strategies: [],
    mql_campaigns: [],
    mql_leads: [],
    mql_evidence_assessments: [],
    mql_qualification_results: [],
    mql_sql_promotions: [],
    opportunities: [],
    opportunity_form_records: [],
    opportunity_sql_handover_details: [],
    sql_assessments: [],
    sql_evidence_records: [],
    sql_dimension_results: [],
    sql_opportunity_promotions: [],
    opportunity_qualification_sessions: [],
    opportunity_qualification_evidence: [],
    opportunity_qualification_results: [],
    pipeline_opportunities: [],
    pipeline_form_records: [],
    pipeline_opportunity_handover_details: [],
    pipeline_assessments: [],
    pipeline_padf_results: [],
    pipeline_swot_results: [],
    pipeline_risks: [],
    pipeline_strategies: [],
    pipeline_actions: [],
    pipeline_evidence: [],
    pipeline_assessment_snapshots: [],
    ri_analysis_runs: [],
    ri_data_maturity_snapshots: [],
    ri_insights: [],
    ri_recommendations: [],
    ri_actions: [],
    ri_action_outcomes: [],
    ri_user_feedback: [],
    ...(options.db || {})
  };

  const geminiCalls: any[] = [];
  let geminiIndex = 0;
  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: any = null;
    let conflictCols: string[] = ['id'];
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitNum: number | null = null;

    if (!db[table]) db[table] = [];

    const run = async (singleMode?: 'single' | 'maybeSingle') => {
      const rows = db[table];
      if (action === 'insert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((r) => ({
          id: r.id || crypto.randomUUID(),
          ...r
        }));
        rows.push(...list);
        return singleMode
          ? { data: list[0] || null, error: null }
          : { data: list, error: null };
      }
      if (action === 'upsert') {
        const list = Array.isArray(payload) ? payload : [payload];
        const out: Row[] = [];
        for (const item of list) {
          const idx = rows.findIndex((r) =>
            conflictCols.every((c) => r[c] !== undefined && r[c] === item[c])
          );
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...item };
            out.push(rows[idx]);
          } else {
            const created = { id: item.id || crypto.randomUUID(), ...item };
            rows.push(created);
            out.push(created);
          }
        }
        return singleMode
          ? { data: out[0] || null, error: null }
          : { data: out, error: null };
      }
      if (action === 'update') {
        const matched: Row[] = [];
        for (let i = 0; i < rows.length; i++) {
          if (filters.every((f) => f(rows[i]))) {
            rows[i] = { ...rows[i], ...payload };
            matched.push(rows[i]);
          }
        }
        if (singleMode === 'single') {
          return matched[0]
            ? { data: matched[0], error: null }
            : { data: null, error: { message: 'Row not found' } };
        }
        if (singleMode === 'maybeSingle') {
          return { data: matched[0] || null, error: null };
        }
        return { data: matched, error: null };
      }
      if (action === 'delete') {
        const toDelete = rows.filter((r) => filters.every((f) => f(r)));
        db[table] = rows.filter((r) => !filters.every((f) => f(r)));

        if (table === 'ri_analysis_runs' && toDelete.length > 0) {
          const deletedIds = new Set(toDelete.map((d) => d.analysis_id));
          db.ri_data_maturity_snapshots = db.ri_data_maturity_snapshots.filter(
            (x) => !deletedIds.has(x.analysis_id)
          );
          db.ri_insights = db.ri_insights.filter((x) => !deletedIds.has(x.analysis_id));
          db.ri_recommendations = db.ri_recommendations.filter(
            (x) => !deletedIds.has(x.analysis_id)
          );
          db.ri_user_feedback = db.ri_user_feedback.filter(
            (x) => !deletedIds.has(x.analysis_id)
          );
        }
        return { data: null, error: null };
      }

      let matched = rows.filter((r) => filters.every((f) => f(r)));
      if (orderCol) {
        matched = [...matched].sort((a, b) =>
          a[orderCol!] === b[orderCol!]
            ? 0
            : (a[orderCol!] < b[orderCol!] ? -1 : 1) * (orderAsc ? 1 : -1)
        );
      }
      if (limitNum !== null) {
        matched = matched.slice(0, limitNum);
      }
      if (singleMode === 'single') {
        return matched[0]
          ? { data: matched[0], error: null }
          : { data: null, error: { message: 'Row not found' } };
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
          conflictCols = opts.onConflict.split(',').map((s) => s.trim());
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
      limit: (n: number) => {
        limitNum = n;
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
          OBJECT: 'OBJECT',
          STRING: 'STRING',
          NUMBER: 'NUMBER',
          INTEGER: 'INTEGER',
          BOOLEAN: 'BOOLEAN',
          ARRAY: 'ARRAY'
        },
        GoogleGenAI: class {
          models = {
            generateContent: async (params: any) => {
              geminiCalls.push(params);
              const list = options.geminiResponses || ['{}'];
              const txt = list[Math.min(geminiIndex, list.length - 1)];
              geminiIndex += 1;
              return { text: txt };
            }
          };
        }
      };
    }
    throw new Error(`Unexpected import in RI Edge harness: ${id}`);
  };

  const sandbox: any = {
    module: { exports: {} },
    exports: {},
    require: customRequire,
    Deno: {
      env: { get: (k: string) => envMap[k] || '' }
    },
    Request,
    Response,
    Headers,
    URL,
    AbortController,
    crypto: crypto.webcrypto || globalThis.crypto,
    TextEncoder,
    setTimeout,
    clearTimeout,
    console: { log: () => {}, warn: () => {}, error: () => {} }
  };

  vm.runInNewContext(transformed.code, sandbox, { filename: relPath });

  return {
    db,
    geminiCalls,
    invoke: async (body: Record<string, any>, headers?: Record<string, string>) => {
      assert.ok(capturedHandler, 'Edge handler not captured');
      const req = new Request('https://edge.local/revenue-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(headers || {}) },
        body: JSON.stringify(body)
      });
      const res = await capturedHandler!(req);
      const json = await res.json().catch(() => ({}));
      return { status: res.status, json };
    }
  };
}

// ============================================================================
// 1. DETERMINISTIC ENGINE UNIT TESTS
// ============================================================================

test('Deterministic KPIs enforce currency separation, closed-only metrics, and Derived vs Direct-Created split', () => {
  const raw = createRichDataset();
  const kpis = computeDeterministicKPIs(raw, {
    analysis_scope: 'full',
    selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
    time_period: 'All Time',
    filters: {}
  });

  // Mixed currencies preserved separately (USD and EUR never summed into one figure)
  assert.equal(kpis.scope_summary.has_mixed_currencies, true);
  assert.ok(kpis.scope_summary.currencies_present.includes('USD'));
  assert.ok(kpis.scope_summary.currencies_present.includes('EUR'));
  const usd = kpis.pipeline.currency_totals.find((c) => c.currency === 'USD')!;
  const eur = kpis.pipeline.currency_totals.find((c) => c.currency === 'EUR')!;
  assert.equal(usd.open_value, 200000);
  assert.equal(usd.closed_lost_value, 100000);
  assert.equal(eur.closed_won_value, 150000);

  // Closed deals win rate & sales cycle computed strictly on closed cohort (1 Won, 1 Lost => 50%)
  assert.equal(kpis.outcomes.closed_total_count, 2);
  assert.equal(kpis.outcomes.count_win_rate_pct, 50);
  assert.equal(kpis.outcomes.avg_sales_cycle_days_won, 40);
  assert.equal(kpis.outcomes.avg_sales_cycle_days_lost, 70);
  assert.equal(kpis.outcomes.median_sales_cycle_days_closed, 55);

  // Derived vs Direct-Created origin tracking
  assert.equal(kpis.pipeline.derived_count, 2);
  assert.equal(kpis.pipeline.direct_created_count, 1);
  assert.equal(kpis.outcomes.won_vs_lost_origin.derived_won, 1);
  assert.equal(kpis.outcomes.won_vs_lost_origin.direct_created_lost, 1);
  assert.equal(kpis.cross_engine.linked_full_chain_count, 2);
});

test('Maturity & Readiness handles RI-PA20 scenarios accurately across data depth states', () => {
  const empty = emptyRawDataset();
  const emptyKpis = computeDeterministicKPIs(empty, {
    analysis_scope: 'full',
    selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
    time_period: 'All Time',
    filters: {}
  });
  const emptyMat = evaluateDataMaturityAndReadiness(empty, emptyKpis, {
    analysis_scope: 'full',
    selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
    time_period: 'All Time',
    filters: {}
  });
  assert.equal(emptyMat.overall_maturity_level, 'Initial');
  assert.equal(emptyMat.recommended_execution_status, 'insufficient_data');
  assert.equal(emptyMat.domain_readiness.pipeline.readiness_status, 'insufficient_data');

  // Direct-Created pipeline only -> Pipeline has data, Cross-Engine & Qualification remain insufficient_data
  const directOnly = emptyRawDataset();
  directOnly.pipelineOpportunities = [
    {
      pipeline_id: 'PIPE_DIRECT_1',
      opportunity_name: 'Direct Op 1',
      customer_name: 'Cust A',
      pipeline_stage: 'Qualification',
      lifecycle_status: 'ACTIVE',
      deal_value: 50000,
      currency: 'USD',
      source: 'Created',
      created_at: '2026-10-01T00:00:00Z'
    }
  ];
  directOnly.pipelineAssessments = [
    {
      assessment_id: 'da-1',
      pipeline_id: 'PIPE_DIRECT_1',
      assessment_status: 'COMPLETED',
      risk_adjusted_winability: 60,
      created_at: '2026-10-02T00:00:00Z'
    }
  ];
  const directKpis = computeDeterministicKPIs(directOnly, {
    analysis_scope: 'full',
    selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
    time_period: 'All Time',
    filters: {}
  });
  const directMat = evaluateDataMaturityAndReadiness(directOnly, directKpis, {
    analysis_scope: 'full',
    selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
    time_period: 'All Time',
    filters: {}
  });
  assert.equal(directMat.domain_readiness.pipeline.readiness_status, 'ready_with_limitations');
  assert.equal(directMat.domain_readiness.cross_engine.readiness_status, 'insufficient_data');
  assert.equal(directMat.domain_readiness.qualification.readiness_status, 'insufficient_data');
  assert.equal(directMat.recommended_execution_status, 'partially_completed');

  // Rich cross-engine dataset produces higher maturity & active insights readiness
  const rich = createRichDataset();
  const richKpis = computeDeterministicKPIs(rich, {
    analysis_scope: 'full',
    selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
    time_period: 'All Time',
    filters: {}
  });
  const richMat = evaluateDataMaturityAndReadiness(rich, richKpis, {
    analysis_scope: 'full',
    selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
    time_period: 'All Time',
    filters: {}
  });
  assert.ok(richMat.overall_maturity_score >= 45);
  assert.equal(richMat.recommended_execution_status, 'completed');
  assert.ok(
    richMat.sample_representativeness.representativeness_warnings.some((w) =>
      w.toLowerCase().includes('small closed')
    )
  );
});

test('Validation guard strips fabricated evidence IDs and assessRunCompatibility detects methodology mismatches', () => {
  const raw = createRichDataset();
  const registry = buildEvidenceRegistry(raw);
  const validId = registry[0].evidence_id;

  const {
    sanitizedInsights,
    validationReport
  } = validateRunOutputGrounding({
    maturity: evaluateDataMaturityAndReadiness(
      raw,
      computeDeterministicKPIs(raw, {
        analysis_scope: 'full',
        selected_domains: ['pipeline'],
        time_period: 'All Time',
        filters: {}
      }),
      {
        analysis_scope: 'full',
        selected_domains: ['pipeline'],
        time_period: 'All Time',
        filters: {}
      }
    ),
    insights: [
      {
        insight_uid: 'ins-1',
        insight_code: 'RI-PIPE-1',
        domain: 'pipeline',
        insight_category: 'Risk',
        title: 'Procurement bottleneck',
        summary: 'Summary',
        why_this_matters: 'Matters',
        business_impact: 'Impact',
        supporting_findings: [],
        possible_explanations: [],
        counter_evidence: [],
        data_limitations: [],
        evidence_ids: [validId, 'FABRICATED_ID_999'],
        affected_records: [],
        confidence: 'Moderate',
        support_level: 'mixed',
        maturity_context: 'Established'
      }
    ],
    recommendations: [],
    evidence_registry: registry
  });

  assert.equal(validationReport.validation_status, 'passed_with_warnings');
  assert.deepEqual(sanitizedInsights[0].evidence_ids, [validId]);
  assert.deepEqual(validationReport.stripped_invalid_evidence_ids, ['FABRICATED_ID_999']);

  const runA = {
    analysis_scope: 'full' as const,
    selected_domains: ['pipeline' as const],
    filters: {},
    prompt_architecture_version: 'RI_PA_2.0',
    reasoning_strategy_version: 'RI_RS_2.0'
  };
  const runB = {
    ...runA,
    prompt_architecture_version: 'RI_PA_1.0'
  };
  const compat = assessRunCompatibility(runA, runB);
  assert.equal(compat.status, 'Incompatible');
  assert.ok(compat.notes.length > 0);
});

// ============================================================================
// 2. EDGE FUNCTION AUTH, LIFECYCLE & STRICT ISOLATION TESTS
// ============================================================================

test('revenue-intelligence Edge Function rejects unauthenticated (401), guest/spoofed (403), and cross-user Super Admin access (403)', async () => {
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const guestUser = '33333333-3333-4333-8333-333333333333';

  const jwtA = 'hdr.payload.tokenA';
  const jwtB = 'hdr.payload.tokenB';
  const jwtGuest = 'hdr.payload.tokenGuest';

  const harness = createEdgeHarness({
    authUsers: {
      [jwtA]: { id: userA, email: 'a@example.com' },
      [jwtB]: { id: userB, email: 'b@example.com' },
      [jwtGuest]: { id: guestUser, email: 'guest@example.com' }
    },
    db: {
      profiles: [
        { id: userA, role: 'super_paid_user' },
        { id: userB, role: 'super_admin' },
        { id: guestUser, role: 'guest' }
      ],
      ri_analysis_runs: [
        {
          id: 'run-uuid-a',
          analysis_id: 'RI_RUN_USER_A',
          created_by: userA,
          analysis_title: 'User A Confidential',
          analysis_scope: 'full',
          selected_domains: ['pipeline'],
          time_period: 'All Time',
          filters: {},
          execution_status: 'completed',
          overall_maturity_score: 70,
          overall_maturity_level: 'Established',
          is_saved: true,
          generated_at: '2026-10-01T00:00:00Z',
          saved_at: '2026-10-01T00:01:00Z'
        }
      ],
      ri_recommendations: [
        {
          recommendation_uid: 'RI_RUN_USER_A_REC_1',
          analysis_id: 'RI_RUN_USER_A',
          created_by: userA,
          title: 'Private Rec',
          recommendation_text: 'Text',
          original_recommendation_text: 'Text',
          target_domain: 'Pipeline Assessment',
          priority: 'High',
          decision_status: 'Proposed'
        }
      ],
      ri_actions: [
        {
          action_uid: 'RI_ACT_A',
          analysis_id: 'RI_RUN_USER_A',
          created_by: userA,
          title: 'Private Action',
          target_domain: 'Pipeline Assessment',
          owner: 'AE',
          priority: 'High',
          status: 'Not Started',
          status_history: []
        }
      ]
    }
  });

  // 401 on missing token & anon-key
  assert.equal((await harness.invoke({ action: 'evaluate_readiness' })).status, 401);
  assert.equal(
    (await harness.invoke({ action: 'evaluate_readiness' }, { Authorization: 'Bearer test-anon-key' })).status,
    401
  );

  // 403 on guest user
  assert.equal(
    (await harness.invoke({ action: 'evaluate_readiness' }, { Authorization: `Bearer ${jwtGuest}` })).status,
    403
  );

  // 403 when client attempts user_id spoofing
  assert.equal(
    (
      await harness.invoke(
        { action: 'evaluate_readiness', user_id: userA },
        { Authorization: `Bearer ${jwtB}` }
      )
    ).status,
    403
  );

  // 403 even when User B has role === 'super_admin'
  assert.equal(
    (
      await harness.invoke(
        { action: 'get_analysis_detail', analysis_id: 'RI_RUN_USER_A' },
        { Authorization: `Bearer ${jwtB}` }
      )
    ).status,
    403
  );
  assert.equal(
    (
      await harness.invoke(
        { action: 'delete_analysis', analysis_id: 'RI_RUN_USER_A' },
        { Authorization: `Bearer ${jwtB}` }
      )
    ).status,
    403
  );
  assert.equal(
    (
      await harness.invoke(
        {
          action: 'update_recommendation',
          recommendation_uid: 'RI_RUN_USER_A_REC_1',
          decision_status: 'Accepted'
        },
        { Authorization: `Bearer ${jwtB}` }
      )
    ).status,
    403
  );
  assert.equal(
    (
      await harness.invoke(
        {
          action: 'update_action',
          action_uid: 'RI_ACT_A',
          status: 'Completed'
        },
        { Authorization: `Bearer ${jwtB}` }
      )
    ).status,
    403
  );
  assert.equal(
    (
      await harness.invoke(
        {
          action: 'record_action_outcome',
          action_uid: 'RI_ACT_A',
          outcome_classification: 'Positive',
          observed_result: 'Tamper'
        },
        { Authorization: `Bearer ${jwtB}` }
      )
    ).status,
    403
  );

  // Verify User A's records remain completely untouched
  assert.equal(harness.db.ri_analysis_runs.length, 1);
  assert.equal(harness.db.ri_recommendations[0].decision_status, 'Proposed');
});

test('revenue-intelligence Edge Function full lifecycle: readiness, preview run, manual save, action feedback, and intentional delete', async () => {
  const userA = '11111111-1111-4111-8111-111111111111';
  const jwtA = 'hdr.payload.tokenA';
  const rich = createRichDataset();

  const geminiMockResponse = JSON.stringify({
    executive_summary: {
      headline: 'Late-stage legal redlines compress winability while Financial Services leads MQL conversion',
      summary: 'Pipeline analysis identifies procurement friction in PIPE-100 while Financial Services accounts show stronger upstream velocity.',
      strongest_signal: 'Financial Services MQL-to-SQL handoff reaches 86 score.',
      primary_bottleneck: 'Legal redline backlog on PIPE-100 creates critical risk.',
      highest_leverage_focus: 'Standardize early security/legal pre-review before Negotiation stage.',
      maturity_caveat: 'Closed cohort holds only 2 deals; directional inference only.'
    },
    maturity_interpretation: {
      overall_assessment: 'Developing cross-engine dataset with active GTMOS, MQL/SQL/OQ, and PADF signals.',
      what_data_supports_now: ['GTMOS coverage & open pipeline bottleneck detection'],
      what_data_cannot_support_yet: ['Statistically stable closed win/loss modeling (<5 closed deals)'],
      highest_value_data_improvements: ['Capture additional closed outcomes with closure reasons']
    },
    domain_summaries: {
      strategic: '1 completed GTMOS strategy at 84% readiness.',
      qualification: 'Financial Services leads qualified MQL cohort.',
      pipeline: 'PIPE-100 carries 1 critical Procurement risk.',
      outcomes: '1 EUR Won vs 1 USD Direct-Created Lost.',
      cross_engine: 'Full-chain lineage verified on Derived cohort.'
    },
    insights: [
      {
        insight_code: 'RI-PIPE-01',
        domain: 'pipeline',
        insight_category: 'Risk',
        title: 'Procurement redlines threaten Negotiation velocity on Acme Enterprise Rollout',
        summary: 'PIPE-100 carries an open Critical Procurement risk alongside overdue execution actions.',
        why_this_matters: 'Unresolved legal redlines delay signature beyond quarter boundaries.',
        business_impact: 'USD 200,000 open pipeline exposed.',
        supporting_findings: ['PIPE-100 is at Negotiation stage with risk-adjusted winability at 70%.'],
        possible_explanations: [
          {
            hypothesis: 'Legal engagement started too late in Negotiation.',
            supporting_signals: ['Critical Procurement risk open'],
            counter_signals: ['CFO ROI memo already confirmed'],
            confidence: 'Moderate'
          }
        ],
        counter_evidence: ['Customer confirmed commercial value via CFO memo.'],
        data_limitations: ['Single active Negotiation deal in sample.'],
        evidence_ids: ['EVID_PIPE_REC_PIPE-100', 'HALLUCINATED_ID_123'],
        confidence: 'Moderate',
        support_level: 'mixed',
        maturity_context: 'Developing'
      }
    ],
    recommendations: [
      {
        recommendation_code: 'RI-REC-01',
        title: 'Require Legal Pre-Screen Gate Before Negotiation',
        recommendation_text: 'Mandate security & MSA redline initiation during Solutioning prior to Negotiation exit.',
        target_domain: 'Pipeline Assessment',
        priority: 'Critical',
        rationale: 'Prevents late-stage procurement stalls observed on PIPE-100.',
        expected_impact: 'Compresses late-stage cycle variance.',
        evidence_ids: ['EVID_PIPE_REC_PIPE-100']
      }
    ],
    methodology_notes: ['Cross-engine deterministic KPIs verified before synthesis.'],
    data_limitations: ['Small closed sample size (2 closed deals).'],
    follow_up_questions: ['Should security pre-review trigger automatically at OQ promotion?']
  });

  const harness = createEdgeHarness({
    authUsers: {
      [jwtA]: { id: userA, email: 'a@example.com' }
    },
    db: {
      profiles: [{ id: userA, role: 'super_paid_user' }],
      revos_gtmos_strategies: rich.gtmosStrategies.map((x) => ({ ...x, creator_id: userA })),
      mql_leads: rich.mqlLeads.map((x) => ({ ...x, created_by: userA })),
      mql_qualification_results: rich.mqlQualResults.map((x) => ({ ...x, created_by: userA })),
      mql_evidence_assessments: rich.mqlEvidence.map((x) => ({ ...x, created_by: userA })),
      mql_sql_promotions: rich.mqlSqlPromotions.map((x) => ({ ...x, created_by: userA })),
      opportunities: rich.sqlOpportunities.map((x) => ({ ...x, created_by: userA })),
      sql_assessments: rich.sqlAssessments.map((x) => ({ ...x, created_by: userA })),
      sql_evidence_records: rich.sqlEvidence.map((x) => ({ ...x, created_by: userA })),
      opportunity_qualification_sessions: rich.oqSessions.map((x) => ({ ...x, created_by: userA })),
      opportunity_qualification_results: rich.oqResults.map((x) => ({ ...x, created_by: userA })),
      opportunity_qualification_evidence: rich.oqEvidence.map((x) => ({ ...x, created_by: userA })),
      pipeline_opportunities: rich.pipelineOpportunities.map((x) => ({ ...x, created_by: userA })),
      pipeline_assessments: rich.pipelineAssessments.map((x) => ({ ...x, created_by: userA })),
      pipeline_padf_results: rich.pipelinePadfResults.map((x) => ({ ...x, created_by: userA })),
      pipeline_risks: rich.pipelineRisks.map((x) => ({ ...x, created_by: userA })),
      pipeline_actions: rich.pipelineActions.map((x) => ({ ...x, created_by: userA })),
      pipeline_evidence: rich.pipelineEvidence.map((x) => ({ ...x, created_by: userA })),
      pipeline_assessment_snapshots: rich.pipelineSnapshots.map((x) => ({ ...x, created_by: userA }))
    },
    geminiResponses: [geminiMockResponse]
  });

  // Step 1: Run Analysis -> generates preview WITHOUT persisting in DB (`is_saved: false`)
  const runRes = await harness.invoke(
    {
      action: 'run_analysis',
      config: {
        analysis_title: 'Q4 Cross-Engine Check',
        analysis_scope: 'full',
        selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
        time_period: 'All Time',
        filters: {}
      }
    },
    { Authorization: `Bearer ${jwtA}` }
  );

  assert.equal(runRes.status, 200);
  assert.equal(harness.geminiCalls.length, 1);
  assert.equal(harness.geminiCalls[0].model, 'gemini-3.1-flash-lite');
  assert.equal(runRes.json.run.is_saved, false);
  assert.equal(harness.db.ri_analysis_runs.length, 0);
  // Stripped hallucinated ID while preserving valid evidence ID
  assert.deepEqual(runRes.json.run.insights[0].evidence_ids, ['EVID_PIPE_REC_PIPE-100']);
  assert.equal(runRes.json.run.validation_report.validation_status, 'passed_with_warnings');

  // Step 2: Manual Save Insights -> persists run, maturity snapshot, insights, recommendations
  const saveRes = await harness.invoke(
    { action: 'save_analysis', run: runRes.json.run },
    { Authorization: `Bearer ${jwtA}` }
  );
  assert.equal(saveRes.status, 200);
  assert.equal(saveRes.json.run.is_saved, true);
  assert.equal(harness.db.ri_analysis_runs.length, 1);
  assert.equal(harness.db.ri_data_maturity_snapshots.length, 1);
  assert.equal(harness.db.ri_insights.length, 1);
  assert.equal(harness.db.ri_recommendations.length, 1);

  const savedAnalysisId = saveRes.json.run.analysis_id;
  const savedInsightUid = saveRes.json.run.insights[0].insight_uid;
  const savedRecUid = saveRes.json.run.recommendations[0].recommendation_uid;

  // Step 3: Modify recommendation (preserves AI original text) + Feedback + Action + Outcome
  const modRecRes = await harness.invoke(
    {
      action: 'update_recommendation',
      recommendation_uid: savedRecUid,
      decision_status: 'Modified',
      modified_text: 'Require legal pre-screen before Negotiation Stage Gate.'
    },
    { Authorization: `Bearer ${jwtA}` }
  );
  assert.equal(modRecRes.status, 200);
  assert.equal(modRecRes.json.recommendation.decision_status, 'Modified');
  assert.ok(modRecRes.json.recommendation.original_recommendation_text.includes('Solutioning'));

  const fbRes = await harness.invoke(
    {
      action: 'submit_feedback',
      insight_uid: savedInsightUid,
      analysis_id: savedAnalysisId,
      feedback_type: 'Useful',
      comment: 'Confirmed with Deal Desk'
    },
    { Authorization: `Bearer ${jwtA}` }
  );
  assert.equal(fbRes.status, 200);
  assert.equal(fbRes.json.feedback.feedback_type, 'Useful');

  const actCreateRes = await harness.invoke(
    {
      action: 'create_action',
      analysis_id: savedAnalysisId,
      recommendation_uid: savedRecUid,
      title: 'Implement Legal Pre-Screen Checklist',
      target_domain: 'Pipeline Assessment',
      owner: 'Deal Desk Lead',
      priority: 'Critical'
    },
    { Authorization: `Bearer ${jwtA}` }
  );
  assert.equal(actCreateRes.status, 200);
  const actionUid = actCreateRes.json.action.action_uid;

  const outcomeRes = await harness.invoke(
    {
      action: 'record_action_outcome',
      action_uid: actionUid,
      outcome_classification: 'Positive',
      observed_result: 'Legal review time reduced by 9 days on next 2 deals.'
    },
    { Authorization: `Bearer ${jwtA}` }
  );
  assert.equal(outcomeRes.status, 200);

  // Step 4: Saved run remains listed until intentionally deleted
  const listRes = await harness.invoke(
    { action: 'list_saved_analyses' },
    { Authorization: `Bearer ${jwtA}` }
  );
  assert.equal(listRes.status, 200);
  assert.equal(listRes.json.analyses.length, 1);

  const delRes = await harness.invoke(
    { action: 'delete_analysis', analysis_id: savedAnalysisId },
    { Authorization: `Bearer ${jwtA}` }
  );
  assert.equal(delRes.status, 200);
  assert.equal(harness.db.ri_analysis_runs.length, 0);
  assert.equal(harness.db.ri_insights.length, 0);
  assert.equal(harness.db.ri_recommendations.length, 0);
});

// ============================================================================
// 3. BROWSER CACHE ISOLATION TESTS
// ============================================================================

test('Revenue Intelligence browser cache isolates previews by userId and clears cleanly on sign-out/switch', () => {
  const prevWindow = (globalThis as any).window;
  const storage = makeMemoryLocalStorage();
  (globalThis as any).window = { localStorage: storage };

  try {
    writeRevenueIntelligenceScopedState('unsaved_preview_run_v2', { analysis_id: 'A_PREVIEW' }, 'user-a');
    writeRevenueIntelligenceScopedState('unsaved_preview_run_v2', { analysis_id: 'B_PREVIEW' }, 'user-b');

    assert.equal(
      readRevenueIntelligenceScopedState<{ analysis_id: string }>('unsaved_preview_run_v2', 'user-a')?.analysis_id,
      'A_PREVIEW'
    );
    assert.equal(
      readRevenueIntelligenceScopedState<{ analysis_id: string }>('unsaved_preview_run_v2', 'user-b')?.analysis_id,
      'B_PREVIEW'
    );

    // Switching active user triggers clearAllRevOSWorkspaceCaches(), wiping stale previews cleanly
    setActiveRevOSUserId('user-a');
    writeRevenueIntelligenceScopedState('unsaved_preview_run_v2', { analysis_id: 'A_ACTIVE' }, 'user-a');
    setActiveRevOSUserId('user-b');
    assert.equal(
      readRevenueIntelligenceScopedState('unsaved_preview_run_v2', 'user-a'),
      null
    );

    clearAllRevOSWorkspaceCaches();
    assert.equal(storage.length, 0);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = prevWindow;
    }
  }
});

// ============================================================================
// 4. CANONICAL PIPELINE CANVAS & LEAD CANVAS PARITY TESTS
// ============================================================================

test('Canonical Pipeline Canvas & Lead Canvas telemetry excludes synthetic/unready rows, honors promoted form values, and matches exact MQL->SQL conversion rates', async () => {
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const jwtA = 'hdr.payload.tokenA';

  const raw = emptyRawDataset();
  raw.mqlLeads = [
    // Lead 1: Handover to Sales + SQL promoted + Opp promoted (Cohort 2 without pipeline_opportunities row yet)
    { id: 'lead-1', company_name: 'Alpha Corp', lead_industry: 'FinTech', status: 'Opportunity', is_opportunity: true, created_at: '2026-10-01T00:00:00Z' },
    // Lead 2: Handover to Sales + SQL stage only
    { id: 'lead-2', company_name: 'Beta Inc', lead_industry: 'Healthcare', status: 'SQL', created_at: '2026-10-02T00:00:00Z' },
    // Lead 3: Handover to Sales (MQL column only)
    { id: 'lead-3', company_name: 'Gamma LLC', lead_industry: 'Retail', status: 'Qualified', created_at: '2026-10-03T00:00:00Z' },
    // Lead 4: Soft-deleted lead (must be completely excluded)
    { id: 'lead-del', company_name: 'Deleted Co', lead_industry: 'Retail', status: 'SQL', created_at: '2026-10-04T00:00:00Z' }
  ];
  raw.mqlQualResults = [
    { lead_id: 'lead-1', qualification_score: 88, qualification_status: 'HANDOVER_READY', recommendations: { handover_ticket: { id: 'ht-1' } }, created_at: '2026-10-01T01:00:00Z' },
    { lead_id: 'lead-2', qualification_score: 82, qualification_status: 'HANDOVER_READY', recommendations: { handover_ticket: { id: 'ht-2' } }, created_at: '2026-10-02T01:00:00Z' },
    { lead_id: 'lead-3', qualification_score: 77, qualification_status: 'HANDOVER_READY', created_at: '2026-10-03T01:00:00Z' },
    { lead_id: 'lead-del', qualification_score: 90, qualification_status: 'HANDOVER_READY', created_at: '2026-10-04T01:00:00Z' }
  ];
  raw.mqlSqlPromotions = [
    { source_lead_id: 'lead-1', target_opportunity_id: 'opp-1' },
    { source_lead_id: 'lead-2', target_opportunity_id: 'opp-2' }
  ];
  raw.sqlOppPromotions = [
    { lead_id: 'lead-1', opportunity_id: 'opp-1' }
  ];
  raw.sqlOpportunities = [
    { id: 'opp-1', company_name: 'Alpha Corp', opportunity_name: 'Alpha Cloud', source_lead_id: 'lead-1', industry: 'FinTech', revenue_motion: 'Digital Solution Selling', expected_revenue: 120000, created_at: '2026-10-05T00:00:00Z' },
    { id: 'opp-2', company_name: 'Beta Inc', opportunity_name: 'Beta Health', source_lead_id: 'lead-2', industry: 'Healthcare', revenue_motion: 'Mid-Market', expected_revenue: 80000, created_at: '2026-10-06T00:00:00Z' },
    // Orphan/non-SQL opportunity (must NOT appear in "SQL / OQ by Revenue Motion")
    { id: 'opp-orphan-mql3', company_name: 'Gamma Ltd', opportunity_name: 'Gamma MQL Only', source_lead_id: 'lead-3', industry: 'Tech', revenue_motion: 'Orphan Motion', expected_revenue: 50000, created_at: '2026-10-06T00:00:00Z' }
  ];
  raw.opportunityFormRecords = [
    { opportunity_id: 'opp-1', estimated_revenue: 350000, opportunity_name: 'Alpha Cloud Expansion', pipeline_stage: 'Proposal', revenue_motion: 'Enterprise Strategic Selling' }
  ];
  raw.sqlAssessments = [
    { id: 'sa-1', opportunity_id: 'opp-1', overall_sql_score: 85, qualification_outcome: 'QUALIFIED', created_at: '2026-10-05T02:00:00Z' },
    // Orphan SQL assessment on MQL-only lead (must NOT inflate sql_assessed_count)
    { id: 'sa-orphan', opportunity_id: 'opp-orphan-mql3', overall_sql_score: 90, qualification_outcome: 'QUALIFIED', created_at: '2026-10-05T03:00:00Z' }
  ];
  raw.oqSessions = [
    { id: 'oq-s2', opportunity_id: 'opp-2', qualification_status: 'QUALIFIED', overall_score: 78, created_at: '2026-10-06T03:00:00Z' }
  ];
  raw.pipelineOpportunities = [
    // Ready Direct-Created active deal
    {
      pipeline_id: 'PIPE_DIRECT_READY',
      opportunity_name: 'Direct Deal Ready',
      customer_name: 'Delta Co',
      pipeline_stage: 'Negotiation',
      lifecycle_status: 'ACTIVE',
      deal_value: 150000,
      currency: 'USD',
      source: 'Created',
      source_system: 'RevOS_Pipeline_Direct_Creation',
      created_at: '2026-10-07T00:00:00Z'
    },
    // Unready Direct-Created draft (NOT_GENERATED -> must NOT appear on Canvas)
    {
      pipeline_id: 'PIPE_DIRECT_DRAFT',
      opportunity_name: 'Unready Draft',
      customer_name: 'Draft Co',
      pipeline_stage: 'Qualification',
      lifecycle_status: 'ACTIVE',
      deal_value: 999999,
      currency: 'USD',
      source: 'Created',
      source_system: 'RevOS_Pipeline_Direct_Creation',
      created_at: '2026-10-08T00:00:00Z'
    },
    // Synthetic shadow mirror row (must be excluded)
    {
      pipeline_id: 'PIPE_PIPEDIRE_SHADOW',
      opportunity_id: 'PIPE_DIRECT_READY',
      customer_name: 'Enterprise Customer',
      opportunity_name: 'Enterprise Customer Opportunity',
      source_system: 'RevOS_Opportunity_Qualification',
      pipeline_stage: 'Qualification',
      lifecycle_status: 'ACTIVE',
      deal_value: 888888,
      currency: 'USD',
      created_at: '2026-10-08T00:00:00Z'
    },
    // Unpromoted Initial Pipeline orphan row (no opp column promotion, stage Qualification -> must be excluded)
    {
      pipeline_id: 'PIPE_UNPROMOTED',
      opportunity_id: 'opp-2',
      lead_id: 'lead-2',
      customer_name: 'Beta Inc',
      opportunity_name: 'Beta Health',
      source: 'Inherited',
      pipeline_stage: 'Qualification',
      lifecycle_status: 'ACTIVE',
      deal_value: 80000,
      currency: 'USD',
      created_at: '2026-10-08T00:00:00Z'
    }
  ];
  raw.pipelineHandoverDetails = [
    { pipeline_id: 'PIPE_DIRECT_READY', summary_status: 'READY' },
    { pipeline_id: 'PIPE_DIRECT_DRAFT', summary_status: 'NOT_GENERATED' }
  ];
  raw.clientContext = {
    deleted_lead_ids: ['lead-del'],
    isolated_pipeline_card_edits: {
      PIPE_DIRECT_READY: { estimated_value: 200000 }
    }
  };

  const kpis = computeDeterministicKPIs(raw, {
    analysis_scope: 'full',
    selected_domains: ['strategic', 'qualification', 'pipeline', 'outcomes', 'cross_engine'],
    time_period: 'All Time',
    filters: {}
  });

  // Lead Canvas Parity: 3 active leads (lead-del excluded), 3 in MQL Col, 2 in SQL Col, 1 in Opp Col
  assert.equal(kpis.qualification.total_leads, 3);
  assert.equal(kpis.qualification.mql_handover_count, 3);
  assert.equal(kpis.qualification.sql_stage_count, 2);
  assert.equal(kpis.qualification.sql_assessed_count, 1);
  assert.equal(kpis.qualification.opportunity_column_count, 1);
  assert.equal(kpis.qualification.mql_to_sql_rate_pct, 67); // Math.round((2 / 3) * 100)
  assert.equal(kpis.qualification.sql_to_opp_rate_pct, 50); // Math.round((1 / 2) * 100)

  // SQL / OQ by Revenue Motion must strictly match Lead Canvas SQL column (2 items: opp-1 Enterprise Strategic Selling + opp-2 Mid-Market; opp-orphan-mql3 excluded)
  assert.deepEqual(kpis.qualification.by_revenue_motion, [
    { label: 'Enterprise Strategic Selling', opps: 1, qualified: 1, promoted: 1 },
    { label: 'Mid-Market', opps: 1, qualified: 1, promoted: 0 }
  ]);
  assert.equal(kpis.qualification.oq_assessed_count, 1);
  assert.equal(kpis.qualification.oq_qualified_count, 1);
  assert.equal(kpis.qualification.oq_promoted_count, 1);

  // Pipeline Canvas Parity: ONLY opp-1 (Derived / Inherited, $350k from opportunity_form_records) + PIPE_DIRECT_READY (Created, $200k isolated edit)
  assert.equal(kpis.pipeline.total_opportunities, 2);
  assert.equal(kpis.pipeline.active_opportunities, 2);
  assert.equal(kpis.pipeline.derived_count, 1);
  assert.equal(kpis.pipeline.direct_created_count, 1);
  assert.equal(kpis.pipeline.active_derived_count, 1);
  assert.equal(kpis.pipeline.active_direct_count, 1);
  assert.equal(kpis.pipeline.currency_totals[0].open_value, 550000);

  // Verify Edge Function parity + security: passing foreign lead/opp IDs in client_context cannot leak user B data
  const harness = createEdgeHarness({
    authUsers: {
      [jwtA]: { id: userA, email: 'a@example.com' }
    },
    db: {
      profiles: [{ id: userA, role: 'super_paid_user' }],
      mql_leads: [
        ...raw.mqlLeads.map((x) => ({ ...x, created_by: userA })),
        { id: 'foreign-lead-b', company_name: 'Secret B', status: 'Opportunity', is_opportunity: true, created_by: userB }
      ],
      mql_qualification_results: raw.mqlQualResults.map((x) => ({ ...x, created_by: userA })),
      mql_sql_promotions: raw.mqlSqlPromotions.map((x) => ({ ...x, created_by: userA })),
      sql_opportunity_promotions: raw.sqlOppPromotions.map((x) => ({ ...x, created_by: userA })),
      opportunities: raw.sqlOpportunities.map((x) => ({ ...x, created_by: userA })),
      opportunity_form_records: raw.opportunityFormRecords!.map((x) => ({ ...x, created_by: userA })),
      sql_assessments: raw.sqlAssessments.map((x) => ({ ...x, created_by: userA })),
      opportunity_qualification_sessions: raw.oqSessions.map((x) => ({ ...x, created_by: userA })),
      pipeline_opportunities: [
        ...raw.pipelineOpportunities.map((x) => ({ ...x, created_by: userA })),
        { pipeline_id: 'PIPE_FOREIGN_B', customer_name: 'Secret B', deal_value: 5000000, currency: 'USD', pipeline_stage: 'Negotiation', lifecycle_status: 'ACTIVE', created_by: userB }
      ],
      pipeline_opportunity_handover_details: raw.pipelineHandoverDetails!.map((x) => ({ ...x, created_by: userA }))
    }
  });

  const edgeRes = await harness.invoke(
    {
      action: 'evaluate_readiness',
      config: { time_period: 'All Time', filters: {} },
      client_context: {
        ...raw.clientContext,
        scoped_sql_opp_promoted_lead_ids: ['foreign-lead-b'],
        isolated_pipeline_card_edits: {
          ...raw.clientContext.isolated_pipeline_card_edits,
          PIPE_FOREIGN_B: { estimated_value: 9999999 }
        }
      }
    },
    { Authorization: `Bearer ${jwtA}` }
  );

  assert.equal(edgeRes.status, 200);
  assert.equal(edgeRes.json.kpis.pipeline.total_opportunities, 2);
  assert.equal(edgeRes.json.kpis.pipeline.currency_totals[0].open_value, 550000);
  assert.equal(edgeRes.json.kpis.qualification.total_leads, 3);
  assert.equal(edgeRes.json.kpis.qualification.sql_stage_count, 2);
  assert.equal(edgeRes.json.kpis.qualification.sql_assessed_count, 1);
  assert.equal(edgeRes.json.kpis.qualification.mql_to_sql_rate_pct, 67);
  assert.deepEqual(edgeRes.json.kpis.qualification.by_revenue_motion, [
    { label: 'Enterprise Strategic Selling', opps: 1, qualified: 1, promoted: 1 },
    { label: 'Mid-Market', opps: 1, qualified: 1, promoted: 0 }
  ]);
});

test('GTMOS Nine-Pillar Architectural Coverage aligns strictly with the 9 GTMOS commercial pillars across client and Edge Function', async () => {
  const raw = emptyRawDataset();
  raw.gtmosStrategies = [
    {
      id: 'gtm-9p-1',
      title: 'Strategy Alpha',
      market_segment: 'Enterprise',
      raw_input: {
        currentStep: 12,
        gtmStrategyDraft: {
          pillar_1_market_segmentation: ['1', '2', '3', '4'], // 4/4 -> 80% + 20% canvas = 100%
          pillar_2_icp: ['1', '2', '3'], // 3/6 -> 40% + 0% canvas = 40%
          pillar_3_buyer_personas: ['1', '2', '3', '4', '5', '6'], // 6/6 -> 80%
          pillar_4_value_proposition: ['1', '2', '3', '4', '5'], // 5/5 -> 80%
          pillar_5_messaging_positioning: [], // 0%
          pillar_6_sales_channel: ['1', '2', '3', '4', '5'], // 5/5 -> 80%
          pillar_7_marketing_demand: ['1', '2', '3', '4', '5'], // 5/5 -> 80%
          pillar_8_enablement_execution: ['1', '2', '3', '4', '5', '6', '7'], // 7/7 -> 80%
          pillar_9_metrics_feedback: ['1', '2', '3', '4', '5', '6'] // 6/6 -> 80% + 20% canvas = 100%
        },
        gtmCanvas: {
          pillar_1_market_segmentation: 'Canvas summary 1',
          pillar_9_metrics_feedback: 'Canvas summary 9'
        }
      },
      structured_intelligence: { readinessScore: 78 },
      created_at: '2026-10-01T00:00:00Z'
    }
  ];

  const kpis = computeDeterministicKPIs(raw, {
    analysis_scope: 'full',
    selected_domains: ['strategic'],
    time_period: 'All Time',
    filters: {}
  });

  assert.deepEqual(
    kpis.strategic.pillar_scores.map((p) => ({ id: p.pillar_id, name: p.pillar_name, pct: p.avg_completion_pct })),
    [
      { id: 'pillar_1_market_segmentation', name: 'Pillar 1: Market Segmentation', pct: 100 },
      { id: 'pillar_2_icp', name: 'Pillar 2: Ideal Customer Profile (ICP)', pct: 40 },
      { id: 'pillar_3_buyer_personas', name: 'Pillar 3: Buyer Personas', pct: 80 },
      { id: 'pillar_4_value_proposition', name: 'Pillar 4: Value Proposition', pct: 80 },
      { id: 'pillar_5_messaging_positioning', name: 'Pillar 5: Messaging & Positioning', pct: 0 },
      { id: 'pillar_6_sales_channel', name: 'Pillar 6: Sales & Channel Strategy', pct: 80 },
      { id: 'pillar_7_marketing_demand', name: 'Pillar 7: Marketing & Demand Gen', pct: 80 },
      { id: 'pillar_8_enablement_execution', name: 'Pillar 8: Enablement & Execution', pct: 80 },
      { id: 'pillar_9_metrics_feedback', name: 'Pillar 9: Metrics & Feedback Loop', pct: 100 }
    ]
  );
  assert.equal(kpis.strategic.pillar_coverage_pct, 71); // Math.round((100+40+80+80+0+80+80+80+100)/9)

  const jwtA = 'hdr.payload.token9pUser';
  const userA = 'user-9p-a';
  const harness = createEdgeHarness({
    authUsers: {
      [jwtA]: { id: userA, email: '9p@example.com' }
    },
    db: {
      profiles: [{ id: userA, role: 'super_paid_user' }],
      revos_gtmos_strategies: raw.gtmosStrategies.map((s) => ({ ...s, creator_id: userA }))
    }
  });

  const edgeRes = await harness.invoke(
    {
      action: 'evaluate_readiness',
      config: { time_period: 'All Time', filters: {} }
    },
    { Authorization: `Bearer ${jwtA}` }
  );

  assert.equal(edgeRes.status, 200);
  assert.deepEqual(edgeRes.json.kpis.strategic.pillar_scores, kpis.strategic.pillar_scores);
  assert.equal(edgeRes.json.kpis.strategic.pillar_coverage_pct, 71);
});

