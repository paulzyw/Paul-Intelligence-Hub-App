import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import {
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

type Row = Record<string, any>;

function createEdgeMeteringHarness(
  edgeFileRelPath: string,
  options: {
    db?: Record<string, Row[]>;
    authUsers?: Record<string, { id: string; email: string }>;
    geminiImpl?: (params: any) => Promise<any>;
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
        { id: 'user-a-uuid', role: 'paid_user' },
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

  // Formatting integer & decimal AI credit amounts
  assert.equal(formatAiCreditCount(0), '0');
  assert.equal(formatAiCreditCount(12.5), '12.5');
  assert.equal(formatAiCreditCount(1000), '1,000');

  // Telemetry Bar UI omits In/m & Out/m and renders AI Credit/mo + monthly PST reset
  const telemetryBarSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/dashboard/components/GeminiUsageTelemetryBar.tsx'),
    'utf8'
  );
  assert.doesNotMatch(telemetryBarSrc, />In\/m</);
  assert.doesNotMatch(telemetryBarSrc, />Out\/m</);
  assert.match(telemetryBarSrc, /AI Credit\/mo/);
  assert.match(telemetryBarSrc, /usage\.ptMonthResetLabel/);
  assert.match(telemetryBarSrc, /usage\.monthlyDaysLabel/);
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
