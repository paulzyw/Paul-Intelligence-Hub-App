import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import {
  ENGINE_DISPLAY_LABELS,
  TRACKED_REVOS_ENGINES,
  createEmptyGeminiUsageSnapshot,
  formatAiCreditCount,
  formatCompactTokenCount,
  getCurrentGoogleAiStudioDayStart,
  getGoogleResetTimeInfo,
  getMonthlyAiCreditResetInfo,
  getNextGoogleAiStudioResetInstant,
  getPtCalendarDateString,
  isRevOSAccountActive,
  isWithinExpirationDate
} from '../src/apps/revos/dashboard/services/geminiUsageService';
import {
  dismissGeminiQuotaNotice,
  formatQuotaNoticeDetails,
  getActiveGeminiQuotaNotice,
  installGeminiQuotaInterceptor,
  parseEdgeQuotaBlockPayload,
  subscribeGeminiQuotaNotice
} from '../src/apps/revos/services/geminiQuotaNotice';
import { getRevOSRoleDisplayLabel } from '../src/lib/roleLabels';
import {
  buildPortfolioIntelligenceContext,
  REVENUE_INTELLIGENCE_DATA_PREP_VERSION
} from '../src/apps/revos/pipeline/services/revenueIntelligenceService';

type Row = Record<string, any>;

function createEdgeMeteringHarness(
  edgeFileRelPath: string,
  options: {
    db?: Record<string, Row[]>;
    authUsers?: Record<string, { id: string; email: string }>;
    geminiImpl?: (params: any) => Promise<any>;
    env?: Record<string, string>;
  } = {}
) {
  const source = fs.readFileSync(path.resolve(process.cwd(), edgeFileRelPath), 'utf8');
  const transformed = esbuild.transformSync(source, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022'
  });

  const db: Record<string, Row[]> = {
    profiles: [],
    revos_profiles: [],
    revos_gtmos_strategies: [],
    mql_campaigns: [],
    mql_leads: [],
    mql_evidence_assessments: [],
    mql_qualification_results: [],
    opportunities: [],
    sql_assessments: [],
    sql_evidence_records: [],
    sql_dimension_results: [],
    sql_reasoning_sessions: [],
    sql_recommendations: [],
    opportunity_qualification_sessions: [],
    opportunity_qualification_evidence: [],
    opportunity_qualification_results: [],
    opportunity_qualification_history: [],
    qualification_executive_insights: [],
    pipeline_opportunities: [],
    pipeline_assessments: [],
    pipeline_padf_results: [],
    pipeline_swot_results: [],
    pipeline_risks: [],
    pipeline_strategies: [],
    pipeline_actions: [],
    pipeline_evidence: [],
    pipeline_assessment_snapshots: [],
    pipeline_revenue_intelligence_reports: [],
    ri_analysis_runs: [],
    ri_actions: [],
    ri_action_outcomes: [],
    gemini_usage_logs: [],
    gemini_usage_buckets: [],
    ...(options.db || {})
  };

  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;
  const rpcCalls: Array<{ fn: string; args: Record<string, any> }> = [];

  const makeBuilder = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: any = null;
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
        const list = Array.isArray(payload) ? payload : [payload];
        rows.push(...list);
        return singleMode
          ? { data: list[0] || null, error: null }
          : { data: list, error: null };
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
      upsert: (v: any) => {
        action = 'upsert';
        payload = v;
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
      gte: (col: string, val: any) => {
        filters.push((r) => r[col] >= val);
        return builder;
      },
      lte: (col: string, val: any) => {
        filters.push((r) => r[col] <= val);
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
    rpc: async (fn: string, args: Record<string, any>) => {
      rpcCalls.push({ fn, args });
      if (fn === 'record_gemini_usage') {
        db.gemini_usage_logs.push({
          id: crypto.randomUUID(),
          user_id: args.p_user_id,
          engine: args.p_engine,
          action: args.p_action,
          model: args.p_model,
          trace_id: args.p_trace_id,
          request_status: args.p_request_status,
          counts_toward_quota: args.p_counts_toward_quota,
          http_status: args.p_http_status,
          input_tokens: args.p_input_tokens,
          candidates_tokens: args.p_candidates_tokens,
          thoughts_tokens: args.p_thoughts_tokens,
          output_tokens: args.p_output_tokens,
          cached_tokens: args.p_cached_tokens,
          total_tokens: args.p_total_tokens,
          latency_ms: args.p_latency_ms,
          created_at: new Date().toISOString()
        });
      }
      return { data: null, error: null };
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
    GEMINI_API_KEY: 'test-gemini-key',
    ...(options.env || {})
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
              if (options.geminiImpl) return options.geminiImpl(params);
              return {
                text: JSON.stringify({ enrichedFields: { companyName: 'Acme' } }),
                usageMetadata: {
                  promptTokenCount: 120,
                  candidatesTokenCount: 45,
                  thoughtsTokenCount: 15,
                  totalTokenCount: 180
                }
              };
            }
          };
        }
      };
    }
    throw new Error(`Unexpected module: ${id}`);
  };

  const sandbox: any = {
    Deno: { env: { get: (k: string) => envMap[k] } },
    require: customRequire,
    module: { exports: {} },
    exports: {},
    console,
    Date,
    Math,
    JSON,
    Promise,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    Response,
    Request,
    Headers,
    AbortController,
    setTimeout,
    clearTimeout
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(transformed.code, sandbox);

  if (!capturedHandler) throw new Error(`Handler missing for ${edgeFileRelPath}`);
  return { handler: capturedHandler, db, rpcCalls };
}

test('Google AI Studio PT reset calculation handles PST (-08:00) and PDT (-07:00) and transforms to user local time', () => {
  // Winter PST example: 2026-12-04T09:05:00Z = 2026-12-04 01:05 PST (-08:00)
  const pstInstant = new Date('2026-12-04T09:05:00Z');
  const pstDayStart = getCurrentGoogleAiStudioDayStart(pstInstant);
  const pstNextReset = getNextGoogleAiStudioResetInstant(pstInstant);
  assert.equal(pstDayStart.toISOString(), '2026-12-04T08:00:00.000Z');
  assert.equal(pstNextReset.toISOString(), '2026-12-05T08:00:00.000Z');

  // Converted to Asia/Shanghai (+08:00): 2026-12-05T08:00Z = 16:00 local time
  const shanghaiInfo = getGoogleResetTimeInfo(pstInstant, 'Asia/Shanghai');
  assert.equal(shanghaiInfo.ptResetLabel, '00:00 PST');
  assert.ok(shanghaiInfo.localResetTimeLabel.startsWith('16:00'));

  // Converted to America/New_York (EST -05:00): 2026-12-05T08:00Z = 03:00 EST
  const nyInfo = getGoogleResetTimeInfo(pstInstant, 'America/New_York');
  assert.ok(nyInfo.localResetTimeLabel.startsWith('03:00'));

  // Summer PDT example: 2026-07-10T10:00:00Z = 2026-07-10 03:00 PDT (-07:00)
  const pdtInstant = new Date('2026-07-10T10:00:00Z');
  const pdtDayStart = getCurrentGoogleAiStudioDayStart(pdtInstant);
  const pdtNextReset = getNextGoogleAiStudioResetInstant(pdtInstant);
  assert.equal(pdtDayStart.toISOString(), '2026-07-10T07:00:00.000Z');
  assert.equal(pdtNextReset.toISOString(), '2026-07-11T07:00:00.000Z');

  const pdtShanghai = getGoogleResetTimeInfo(pdtInstant, 'Asia/Shanghai');
  assert.equal(pdtShanghai.ptResetLabel, '00:00 PDT');
  assert.ok(pdtShanghai.localResetTimeLabel.startsWith('15:00'));

  assert.equal(formatCompactTokenCount(950), '950');
  assert.equal(formatCompactTokenCount(1500), '1.5k');
  assert.equal(formatCompactTokenCount(1250000), '1.25M');
});

test('gtmos-api rejects unauthenticated callers (401) without logging usage, and meters verified calls with thoughts+candidates output tokens', async () => {
  const harness = createEdgeMeteringHarness('supabase/functions/gtmos-api/index.ts', {
    authUsers: {
      'hdr.payload.userA': { id: 'user-a-uuid', email: 'a@example.com' }
    }
  });

  // Unauthenticated 401
  const res401 = await harness.handler(
    new Request('https://test/functions/v1/gtmos-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'enrich', companyName: 'Acme' })
    })
  );
  assert.equal(res401.status, 401);
  assert.equal(harness.db.gemini_usage_logs.length, 0);

  // Authenticated 200
  const res200 = await harness.handler(
    new Request('https://test/functions/v1/gtmos-api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.userA'
      },
      body: JSON.stringify({
        action: 'enrich',
        categoryId: 'company_info',
        companyName: 'Acme',
        currentFields: {}
      })
    })
  );
  assert.equal(res200.status, 200);
  assert.equal(harness.db.gemini_usage_logs.length, 1);
  const logged = harness.db.gemini_usage_logs[0];
  assert.equal(logged.user_id, 'user-a-uuid');
  assert.equal(logged.engine, 'gtmos-api');
  assert.equal(logged.action, 'enrich');
  assert.equal(logged.input_tokens, 120);
  assert.equal(logged.candidates_tokens, 45);
  assert.equal(logged.thoughts_tokens, 15);
  assert.equal(logged.output_tokens, 60); // 45 + 15
  assert.equal(logged.total_tokens, 180);
  assert.equal(logged.request_status, 'success');
});

test('revenue-intelligence enforces 401/403 isolation and logs both attempts on schema-fallback retry', async () => {
  let attemptCount = 0;
  const harness = createEdgeMeteringHarness('supabase/functions/revenue-intelligence/index.ts', {
    authUsers: {
      'hdr.payload.userA': { id: 'user-a-uuid', email: 'a@example.com' },
      'hdr.payload.superAdmin': { id: 'super-admin-uuid', email: 'admin@example.com' }
    },
    db: {
      profiles: [
        { id: 'user-a-uuid', role: 'super_paid_user' },
        { id: 'super-admin-uuid', role: 'super_admin' }
      ],
      revos_gtmos_strategies: [
        {
          id: 'gtm-a',
          creator_id: 'user-a-uuid',
          title: 'Growth Plan A',
          market_segment: 'Enterprise',
          strategic_objective: 'Expand Enterprise ARR',
          raw_input: {
            currentStep: 22,
            status: 'completed',
            onboarding: { industry: 'Software', currentSalesMotion: 'Enterprise' },
            gtmStrategyDraft: {
              pillar_1_market_segmentation: ['Enterprise SaaS', 'Mid-Market'],
              pillar_2_icp: ['B2B Cloud Companies'],
              pillar_3_buyer_personas: ['CRO', 'VP RevOps'],
              pillar_4_value_proposition: ['Revenue Intelligence']
            },
            gtmCanvas: {
              pillar_1_market_segmentation: 'Enterprise SaaS',
              pillar_2_icp: 'B2B Cloud'
            },
            tasks: [{ title: 'Launch ABM', status: 'Completed' }]
          },
          structured_intelligence: { readinessScore: 82 },
          created_at: '2026-11-01T00:00:00Z'
        }
      ],
      mql_campaigns: [
        {
          id: 'camp-a',
          created_by: 'user-a-uuid',
          name: 'Q4 Enterprise Campaign',
          created_at: '2026-11-01T00:00:00Z'
        }
      ],
      mql_leads: [
        {
          id: 'lead-a1',
          campaign_id: 'camp-a',
          created_by: 'user-a-uuid',
          first_name: 'Alex',
          last_name: 'Rivera',
          company_name: 'Acme',
          qualification_status: 'Qualified MQL',
          created_at: '2026-11-05T00:00:00Z'
        },
        {
          id: 'lead-a2',
          campaign_id: 'camp-a',
          created_by: 'user-a-uuid',
          first_name: 'Sam',
          last_name: 'Lee',
          company_name: 'Beta',
          qualification_status: 'Highly Qualified MQL',
          created_at: '2026-11-06T00:00:00Z'
        }
      ]
    },
    geminiImpl: async () => {
      attemptCount += 1;
      if (attemptCount === 1) {
        const err: any = new Error('429 RESOURCE_EXHAUSTED');
        throw err;
      }
      return {
        text: JSON.stringify({
          executive_summary: {
            headline: 'Healthy GTM',
            summary: 'Solid early execution.',
            strongest_signal: 'Clear ICP',
            primary_bottleneck: 'Low lead volume',
            highest_leverage_focus: 'Expand demand gen',
            maturity_caveat: 'Limited downstream data'
          },
          maturity_interpretation: {
            overall_assessment: 'Developing',
            what_data_supports_now: ['GTMOS foundation'],
            what_data_cannot_support_yet: ['Win rate outcomes'],
            highest_value_data_improvements: ['Qualify leads']
          },
          insights: [],
          recommendations: []
        }),
        usageMetadata: {
          promptTokenCount: 800,
          candidatesTokenCount: 210,
          thoughtsTokenCount: 40,
          totalTokenCount: 1050
        }
      };
    }
  });

  // Cross-user super_admin spoofing user_id=user-a-uuid -> 403, zero logs
  const res403 = await harness.handler(
    new Request('https://test/functions/v1/revenue-intelligence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.superAdmin'
      },
      body: JSON.stringify({ action: 'run_analysis', user_id: 'user-a-uuid' })
    })
  );
  assert.equal(res403.status, 403);
  assert.equal(harness.db.gemini_usage_logs.length, 0);

  // Authenticated userA run with retry -> logs BOTH attempt 1 (429) and attempt 2 (success)
  const res200 = await harness.handler(
    new Request('https://test/functions/v1/revenue-intelligence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.userA'
      },
      body: JSON.stringify({ action: 'run_analysis', selected_domains: ['strategic', 'qualification'] })
    })
  );
  assert.equal(res200.status, 200);
  assert.equal(harness.db.gemini_usage_logs.length, 2);
  assert.equal(harness.db.gemini_usage_logs[0].request_status, 'rate_limited_429');
  assert.equal(harness.db.gemini_usage_logs[0].user_id, 'user-a-uuid');
  assert.equal(harness.db.gemini_usage_logs[1].request_status, 'success');
  assert.equal(harness.db.gemini_usage_logs[1].input_tokens, 800);
  assert.equal(harness.db.gemini_usage_logs[1].output_tokens, 250); // 210 + 40
});

test('RevOS Active status requires BOTH checked RevOS License Active AND within PT Expiration Date', () => {
  // 2026-12-04T20:00:00Z = 2026-12-04 12:00 PST (PT calendar date = 2026-12-04)
  const now = new Date('2026-12-04T20:00:00Z');
  assert.equal(getPtCalendarDateString(now), '2026-12-04');

  // Within expiration date & license active -> true
  assert.equal(isWithinExpirationDate(null, now), true);
  assert.equal(isWithinExpirationDate('2026-12-04', now), true);
  assert.equal(isWithinExpirationDate('2026-12-05', now), true);
  assert.equal(isRevOSAccountActive(true, '2026-12-04', now), true);
  assert.equal(isRevOSAccountActive(true, null, now), true);

  // Past expiration date -> false even if license checkbox checked
  assert.equal(isWithinExpirationDate('2026-12-03', now), false);
  assert.equal(isRevOSAccountActive(true, '2026-12-03', now), false);

  // License unchecked -> false even if within expiration date
  assert.equal(isRevOSAccountActive(false, '2026-12-31', now), false);
  assert.equal(isRevOSAccountActive(false, null, now), false);
});

test('gtmos-api blocks inactive (403), expired (403), and RPM/RPD quota-exceeded accounts (429) before calling Gemini', async () => {
  let geminiCalls = 0;
  const now = new Date();
  const yesterdayPt = getPtCalendarDateString(new Date(now.getTime() - 48 * 3600 * 1000));
  const tomorrowPt = getPtCalendarDateString(new Date(now.getTime() + 48 * 3600 * 1000));

  const harness = createEdgeMeteringHarness('supabase/functions/gtmos-api/index.ts', {
    authUsers: {
      'hdr.payload.inactive': { id: 'user-inactive', email: 'inactive@example.com' },
      'hdr.payload.expired': { id: 'user-expired', email: 'expired@example.com' },
      'hdr.payload.active': { id: 'user-active', email: 'active@example.com' }
    },
    db: {
      revos_profiles: [
        {
          id: 'user-inactive',
          is_active: false,
          expiration_date: tomorrowPt,
          organization_type: 'Enterprise',
          rpm_limit: 15,
          rpd_limit: 1500
        },
        {
          id: 'user-expired',
          is_active: true,
          expiration_date: yesterdayPt,
          organization_type: 'Personal',
          rpm_limit: 15,
          rpd_limit: 1500
        },
        {
          id: 'user-active',
          is_active: true,
          expiration_date: tomorrowPt,
          organization_type: 'Personal',
          rpm_limit: 1,
          rpd_limit: 10
        }
      ]
    },
    geminiImpl: async () => {
      geminiCalls += 1;
      return {
        text: JSON.stringify({ enrichedFields: { companyName: 'Acme' } }),
        usageMetadata: {
          promptTokenCount: 150,
          candidatesTokenCount: 60,
          thoughtsTokenCount: 20,
          totalTokenCount: 230
        }
      };
    }
  });

  const makeReq = (token: string) =>
    new Request('https://test/functions/v1/gtmos-api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        action: 'enrich',
        categoryId: 'company_info',
        companyName: 'Acme',
        currentFields: {}
      })
    });

  // 1. Inactive license -> 403 LICENSE_INACTIVE, Gemini NOT called
  const resInactive = await harness.handler(makeReq('hdr.payload.inactive'));
  assert.equal(resInactive.status, 403);
  const bodyInactive = await resInactive.json();
  assert.equal(bodyInactive.code, 'LICENSE_INACTIVE');
  assert.equal(geminiCalls, 0);

  // 2. Expired license -> 403 LICENSE_EXPIRED, Gemini NOT called
  const resExpired = await harness.handler(makeReq('hdr.payload.expired'));
  assert.equal(resExpired.status, 403);
  const bodyExpired = await resExpired.json();
  assert.equal(bodyExpired.code, 'LICENSE_EXPIRED');
  assert.equal(geminiCalls, 0);

  // 3. Active user first call -> 200, Gemini called once
  const resOk = await harness.handler(makeReq('hdr.payload.active'));
  assert.equal(resOk.status, 200);
  assert.equal(geminiCalls, 1);

  // 4. Second call in same minute -> 429 QUOTA_EXCEEDED (RPM limit = 1), Gemini NOT called again
  const resRpmBlocked = await harness.handler(makeReq('hdr.payload.active'));
  assert.equal(resRpmBlocked.status, 429);
  const bodyRpmBlocked = await resRpmBlocked.json();
  assert.equal(bodyRpmBlocked.code, 'QUOTA_EXCEEDED');
  assert.equal(geminiCalls, 1);

  // Verify blocked attempt was logged with counts_toward_quota: false
  const blockedLogs = harness.db.gemini_usage_logs.filter(
    (l) => l.user_id === 'user-active' && l.request_status === 'blocked_by_quota'
  );
  assert.equal(blockedLogs.length, 1);
  assert.equal(blockedLogs[0].counts_toward_quota, false);

  // 5. Simulate minute rollover (move earlier log 2 minutes earlier), lower RPD limit to 1 -> 429 RPD limit
  harness.db.gemini_usage_logs[harness.db.gemini_usage_logs.length - 2].created_at = new Date(
    Date.now() - 2 * 60 * 1000
  ).toISOString();
  harness.db.revos_profiles[2].rpm_limit = 10;
  harness.db.revos_profiles[2].rpd_limit = 1;
  const resRpdBlocked = await harness.handler(makeReq('hdr.payload.active'));
  assert.equal(resRpdBlocked.status, 429);
  assert.equal(geminiCalls, 1);

  // 6. Raise RPD limit to 10 -> succeeds (200)
  harness.db.revos_profiles[2].rpd_limit = 10;
  const resRecovered = await harness.handler(makeReq('hdr.payload.active'));
  assert.equal(resRecovered.status, 200);
  assert.equal(geminiCalls, 2);
});

test('lead-qualification, pipeline-assessment, and revenue-intelligence enforce per-account quota and license blocks cleanly', async () => {
  const minStart = new Date();
  minStart.setUTCSeconds(0, 0);
  const ptDayStart = getCurrentGoogleAiStudioDayStart(new Date());

  // lead-qualification -> 429 when RPM limit reached
  let lqGeminiCalls = 0;
  const lqHarness = createEdgeMeteringHarness('supabase/functions/lead-qualification/index.ts', {
    authUsers: { 'hdr.payload.u1': { id: 'u1', email: 'u1@example.com' } },
    db: {
      revos_profiles: [
        {
          id: 'u1',
          is_active: true,
          expiration_date: null,
          rpm_limit: 2,
          rpd_limit: 1500
        }
      ],
      gemini_usage_buckets: [
        {
          user_id: 'u1',
          window_type: 'minute',
          window_start: minStart.toISOString(),
          request_count: 2,
          input_tokens: 400,
          output_tokens: 120
        },
        {
          user_id: 'u1',
          window_type: 'day',
          window_start: ptDayStart.toISOString(),
          request_count: 2,
          input_tokens: 400,
          output_tokens: 120
        }
      ]
    },
    geminiImpl: async () => {
      lqGeminiCalls += 1;
      return { text: JSON.stringify({ suggestions: [] }), usageMetadata: {} };
    }
  });
  const lqRes = await lqHarness.handler(
    new Request('https://test/functions/v1/lead-qualification', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.u1'
      },
      body: JSON.stringify({
        action: 'generate-sql-suggested-answers',
        evidence_questions: [{ evidence_id: 'E1', question: 'What is the pain?' }]
      })
    })
  );
  assert.equal(lqRes.status, 429);
  assert.equal(lqGeminiCalls, 0);

  // pipeline-assessment -> 403 when license unchecked
  let paGeminiCalls = 0;
  const paHarness = createEdgeMeteringHarness('supabase/functions/pipeline-assessment/index.ts', {
    authUsers: { 'hdr.payload.u2': { id: 'u2', email: 'u2@example.com' } },
    db: {
      revos_profiles: [
        {
          id: 'u2',
          is_active: false,
          expiration_date: null,
          rpm_limit: 15,
          rpd_limit: 1500
        }
      ],
      pipeline_opportunities: [
        {
          id: 'pipe-2',
          pipeline_id: 'pipe-2',
          created_by: 'u2',
          customer_name: 'Beta Corp',
          revenue_motion_name: 'Enterprise',
          industry_name: 'Software'
        }
      ]
    },
    geminiImpl: async () => {
      paGeminiCalls += 1;
      return { text: 'Valid', usageMetadata: {} };
    }
  });
  const paRes = await paHarness.handler(
    new Request('https://test/functions/v1/pipeline-assessment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.u2'
      },
      body: JSON.stringify({
        action: 'validate-evidence',
        pipeline_id: 'pipe-2',
        evidence_records: [{ evidence_object_id: 'EO1', evidence_statement: 'Confirmed pain', customer_confirmed: true }]
      })
    })
  );
  assert.equal(paRes.status, 403);
  const paJson = await paRes.json();
  assert.equal(paJson.code, 'LICENSE_INACTIVE');
  assert.equal(paGeminiCalls, 0);

  // revenue-intelligence -> 403 when expired
  let riGeminiCalls = 0;
  const riHarness = createEdgeMeteringHarness('supabase/functions/revenue-intelligence/index.ts', {
    authUsers: { 'hdr.payload.u3': { id: 'u3', email: 'u3@example.com' } },
    db: {
      revos_profiles: [
        {
          id: 'u3',
          is_active: true,
          expiration_date: '2020-01-01',
          rpm_limit: 15,
          rpd_limit: 1500
        }
      ],
      revos_gtmos_strategies: [
        {
          id: 'gtm-3',
          creator_id: 'u3',
          title: 'Plan 3',
          raw_input: { gtmStrategyDraft: { pillar_1_market_segmentation: ['Enterprise'] } },
          created_at: '2026-11-01T00:00:00Z'
        }
      ]
    },
    geminiImpl: async () => {
      riGeminiCalls += 1;
      return { text: '{}', usageMetadata: {} };
    }
  });
  const riRes = await riHarness.handler(
    new Request('https://test/functions/v1/revenue-intelligence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.u3'
      },
      body: JSON.stringify({ action: 'run_analysis', selected_domains: ['strategic'] })
    })
  );
  assert.equal(riRes.status, 403);
  const riJson = await riRes.json();
  assert.equal(riJson.code, 'LICENSE_EXPIRED');
  assert.equal(riGeminiCalls, 0);
});

test('installGeminiQuotaInterceptor broadcasts QUOTA_EXCEEDED and LICENSE_INACTIVE notices non-destructively and formats minute & PT->local resets', async () => {
  const received: any[] = [];
  const unsubscribe = subscribeGeminiQuotaNotice((n) => received.push(n));
  dismissGeminiQuotaNotice();

  const mockResponse = new Response(
    JSON.stringify({
      error: 'Daily RPD limit reached (1500 / 1500 requests today).',
      code: 'QUOTA_EXCEEDED',
      limit_type: 'rpd',
      used: 1500,
      limit: 1500,
      reset_at: '2026-12-05T08:00:00.000Z',
      retry_after_seconds: 3600
    }),
    { status: 429, headers: { 'Content-Type': 'application/json' } }
  );

  const fakeFunctionsClient = {
    invoke: async (fnName: string) => {
      if (fnName === 'lead-qualification') {
        return {
          data: null,
          error: { message: 'Edge Function returned a non-2xx status code', context: mockResponse }
        };
      }
      if (fnName === 'chat-assisstant') {
        return {
          data: null,
          error: {
            message: 'ignored',
            context: new Response(JSON.stringify({ code: 'QUOTA_EXCEEDED' }), { status: 429 })
          }
        };
      }
      return {
        data: null,
        error: {
          message: 'Forbidden',
          context: new Response(
            JSON.stringify({
              error: 'RevOS Gemini reasoning is disabled because RevOS License Active is unchecked.',
              code: 'LICENSE_INACTIVE',
              limit_type: 'license'
            }),
            { status: 403, headers: { 'Content-Type': 'application/json' } }
          )
        }
      };
    }
  };

  installGeminiQuotaInterceptor(fakeFunctionsClient);

  // 1. Non-RevOS engine is ignored by global notice interceptor
  await fakeFunctionsClient.invoke('chat-assisstant');
  assert.equal(getActiveGeminiQuotaNotice(), null);

  // 2. RevOS engine 429 RPD triggers notice AND leaves caller's error.context.json() readable
  const resRpd = await fakeFunctionsClient.invoke('lead-qualification');
  const callerParsed = await resRpd.error.context.json();
  assert.equal(callerParsed.code, 'QUOTA_EXCEEDED');

  const activeRpd = getActiveGeminiQuotaNotice();
  assert.ok(activeRpd);
  assert.equal(activeRpd.engine, 'lead-qualification');
  assert.equal(activeRpd.engineLabel, 'Lead Qualification');
  assert.equal(activeRpd.limitType, 'rpd');

  const nowPst = new Date('2026-12-04T09:05:00Z');
  const formattedRpd = formatQuotaNoticeDetails(
    { ...activeRpd, receivedAtIso: nowPst.toISOString() },
    nowPst,
    'Asia/Shanghai'
  );
  assert.equal(formattedRpd.title, 'Daily RPD Limit Reached');
  assert.ok(formattedRpd.limitSummary.includes('1,500 / 1,500'));
  assert.ok(formattedRpd.resetSummary.includes('16:00'));
  assert.ok(formattedRpd.resetSummary.includes('00:00 PST'));

  // 3. Minute quota formatting shows next-minute reset in user's local time (RPM)
  const minNotice = await parseEdgeQuotaBlockPayload(
    'gtmos-api',
    {
      quotaPayload: {
        code: 'QUOTA_EXCEEDED',
        limit_type: 'rpm',
        used: 15,
        limit: 15,
        reset_at: '2026-12-04T09:06:00.000Z',
        retry_after_seconds: 42
      }
    },
    null,
    new Date('2026-12-04T09:05:18Z')
  );
  assert.ok(minNotice);
  const formattedMin = formatQuotaNoticeDetails(
    minNotice,
    new Date('2026-12-04T09:05:18Z'),
    'UTC'
  );
  assert.equal(formattedMin.title, 'RPM Limit Reached');
  assert.ok(formattedMin.resetSummary.includes('09:06:00'));
  assert.equal(formattedMin.countdownText, '42s');

  // 4. Monthly AI Credit Pool notice formatting shows month-end PST reset
  const creditNotice = await parseEdgeQuotaBlockPayload(
    'gtmos-api',
    {
      quotaPayload: {
        code: 'QUOTA_EXCEEDED',
        limit_type: 'ai_credit_pool',
        used: 1000,
        limit: 1000
      }
    },
    null,
    new Date('2026-12-09T11:00:00Z')
  );
  assert.ok(creditNotice);
  const formattedCredit = formatQuotaNoticeDetails(
    creditNotice,
    new Date('2026-12-09T11:00:00Z'),
    'America/Los_Angeles'
  );
  assert.equal(formattedCredit.title, 'Monthly AI Credit Limit Reached');
  assert.ok(formattedCredit.limitSummary.includes('1,000 / 1,000 AI Credit/mo'));
  assert.ok(formattedCredit.resetSummary.includes('24:00 Dec 31 PST'));

  // 5. LICENSE_INACTIVE from gtmos-api updates notice cleanly
  await fakeFunctionsClient.invoke('gtmos-api');
  const activeLic = getActiveGeminiQuotaNotice();
  assert.ok(activeLic);
  assert.equal(activeLic.code, 'LICENSE_INACTIVE');
  const formattedLic = formatQuotaNoticeDetails(activeLic);
  assert.equal(formattedLic.title, 'RevOS License Inactive');
  assert.equal(formattedLic.isLicenseBlock, true);

  dismissGeminiQuotaNotice();
  assert.equal(getActiveGeminiQuotaNotice(), null);
  unsubscribe();
  assert.ok(received.length >= 3);
});

test('getMonthlyAiCreditResetInfo computes 24:00 month-end PST reset instant and remaining days accurately', () => {
  // Dec 9, 2026 03:00 PST (11:00 UTC) -> resets 24:00 Dec 31 PST (= 2027-01-01T08:00:00Z), 23 days till reset
  const dec9Pst = new Date('2026-12-09T11:00:00Z');
  const decInfo = getMonthlyAiCreditResetInfo(dec9Pst, 'America/Los_Angeles');
  assert.equal(decInfo.currentPtMonth, '2026-12');
  assert.equal(decInfo.nextMonthResetIso, '2027-01-01T08:00:00.000Z');
  assert.equal(decInfo.ptMonthResetLabel, '24:00 Dec 31 PST');
  assert.equal(decInfo.daysUntilReset, 23);
  assert.equal(decInfo.daysLabel, '23 days');

  // Feb 28, 2028 (leap year) -> resets 24:00 Feb 29 PST (= 2028-03-01T08:00:00Z), 2 days till reset
  const febLeap = new Date('2028-02-28T16:00:00Z');
  const leapInfo = getMonthlyAiCreditResetInfo(febLeap, 'America/Los_Angeles');
  assert.equal(leapInfo.currentPtMonth, '2028-02');
  assert.equal(leapInfo.ptMonthResetLabel, '24:00 Feb 29 PST');
  assert.equal(leapInfo.daysUntilReset, 2);

  // Formatting integer & decimal AI credit amounts (1 decimal place, normal rounding)
  assert.equal(formatAiCreditCount(0), '0');
  assert.equal(formatAiCreditCount(1.5725), '1.6');
  assert.equal(formatAiCreditCount(1.55), '1.6');
  assert.equal(formatAiCreditCount(1.54), '1.5');
  assert.equal(formatAiCreditCount(12.5), '12.5');
  assert.equal(formatAiCreditCount(1000), '1,000');

  // Empty usage snapshot defaults expose all 4 engine quantity fields (veBusinessCaseUsed nullable)
  const emptySnapshot = createEmptyGeminiUsageSnapshot('user-1', dec9Pst, 'America/Los_Angeles');
  assert.equal(emptySnapshot.gtmosCampaignsUsed, 0);
  assert.equal(emptySnapshot.gtmosCampaignsEntitled, 10);
  assert.equal(emptySnapshot.leadsUsed, 0);
  assert.equal(emptySnapshot.leadsEntitled, 50);
  assert.equal(emptySnapshot.pipelineOpportunitiesUsed, 0);
  assert.equal(emptySnapshot.pipelineOpportunitiesEntitled, 25);
  assert.equal(emptySnapshot.veBusinessCaseUsed, null);
  assert.equal(emptySnapshot.veBusinessCaseEntitled, 10);

  // FloatingUsageMonitor starts closed, exposes Monitor trigger + Close controls,
  // supports light & dark theme, and renders all 6 required monitoring sections
  const monitorSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/dashboard/components/FloatingUsageMonitor.tsx'),
    'utf8'
  );
  assert.match(monitorSrc, /useState\(false\)/);
  assert.match(monitorSrc, /<Monitor size=/);
  assert.match(monitorSrc, /aria-label="Close usage monitoring"/);
  assert.match(monitorSrc, /!isLoading && !error && Boolean\(profile\?\.id\)/);
  assert.match(monitorSrc, /dark:/);
  assert.match(monitorSrc, /AI Credit\/Mo/);
  assert.match(monitorSrc, /ptMonthResetLabel/);
  assert.match(monitorSrc, /monthlyDaysLabel/);
  assert.match(monitorSrc, />\s*RPM\s*</);
  assert.match(monitorSrc, />\s*RPD\s*</);
  assert.match(monitorSrc, /localResetTimeLabel/);
  assert.match(monitorSrc, /GTMOS Campaigns/);
  assert.match(monitorSrc, /label:\s*'Leads \(Peak Stage\)'/);
  assert.match(monitorSrc, /Pipeline Opportunities/);
  assert.match(monitorSrc, /VE Business Cases/);
  assert.match(monitorSrc, /getMiniBarColor\(\s*rpdPct,\s*'bg-accent'/);
  assert.match(monitorSrc, /const fillClass = atLimit \? 'bg-red-500' : 'bg-accent'/);

  // RevOSApp mounts FloatingUsageMonitor across /product/revos and subroutes;
  // RevOSDashboardPage no longer renders the always-open inline telemetry bar
  const revosAppSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/RevOSApp.tsx'),
    'utf8'
  );
  assert.match(revosAppSrc, /<FloatingUsageMonitor \/>/);

  const dashboardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/dashboard/RevOSDashboardPage.tsx'),
    'utf8'
  );
  assert.doesNotMatch(dashboardSrc, /GeminiUsageTelemetryBar/);
});

test('getRevOSRoleDisplayLabel maps all 7 RevOS roles to exact Dashboard and Logout toolkit display labels', () => {
  assert.equal(getRevOSRoleDisplayLabel('free_user'), 'Free Account');
  assert.equal(getRevOSRoleDisplayLabel('paid_user'), 'Professional');
  assert.equal(getRevOSRoleDisplayLabel('super_paid_user'), 'Elite');
  assert.equal(getRevOSRoleDisplayLabel('enterprise_user'), 'Enterprise');
  assert.equal(getRevOSRoleDisplayLabel('strategic_partner'), 'VIP');
  assert.equal(getRevOSRoleDisplayLabel('revos_admin'), 'RevOS Admin');
  assert.equal(getRevOSRoleDisplayLabel('super_admin'), 'Super Admin');
});

test('buildPortfolioIntelligenceContext enforces v2.0 fixed-budget caps, deterministic cross-deal aggregation, and full reference_index preservation', () => {
  const scopedItems: any[] = [];
  const riskRows: any[] = [];
  const actionRows: any[] = [];
  const assessments: any[] = [];
  const snapshots: any[] = [];

  for (let i = 1; i <= 32; i++) {
    const oppId = `OPP-${String(i).padStart(2, '0')}`;
    const pipeId = `PIPE-${String(i).padStart(2, '0')}`;
    const assessId = `ASMT-${String(i).padStart(2, '0')}`;
    const isWeak = i <= 10;

    scopedItems.push({
      id: `card-${i}`,
      opportunity_name: `Deal ${i}`,
      company_name: `Customer ${i}`,
      industry: 'Enterprise Software',
      revenue_motion: 'Digital Solution Selling',
      pipeline_stage: i % 2 === 0 ? 'Negotiation' : 'Discovery',
      opportunity_stage: 'SQL',
      estimated_value: i * 10000,
      pipeline_opp: {
        pipeline_id: pipeId,
        opportunity_id: oppId,
        currency: 'USD',
        lifecycle_status: 'ACTIVE',
        latest_assessment: {
          assessment_id: assessId,
          assessment_status: 'COMPLETED',
          pipeline_health: isWeak ? 'AT_RISK' : 'HEALTHY',
          base_winability: isWeak ? 50 : 80,
          risk_adjusted_winability: isWeak ? 42 : 76,
          padf_results: [
            {
              dimension_id: 'PA1',
              dimension_score: isWeak ? 40 : 85,
              key_strengths: ['Strong executive alignment'],
              key_weaknesses: isWeak ? ['Procurement timeline unclear and unconfirmed'] : [],
              assessment_summary: 'Dimension summary note '.repeat(10)
            }
          ]
        }
      }
    });

    assessments.push({ assessment_id: assessId, pipeline_id: pipeId, assessment_status: 'COMPLETED' });
    snapshots.push(
      {
        snapshot_id: `SNAP-A-${i}`,
        pipeline_id: pipeId,
        snapshot_timestamp: '2026-11-01T00:00:00Z',
        full_snapshot_payload: { assessment: { risk_adjusted_winability: 50, pipeline_health: 'AT_RISK' } }
      },
      {
        snapshot_id: `SNAP-B-${i}`,
        pipeline_id: pipeId,
        snapshot_timestamp: '2026-11-15T00:00:00Z',
        full_snapshot_payload: { assessment: { risk_adjusted_winability: 42, pipeline_health: 'AT_RISK' } }
      }
    );
  }

  for (let i = 1; i <= 25; i++) {
    riskRows.push({
      risk_instance_id: `RISK-${i}`,
      pipeline_id: `PIPE-${String(((i - 1) % 32) + 1).padStart(2, '0')}`,
      assessment_id: `ASMT-${String(((i - 1) % 32) + 1).padStart(2, '0')}`,
      severity: i <= 6 ? 'CRITICAL' : i <= 15 ? 'HIGH' : 'LOW',
      risk_status: 'ACTIVE',
      risk_category: 'Procurement',
      risk_description: `Detailed risk description ${i} `.repeat(10),
      mitigation_strategy: `Mitigation plan ${i} `.repeat(10)
    });
  }

  for (let i = 1; i <= 20; i++) {
    actionRows.push({
      action_id: `ACT-${i}`,
      pipeline_id: `PIPE-${String(((i - 1) % 32) + 1).padStart(2, '0')}`,
      action_status: 'PENDING',
      priority: i <= 5 ? 'CRITICAL' : 'MEDIUM',
      action_description: `Action step ${i} `.repeat(10)
    });
  }

  const ctx = buildPortfolioIntelligenceContext({
    scopedItems,
    riskRows,
    actionRows,
    assessments,
    snapshots,
    filters: {
      scopeFilter: 'ALL',
      industry: 'ALL',
      revenueMotion: 'ALL',
      opportunityOwner: 'ALL',
      pipelineStage: 'ALL',
      opportunityStage: 'ALL'
    }
  });

  assert.equal(ctx.data_prep_version, REVENUE_INTELLIGENCE_DATA_PREP_VERSION);
  assert.equal(ctx.data_prep_version, '2.0');

  // Fixed-budget caps applied to prompt arrays
  assert.equal(ctx.opportunities.length, 28);
  assert.equal(ctx.risk_intelligence.risks.length, 20);
  assert.equal(ctx.actions_summary.length, 15);
  assert.equal(ctx.historical_intelligence.snapshot_transitions.length, 15);

  // Only top 8 priority deals preserve PADF prose; deals 9-28 are score-only
  const topDealPa1 = ctx.opportunities[0].padf_dimensions.find((d) => d.dimension_code === 'PA1')!;
  const ninthDealPa1 = ctx.opportunities[8].padf_dimensions.find((d) => d.dimension_code === 'PA1')!;
  const hasAnyProseTop8 = ctx.opportunities
    .slice(0, 8)
    .some((o) =>
      o.padf_dimensions.some(
        (d) => Boolean(d.short_interpretation) || d.weaknesses.length > 0 || d.strengths.length > 0
      )
    );
  assert.equal(hasAnyProseTop8, true);
  assert.equal(ninthDealPa1.short_interpretation, null);
  assert.deepEqual(ninthDealPa1.weaknesses, []);
  assert.deepEqual(ninthDealPa1.strengths, []);
  assert.ok(topDealPa1.score !== undefined);

  // Deterministic portfolio rollups capture full 32-deal cohort
  assert.ok((ctx.recurring_weakness_signals || []).length > 0);
  assert.equal(ctx.recurring_weakness_signals![0].occurrence_count, 10);
  assert.equal((ctx.stage_winability_summary || []).length, 2);

  // Authoritative reference_index retains ALL 32 deals, 25 risks, 20 actions, 64 snapshots
  assert.equal(ctx.reference_index.valid_opportunity_ids.length, 32);
  assert.equal(ctx.reference_index.valid_risk_ids.length, 25);
  assert.equal(ctx.reference_index.valid_action_ids.length, 20);
  assert.equal(ctx.reference_index.valid_snapshot_ids.length, 64);
});

test('pipeline-assessment generate-revenue-intelligence uses strict gemini-3.1-flash-lite + schema-free retry without charging RPM on failures', async () => {
  const userId = 'user-ri-opt';
  const calls: any[] = [];
  const harness = createEdgeMeteringHarness('supabase/functions/pipeline-assessment/index.ts', {
    authUsers: {
      'hdr.payload.ri': { id: userId, email: 'ri@example.com' }
    },
    db: {
      revos_profiles: [
        {
          id: userId,
          is_active: true,
          expiration_date: null,
          rpm_limit: 1,
          rpd_limit: 50
        }
      ],
      pipeline_opportunities: [
        {
          id: 'pipe-opt-1',
          pipeline_id: 'pipe-opt-1',
          opportunity_id: 'OPP-1',
          created_by: userId,
          customer_name: 'Acme Co',
          opportunity_name: 'Acme Enterprise'
        }
      ]
    },
    geminiImpl: async (params: any) => {
      calls.push(params);
      if (calls.length === 1) {
        throw new Error('503 UNAVAILABLE high demand');
      }
      return {
        text: JSON.stringify({
          schema_version: '1.0',
          analysis_status: 'ready',
          analysis_context: {
            analysis_timestamp: '2026-12-10T00:00:00Z',
            portfolio_scope: 'All',
            included_opportunity_count: 1,
            assessed_opportunity_count: 1,
            assessment_coverage_note: '1/1'
          },
          executive_summary: {
            headline: 'Procurement focus',
            summary: 'One deal requires procurement close plan.',
            most_important_finding: 'Missing close plan.',
            main_vulnerability: 'Procurement delay.',
            improvement_opportunity: 'Add mutual close plan.',
            management_focus: 'Confirm legal date.'
          },
          key_pipeline_findings: [],
          recurring_pipeline_weaknesses: [],
          emerging_pipeline_risks: [],
          pipeline_improvement_opportunities: [],
          strategic_management_recommendations: [],
          data_quality_and_limitations: [],
          overall_analysis_limitations: []
        }),
        usageMetadata: {
          promptTokenCount: 950,
          candidatesTokenCount: 220,
          thoughtsTokenCount: 0,
          totalTokenCount: 1170
        }
      };
    }
  });

  const ctx = buildPortfolioIntelligenceContext({
    scopedItems: [
      {
        id: 'card-opt-1',
        opportunity_name: 'Acme Enterprise',
        company_name: 'Acme Co',
        industry: 'Software',
        revenue_motion: 'Enterprise',
        pipeline_stage: 'Negotiation',
        opportunity_stage: 'SQL',
        estimated_value: 100000,
        pipeline_opp: {
          pipeline_id: 'pipe-opt-1',
          opportunity_id: 'OPP-1',
          currency: 'USD',
          lifecycle_status: 'ACTIVE',
          latest_assessment: {
            assessment_id: 'asmt-opt-1',
            assessment_status: 'COMPLETED',
            pipeline_health: 'AT_RISK',
            base_winability: 70,
            risk_adjusted_winability: 62,
            padf_results: [{ dimension_id: 'PA1', dimension_score: 55 }]
          }
        }
      } as any
    ],
    riskRows: [],
    actionRows: [],
    assessments: [{ assessment_id: 'asmt-opt-1', pipeline_id: 'pipe-opt-1', assessment_status: 'COMPLETED' }],
    snapshots: [],
    filters: {
      scopeFilter: 'ALL',
      industry: 'ALL',
      revenueMotion: 'ALL',
      opportunityOwner: 'ALL',
      pipelineStage: 'ALL',
      opportunityStage: 'ALL'
    }
  });

  const res = await harness.handler(
    new Request('https://test/functions/v1/pipeline-assessment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.ri'
      },
      body: JSON.stringify({
        action: 'generate-revenue-intelligence',
        force_refresh: true,
        scope_hash: 'scope-opt-1',
        portfolio_context: ctx
      })
    })
  );

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'success');
  assert.equal(body.model_identifier, 'gemini-3.1-flash-lite');

  // Attempt 1: strict gemini-3.1-flash-lite with responseSchema, no duplicate TARGET JSON STRUCTURE, maxOutputTokens 5120, thinkingBudget 0
  assert.equal(calls.length, 2);
  assert.equal(calls[0].model, 'gemini-3.1-flash-lite');
  assert.ok(calls[0].config.responseSchema);
  assert.equal(calls[0].config.maxOutputTokens, 5120);
  assert.equal(calls[0].config.thinkingConfig?.thinkingBudget, 0);
  assert.equal(String(calls[0].contents).includes('TARGET JSON STRUCTURE:'), false);

  // Attempt 2 (schema-free retry) succeeded even with rpm_limit === 1
  assert.equal(calls[1].model, 'gemini-3.1-flash-lite');
  assert.equal(calls[1].config.responseSchema, undefined);
  assert.equal(String(calls[1].contents).includes('TARGET JSON STRUCTURE:'), true);

  // Failed attempt logged with counts_toward_quota: false; only successful call charged to quota
  assert.equal(harness.db.gemini_usage_logs.length, 2);
  assert.equal(harness.db.gemini_usage_logs[0].request_status, 'upstream_error');
  assert.equal(harness.db.gemini_usage_logs[0].counts_toward_quota, false);
  assert.equal(harness.db.gemini_usage_logs[1].request_status, 'success');
  assert.notEqual(harness.db.gemini_usage_logs[1].counts_toward_quota, false);

  // Subsequent new user request IS blocked by RPM=1 because of the 1 successful call
  const resBlocked = await harness.handler(
    new Request('https://test/functions/v1/pipeline-assessment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.ri'
      },
      body: JSON.stringify({
        action: 'generate-revenue-intelligence',
        force_refresh: true,
        scope_hash: 'scope-opt-2',
        portfolio_context: ctx
      })
    })
  );
  assert.equal(resBlocked.status, 429);

  // Clean failure with optional GEMINI_FALLBACK_MODEL returns 503 JSON without calling deprecated gemini-2.5-flash or hardcoded preview models
  const failCalls: string[] = [];
  const failConfigs: any[] = [];
  const failHarness = createEdgeMeteringHarness('supabase/functions/pipeline-assessment/index.ts', {
    authUsers: {
      'hdr.payload.ri2': { id: userId, email: 'ri@example.com' }
    },
    env: {
      GEMINI_FALLBACK_MODEL: 'gemini-3.5-flash-lite'
    },
    db: {
      revos_profiles: [
        { id: userId, is_active: true, expiration_date: null, rpm_limit: 15, rpd_limit: 500 }
      ]
    },
    geminiImpl: async (params: any) => {
      failCalls.push(params.model);
      failConfigs.push(params.config);
      throw new Error('{"error":{"code":503,"message":"UNAVAILABLE"}}');
    }
  });

  const res503 = await failHarness.handler(
    new Request('https://test/functions/v1/pipeline-assessment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer hdr.payload.ri2'
      },
      body: JSON.stringify({
        action: 'generate-revenue-intelligence',
        force_refresh: true,
        scope_hash: 'scope-opt-fail',
        portfolio_context: ctx
      })
    })
  );
  assert.equal(res503.status, 503);
  const body503 = await res503.json();
  assert.equal(body503.code, 'GEMINI_UNAVAILABLE_503');
  assert.deepEqual(failCalls, [
    'gemini-3.1-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite'
  ]);
  assert.equal(failConfigs[2]?.thinkingConfig, undefined);
});

test('Value Engineering is registered in telemetry engine breakdown and global GeminiQuotaNoticeToast interceptor', async () => {
  assert.ok(TRACKED_REVOS_ENGINES.includes('value-engineering'));
  assert.equal(ENGINE_DISPLAY_LABELS['value-engineering'], 'Value Engineering');

  const veRpmNotice = await parseEdgeQuotaBlockPayload(
    'value-engineering',
    {
      quotaPayload: {
        code: 'QUOTA_EXCEEDED',
        limit_type: 'rpm',
        used: 15,
        limit: 15,
        reset_at: '2026-12-04T09:06:00.000Z',
        retry_after_seconds: 30,
        message: 'RPM limit reached'
      }
    },
    null,
    new Date('2026-12-04T09:05:30Z')
  );
  assert.ok(veRpmNotice);
  assert.equal(veRpmNotice.engine, 'value-engineering');
  assert.equal(veRpmNotice.engineLabel, 'Value Engineering');
  assert.equal(veRpmNotice.code, 'QUOTA_EXCEEDED');
  assert.equal(veRpmNotice.limitType, 'rpm');
  assert.equal(veRpmNotice.message, 'RPM limit reached');

  // Non-Gemini ENT-005 quantity quota denial must NOT emit top-level QUOTA_EXCEEDED toast
  const ent005Ignored = await parseEdgeQuotaBlockPayload(
    'value-engineering',
    {
      quotaPayload: {
        success: false,
        error: { code: 'VE_QUOTA_EXCEEDED', message: 'Business case quantity limit reached.' }
      }
    },
    null,
    new Date('2026-12-04T09:05:30Z')
  );
  assert.equal(ent005Ignored, null);

  // Migration 20261228_ve_efme_metering_fix.sql permits both value_engineering and value-engineering
  const fixSql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261228_ve_efme_metering_fix.sql'),
    'utf8'
  );
  assert.match(fixSql, /value_engineering/);
  assert.match(fixSql, /value-engineering/);

  // geminiUsageService normalizes value_engineering logs into value-engineering bucket
  const usageSvcSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/dashboard/services/geminiUsageService.ts'),
    'utf8'
  );
  assert.match(usageSvcSrc, /rawEng === 'value_engineering' \? 'value-engineering' : rawEng/);
});

