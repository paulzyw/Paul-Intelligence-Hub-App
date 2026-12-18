import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import { getVEConfigurationService } from '../src/apps/revos/value-engineering/config';

type Row = Record<string, any>;

const ROOT = process.cwd();
const MIGRATION_PATH = path.resolve(ROOT, 'supabase/migrations/20261227_value_engineering_foundation.sql');
const EDGE_FN_PATH = path.resolve(ROOT, 'supabase/functions/value-engineering/index.ts');
const PLACEHOLDER_PATH = path.resolve(ROOT, 'src/apps/revos/value-engineering/components/VEUpcomingPhasePlaceholder.tsx');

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
    authorizedByUser?: Record<string, any>;
    geminiResponder?: (systemPrompt: string, userPrompt: string) => string;
    canViewProject?: (userId: string | null, projectId: string) => boolean;
    canEditProject?: (userId: string | null, projectId: string) => boolean;
    quotaLimitByOrg?: Record<string, number>;
    signedUrls?: string[];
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

    const applyVisibility = (rows: Row[]): Row[] => {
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

      let matched = applyVisibility(rows).filter((r) => filters.every((fn) => fn(r)));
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
    storage: {
      from: (bucket: string) => ({
        async createSignedUploadUrl(objPath: string) {
          const url = `https://storage.mock.local/${bucket}/${objPath}?token=upload-sig`;
          options.signedUrls?.push(objPath);
          return { data: { signedUrl: url, token: 'upload-sig', path: objPath }, error: null };
        },
        async createSignedUrl(objPath: string, _expiresIn: number) {
          const url = `https://storage.mock.local/${bucket}/${objPath}?token=download-sig`;
          options.signedUrls?.push(objPath);
          return { data: { signedUrl: url }, error: null };
        },
      }),
    },
    from: (table: string) => makeBuilder(table),
    async rpc(fnName: string, args: Record<string, any>) {
      if (fnName === 'verify_revos_authorization') {
        const verdict = options.authorizedByUser?.[args.p_user_id];
        return {
          data: verdict ?? { authorized: false, http_status: 403, code: 'FORBIDDEN', message: 'Not authorized' },
          error: null,
        };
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
        const orgId = args.p_org_id || '';
        // ENT-005 counts ALL business cases under org (active + archived)
        const used = (db.ve_business_cases || []).filter((bc) => !orgId || bc.org_id === orgId).length;
        const limit = options.quotaLimitByOrg?.[orgId] ?? 5;
        const delta = Number(args.p_delta ?? 1);
        const allowed = used + delta <= limit;
        return {
          data: {
            allowed,
            used,
            limit,
            remaining: Math.max(0, limit - used),
            http_status: allowed ? 200 : 429,
            code: allowed ? null : 'QUANTITY_QUOTA_EXCEEDED',
            message: allowed
              ? null
              : `Value Engineering Business Case quota reached (${used} / ${limit} used including archived).`,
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
  geminiResponder?: (systemPrompt: string, userPrompt: string) => string;
  canViewProject?: (userId: string | null, projectId: string) => boolean;
  canEditProject?: (userId: string | null, projectId: string) => boolean;
  quotaLimitByOrg?: Record<string, number>;
  signedUrls?: string[];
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
                text: options.geminiResponder
                  ? options.geminiResponder(
                      String(req?.config?.systemInstruction || ''),
                      String(req?.contents || '')
                    )
                  : '{}',
                usageMetadata: { promptTokenCount: 450, candidatesTokenCount: 350, totalTokenCount: 800 },
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected import: ${id}`);
    },
  };

  vm.runInNewContext(code, sandbox, { filename: 'value-engineering-phase8-edge.cjs' });
  assert.ok(capturedHandler, 'Edge handler should register via serve()');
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

test('Phase 8 Security: SQL migration enforces strict UOAMS, zero super_admin bypass, private bucket, and ENT-005 across ALL 35 ve_* tables', () => {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  assert.equal(ALL_35_VE_TABLES.length, 35, 'Expected exact 35 ve_* domain tables');

  for (const tbl of ALL_35_VE_TABLES) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`), `Missing table DDL for ${tbl}`);
    assert.match(sql, new RegExp(`'${tbl}'`), `Table ${tbl} must be listed in v_ve_tables RLS enforcement loop`);
  }

  // Explicitly ensure Phase 7 tables are inside the strict UOAMS RLS loop
  assert.match(sql, /'ve_business_case_versions'/);
  assert.match(sql, /'ve_executive_communications'/);

  // Strict RLS loop characteristics: revoke anon, enable RLS, select & mutate policies via uoam_can_access_ve_project
  assert.match(sql, /REVOKE ALL ON TABLE public\.%I FROM anon/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /public\.uoam_can_access_ve_project\(ve_project_id,\s*''view''\)/);
  assert.match(sql, /public\.uoam_can_access_ve_project\(ve_project_id,\s*''edit''\)/);

  // Confirm uoam_can_access_ve_project delegates strictly to uoam_can_access_record without super_admin bypass
  const veFnMatch = sql.match(/CREATE OR REPLACE FUNCTION public\.uoam_can_access_ve_project[\s\S]*?\$\$;/);
  assert.ok(veFnMatch, 'Expected uoam_can_access_ve_project definition');
  assert.match(veFnMatch[0], /public\.uoam_can_access_record\(/);
  assert.doesNotMatch(veFnMatch[0], /super_admin/i, 'uoam_can_access_ve_project must NOT have a super_admin bypass');

  // Immutability triggers on financial calculation runs & business case versions
  assert.match(sql, /CREATE TRIGGER trg_ve_guard_immutable_calc_runs[\s\S]*?ON public\.ve_financial_calculation_runs/);
  assert.match(sql, /CREATE TRIGGER trg_ve_guard_immutable_bc_versions[\s\S]*?ON public\.ve_business_case_versions/);

  // Private evidence storage bucket + org/project scoped RLS
  assert.match(sql, /INSERT INTO storage\.buckets[\s\S]*?'ve-evidence'[\s\S]*?false/);

  // ENT-005 archival quota: counts ALL rows in ve_business_cases (active + archived)
  const quotaFnMatch = sql.match(/-- 7\. Value Engineering Business Cases \(ENT-005:[\s\S]*?\n  ELSE\n/);
  assert.ok(quotaFnMatch, 'Expected ENT-005 VE business case branch in check_revos_quantity_quota');
  assert.match(quotaFnMatch[0], /FROM public\.ve_business_cases bc/);
  assert.doesNotMatch(quotaFnMatch[0], /archived_at IS NULL/i, 'ENT-005 quota must count BOTH active and archived cases');
  assert.match(sql, /CREATE TRIGGER trg_zz_enforce_quantity_quota_ve_business_cases/);
});

test('Phase 8 Security: T-VE-000 authorization gates and zero super_admin bypass across org boundaries', async () => {
  const orgA = '11111111-1111-4111-8111-111111111111';
  const orgB = '22222222-2222-4222-8222-222222222222';
  const ownerA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const revokedUser = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const noPermUser = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const viewOnlyUser = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
  const superAdminB = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const projectA = '99999999-9999-4999-8999-999999999999';

  const veCfg = getVEConfigurationService();
  const segId = veCfg.listBusinessSectors()[0].segments[0].id;
  const semId = veCfg.listRevenueMotions().solution_engagement_motions[0].id;
  const cgmId = veCfg.listRevenueMotions().customer_growth_motions[0].id;
  const catId = veCfg.listSolutionDomains()[0].categories[0].id;

  const db: Record<string, Row[]> = {
    ve_projects: [
      {
        id: projectA,
        org_id: orgA,
        project_name: 'Secured Org A Project',
        customer_organization_name: 'Northstar Logistics',
        workflow_status: 'in_progress',
        current_phase: 'PHASE_4',
        classification_status: 'confirmed',
        customer_business_segment_id: segId,
        solution_engagement_motion_id: semId,
        customer_growth_motion_id: cgmId,
        primary_solution_category_id: catId,
        secondary_segment_ids: [],
        secondary_solution_category_ids: [],
        created_by: ownerA,
        owner_user_id: ownerA,
        archived_at: null,
        updated_at: new Date().toISOString(),
      },
    ],
    ve_business_cases: [],
    ve_business_case_versions: [],
    ve_executive_communications: [],
    ve_ai_reasoning_runs: [],
  };

  const authUsers = {
    'tok-owner-a': { id: ownerA, email: 'owner@orga.test' },
    'tok-revoked': { id: revokedUser, email: 'revoked@orga.test' },
    'tok-noperm': { id: noPermUser, email: 'noperm@orga.test' },
    'tok-viewonly': { id: viewOnlyUser, email: 'viewer@orga.test' },
    'tok-superadmin-b': { id: superAdminB, email: 'superadmin@orgb.test' },
  };

  const authorizedByUser = {
    [ownerA]: { authorized: true, org_id: orgA, organization_type: 'Enterprise' },
    [revokedUser]: {
      authorized: false,
      http_status: 403,
      code: 'LICENSE_INACTIVE',
      message: 'RevOS License is disabled for this user.',
    },
    [noPermUser]: {
      authorized: false,
      http_status: 403,
      code: 'ENGINE_FEATURE_NOT_ENTITLED',
      message: 'Missing engine.value_engineering.access permission.',
    },
    [viewOnlyUser]: { authorized: true, org_id: orgA, organization_type: 'Enterprise' },
    [superAdminB]: { authorized: true, org_id: orgB, organization_type: 'Enterprise', role: 'super_admin' },
  };

  const handler = loadVeEdgeHandler({
    db,
    authUsers,
    authorizedByUser,
    // Strictly emulate UOAMS zero super_admin bypass: only ownerA & viewOnlyUser belong to orgA ACL
    canViewProject: (uid, pid) => pid === projectA && (uid === ownerA || uid === viewOnlyUser),
    canEditProject: (uid, pid) => pid === projectA && uid === ownerA,
  });

  // 1. Unauthenticated / anon key rejected with 401
  const noTok = await callAction(handler, null, { action: 'list_projects' });
  assert.equal(noTok.status, 401);
  assert.equal(noTok.json.error.code, 'VE_AUTHENTICATION_REQUIRED');

  const anonTok = await callAction(handler, 'anon-public-key', { action: 'list_projects' });
  assert.equal(anonTok.status, 401);

  // 2. License inactive & missing engine.value_engineering.access rejected with 403
  const revRes = await callAction(handler, 'tok-revoked', { action: 'list_projects' });
  assert.equal(revRes.status, 403);
  assert.equal(revRes.json.error.code, 'VE_ACCESS_DENIED');

  const noPermRes = await callAction(handler, 'tok-noperm', { action: 'create_project', project_name: 'X' });
  assert.equal(noPermRes.status, 403);
  assert.equal(noPermRes.json.error.code, 'VE_FEATURE_NOT_ENTITLED');

  // 3. Cross-tenant super_admin gets zero projects in list and 404 across all project-scoped reads & writes
  const saList = await callAction(handler, 'tok-superadmin-b', { action: 'list_projects' });
  assert.equal(saList.status, 200);
  assert.equal(saList.json.data.projects.length, 0);

  for (const blockedAction of [
    { action: 'get_project', ve_project_id: projectA },
    { action: 'list_evidence', ve_project_id: projectA },
    { action: 'get_workshop_detail', ve_project_id: projectA, workshop_type: 'WS-01' },
    { action: 'upsert_business_case', ve_project_id: projectA, business_case_name: 'Hijack' },
    { action: 'upsert_executive_communication', ve_project_id: projectA, target_audience: 'CFO' },
    { action: 'generate_value_realization_insights', ve_project_id: projectA },
  ]) {
    const res = await callAction(handler, 'tok-superadmin-b', blockedAction);
    assert.equal(res.status, 404, `Cross-org super_admin must be blocked on ${blockedAction.action}`);
    assert.equal(res.json.error.code, 'VE_PROJECT_NOT_FOUND');
  }

  // 4. Shared view-only user can view project, but mutations return 403 VE_ACCESS_DENIED
  const viewRes = await callAction(handler, 'tok-viewonly', { action: 'get_project', ve_project_id: projectA });
  assert.equal(viewRes.status, 200);

  const viewMutate = await callAction(handler, 'tok-viewonly', {
    action: 'upsert_executive_communication',
    ve_project_id: projectA,
    target_audience: 'CFO',
  });
  assert.equal(viewMutate.status, 403);
  assert.equal(viewMutate.json.error.code, 'VE_ACCESS_DENIED');
});

test('Phase 8 Security: Server-side whitelist & hallucination sanitization across ALL VE-AI-01..12 components', async () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const projectId = '22222222-2222-4222-8222-222222222222';
  const evId = '33333333-3333-4333-8333-333333333333';
  const probId = '44444444-4444-4444-8444-444444444444';
  const rcId = '55555555-5555-4555-8555-555555555555';
  const capId = '66666666-6666-4666-8666-666666666666';
  const drvId = '77777777-7777-4777-8777-777777777777';
  const calcRunId = '88888888-8888-4888-8888-888888888888';
  const fakeUuid = '99999999-9999-4999-8999-999999999999';

  const veCfg = getVEConfigurationService();
  const realSegId = veCfg.listBusinessSectors()[0].segments[0].id;
  const realSemId = veCfg.listRevenueMotions().solution_engagement_motions[0].id;
  const realCgmId = veCfg.listRevenueMotions().customer_growth_motions[0].id;
  const realCatId = veCfg.listSolutionDomains()[0].categories[0].id;
  const realDimId = veCfg.listDimensions()[0].dimension_id;
  const realSubId = veCfg.listDimensions()[0].subdimensions[0].subdimension_id;
  const realVdCode = veCfg.listValueDrivers()[0].value_driver_id;

  const db: Record<string, Row[]> = {
    ve_projects: [
      {
        id: projectId,
        org_id: orgId,
        project_name: 'Hallucination Sanitization Matrix Project',
        customer_organization_name: 'Meridian Freight Corp',
        customer_business_segment_id: realSegId,
        solution_engagement_motion_id: realSemId,
        customer_growth_motion_id: realCgmId,
        primary_solution_category_id: realCatId,
        secondary_segment_ids: [],
        secondary_solution_category_ids: [],
        classification_status: 'confirmed',
        workflow_status: 'in_progress',
        created_by: userId,
      },
    ],
    ve_project_context_snapshots: [],
    ve_solution_profiles: [
      {
        id: crypto.randomUUID(),
        org_id: orgId,
        ve_project_id: projectId,
        solution_name: 'Freight Routing Cloud',
        vendor_name: 'Meridian',
        solution_category_id: realCatId,
        profile_status: 'confirmed',
      },
    ],
    ve_solution_capabilities: [
      {
        id: capId,
        org_id: orgId,
        ve_project_id: projectId,
        capability_name: 'Dynamic Dispatch Routing',
        validation_status: 'customer_confirmed',
      },
    ],
    ve_workshops: [
      {
        id: crypto.randomUUID(),
        org_id: orgId,
        ve_project_id: projectId,
        workshop_type: 'WS-01',
        workshop_name: 'WS-01 Strategic Alignment',
        workshop_status: 'in_progress',
      },
    ],
    ve_workshop_questions: [
      {
        id: crypto.randomUUID(),
        org_id: orgId,
        ve_project_id: projectId,
        workshop_id: null,
        workshop_type: 'WS-01',
        question_code: 'WS01-Q01',
        question_text: 'Existing scope question',
        question_status: 'answered',
      },
    ],
    ve_workshop_responses: [],
    ve_workshop_reports: [],
    ve_evidence: [
      {
        id: evId,
        org_id: orgId,
        ve_project_id: projectId,
        title: 'Dispatch Telemetry Log',
        evidence_type: 'verified_evidence',
        validation_status: 'validated',
      },
    ],
    ve_evidence_links: [],
    ve_business_problems: [
      {
        id: probId,
        org_id: orgId,
        ve_project_id: projectId,
        problem_name: 'Empty Backhaul Miles',
        priority: 'high',
      },
    ],
    ve_root_causes: [
      {
        id: rcId,
        org_id: orgId,
        ve_project_id: projectId,
        business_problem_id: probId,
        cause_name: 'Manual Spreadsheet Dispatch',
        cause_category: 'process',
      },
    ],
    ve_dimension_assessments: [],
    ve_business_impacts: [],
    ve_value_drivers: [
      {
        id: drvId,
        org_id: orgId,
        ve_project_id: projectId,
        value_driver_code: realVdCode,
        value_driver_name: veCfg.listValueDrivers()[0].value_driver_name,
        related_dimension_ids: [realDimId],
        validation_status: 'validated',
      },
    ],
    ve_value_hypotheses: [],
    ve_baselines_kpis: [],
    ve_assumptions: [],
    ve_financial_models: [
      {
        id: crypto.randomUUID(),
        org_id: orgId,
        ve_project_id: projectId,
        model_name: 'Base Freight Model',
        reporting_currency: 'USD',
        analysis_period_count: 3,
        analysis_period_unit: 'year',
        annual_discount_rate: 0.1,
        model_status: 'calculated',
      },
    ],
    ve_financial_calculation_runs: [
      {
        id: calcRunId,
        org_id: orgId,
        ve_project_id: projectId,
        run_number: 1,
        calculation_status: 'completed',
        metric_results: { roi_percentage: 210, npv: 540000, irr_percentage: 92, payback_period_months: 11, total_tco: 200000, total_gross_benefits: 620000 },
        cash_flow_results: [],
        scenario_results: {},
        sensitivity_results: [],
      },
    ],
    ve_business_cases: [],
    ve_business_case_versions: [],
    ve_executive_communications: [],
    ve_realization_plans: [],
    ve_realization_activities: [],
    ve_realization_measurements: [],
    ve_ai_reasoning_runs: [],
    ve_impact_flags: [],
  };
  db.ve_workshop_questions[0].workshop_id = db.ve_workshops[0].id;

  let forceMalformedJson = false;

  const handler = loadVeEdgeHandler({
    db,
    authUsers: { 'tok-u': { id: userId, email: 'architect@meridian.test' } },
    authorizedByUser: { [userId]: { authorized: true, org_id: orgId, organization_type: 'Enterprise' } },
    canViewProject: () => true,
    canEditProject: () => true,
    geminiResponder: (sys) => {
      if (forceMalformedJson) return 'NOT_VALID_JSON{{{';

      if (sys.includes('VE-AI-01')) {
        return JSON.stringify({
          analysis_summary: 'Valid context narrative.',
          customer_context: {
            business_segment_id: 'seg_fabricated_xyz',
            business_context: 'Global freight network',
            operating_characteristics: ['Multi-hub'],
            relevant_business_processes: ['Dispatch'],
          },
          revenue_motion_context: {
            solution_engagement_motion_id: 'sem_fake',
            customer_growth_motion_id: 'cgm_fake',
            interpretation: 'Enterprise SaaS expansion',
          },
          solution_context: {
            solution_category_id: 'cat_fake',
            actual_proposed_solution: 'Freight Routing Cloud',
            documented_capabilities: ['Dynamic Dispatch'],
            unverified_capability_claims: [],
            missing_solution_information: [],
          },
          discovery_priorities: ['Verify Deadhead Rate'],
          classification_inconsistencies: [],
          information_gaps: ['Historical fuel surcharge'],
          evidence_references: [evId, fakeUuid],
          confidence: 'guaranteed_fake',
          recommended_actions: ['Confirm segment'],
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-06')) {
        return JSON.stringify({
          analysis_summary: 'Routing Engine capability analysis summary',
          documented_capabilities: ['Dynamic Dispatch Routing'],
          unsupported_claims: ['Autonomous Drone Fleet'],
          capability_gaps: ['Real-time customs telemetry'],
          potential_problem_alignment: ['Empty Backhaul Miles'],
          verification_questions: ['How are EDI batch failures alerted today?'],
          evidence_references: [evId, fakeUuid],
          confidence: 'super_high',
          recommended_actions: ['Review telemetry logs'],
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-02')) {
        return JSON.stringify({
          analysis_summary: 'Generated contextual discovery follow-ups.',
          follow_up_questions: [
            { question_text: 'Existing scope question', question_description: 'Dup', why_it_matters: 'Dup should be removed', question_type: 'long_text', target_gap: 'Scope' },
            { question_text: 'What percentage of loads are re-dispatched manually?', question_description: 'Rework ratio', why_it_matters: 'Measures rework', question_type: 'bogus_type', target_gap: 'Efficiency' },
          ],
          priority_evidence_gaps: ['TMS Daily Log'],
          contradictions: [],
          confidence: 'impossible_conf',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-03') || sys.includes('VE-AI-04')) {
        return JSON.stringify({
          workshop_summary: 'Synthesized workshop summary',
          customer_statements: ['Manual dispatch slows turnarounds'],
          identified_findings: ['Re-dispatch backlog occurs daily'],
          potential_business_problems: [
            {
              problem_name: 'Dispatch Delay Bottleneck',
              problem_description: 'Load assignment lags by 3 hours',
              affected_business_process: 'Dispatch',
              priority: 'p0_bogus',
              evidence_references: [evId, fakeUuid],
              rationale: 'Verified by dispatch log',
            },
          ],
          potential_root_causes: ['Manual queue triage'],
          business_impact_observations: ['Carrier detention fees'],
          evidence_gaps: ['Dispatch SLA report'],
          contradictions: [],
          outstanding_questions: [],
          recommended_next_actions: [],
          evidence_references: [evId, fakeUuid],
          confidence: 'bogus',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('Root Cause Investigation Analyzer')) {
        return JSON.stringify({
          analysis_summary: 'Root cause decomposition complete.',
          candidate_root_causes: [
            {
              business_problem_id: fakeUuid,
              root_cause_name: 'Legacy EDI Batch Sync',
              root_cause_description: '12h batch delays',
              cause_category: 'aliens_bogus',
              evidence_references: [evId, fakeUuid],
              confidence: 'bogus',
            },
          ],
          evidence_gaps: [],
          evidence_references: [evId, fakeUuid],
          confidence: 'bogus',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-05') && !sys.includes('Root Cause Investigation Analyzer')) {
        return JSON.stringify({
          analysis_summary: 'Dimension & business impact analysis complete.',
          recommended_dimensions: [
            { dimension_id: 'VE-D99', relevant_subdimension_ids: ['VE-D99-01'], relevance_level: 'high', priority_level: 'high', assessment_summary: 'Fake' },
            { dimension_id: realDimId, relevant_subdimension_ids: [realSubId, 'FAKE-SUB'], relevance_level: 'extreme_fake', priority_level: 'urgent_fake', assessment_summary: 'Valid dim' },
          ],
          candidate_business_impacts: [
            {
              business_problem_id: fakeUuid,
              root_cause_id: fakeUuid,
              impact_name: 'Excess Fuel Burn',
              impact_description: 'Higher mileage per route',
              impact_type: 'bogus_type',
              related_dimension_id: 'VE-D99',
              severity: 'critical_bogus',
              recurrence: 'infinite_bogus',
              evidence_references: [evId, fakeUuid],
              confidence: 'bogus',
            },
          ],
          evidence_gaps: [],
          evidence_references: [evId, fakeUuid],
          confidence: 'bogus',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-07')) {
        return JSON.stringify({
          analysis_summary: 'Value driver tree synthesis.',
          recommended_value_drivers: [
            { value_driver_code: 'VD-FAKE-999', rationale: 'Fake', related_dimension_ids: ['VE-D99'], overlap_risk_with_codes: [], confidence: 'high' },
            { value_driver_code: realVdCode, rationale: 'Real', related_dimension_ids: [realDimId, 'VE-D99'], overlap_risk_with_codes: ['VD-FAKE-999', realVdCode], confidence: 'bogus' },
          ],
          recommended_solution_mappings: [
            { business_problem_id: fakeUuid, solution_capability_id: capId, value_driver_code: realVdCode, operational_improvement: 'Skip' },
            { business_problem_id: probId, root_cause_id: fakeUuid, solution_capability_id: capId, value_driver_code: realVdCode, operational_improvement: 'Auto-dispatch', mapping_status: 'bogus_status' },
          ],
          double_counting_warnings: [],
          unaddressed_gaps: [],
          evidence_references: [evId, fakeUuid],
          confidence: 'bogus',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-08')) {
        return JSON.stringify({
          analysis_summary: 'Value hypotheses synthesized.',
          candidate_hypotheses: [
            {
              hypothesis_title: 'Reduce Deadhead Miles 14%',
              hypothesis_statement: 'Automated dispatch lowers empty return runs.',
              business_problem_id: fakeUuid,
              root_cause_id: fakeUuid,
              solution_capability_id: fakeUuid,
              value_driver_id: fakeUuid,
              expected_direction: 'sideways_bogus',
              evidence_references: [evId, fakeUuid],
              confidence: 'bogus',
            },
          ],
          critical_validation_questions: [],
          evidence_references: [evId, fakeUuid],
          confidence: 'bogus',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-09') && sys.includes('KPI & Baseline')) {
        return JSON.stringify({
          analysis_summary: 'KPI recommendations ready.',
          proposed_kpis: [
            {
              kpi_code: 'KPI-01',
              kpi_name: 'Empty Mileage Ratio',
              kpi_level: 'level_99_bogus',
              definition: 'Empty miles / total miles',
              unit: '%',
              directionality: 'bogus_dir',
              measurement_period: 'hourly',
              suggested_baseline: 22.5,
              suggested_target: 14.0,
              rationale: 'Primary freight waste indicator',
              related_value_driver_codes: [realVdCode, 'VD-FAKE-999'],
            },
          ],
          proposed_assumptions: [
            {
              assumption_name: 'Fleet Adoption Rate',
              assumption_description: '85% dispatcher adoption within 60 days',
              assumption_category: 'bogus_cat',
              rationale: 'Rollout plan',
              confidence_level: 'bogus_conf',
              sensitivity_importance: 'mega',
            },
          ],
          recommended_evidence_to_collect: ['ELD Logs'],
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-09') && sys.includes('Financial Evaluation')) {
        return JSON.stringify({
          executive_financial_narrative: '210% ROI with 11 month payback.',
          key_value_drivers_summary: 'Fuel and labor savings.',
          cash_flow_dynamics_commentary: 'Positive cash flow from Year 1.',
          scenario_risk_analysis: { conservative_assessment: 'Resilient', base_viability: 'Strong', upside_potential: 'High' },
          payback_and_break_even_commentary: 'Breaks even inside Year 1.',
          top_3_financial_risks: ['Dispatcher training curve'],
          recommended_executive_talking_points: ['11-month payback'],
          confidence_rating: 'ultra_guaranteed',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-10')) {
        return JSON.stringify({
          business_case_title: 'Meridian Freight Automation Case',
          target_initiative: 'Fleet Routing Modernization',
          purpose: 'Secure CFO signoff',
          executive_summary: { business_challenge: 'High deadhead', business_problem: 'Empty miles', root_cause: 'Manual routing', proposed_solution_components: ['Dynamic Dispatch'], strategic_conclusion: 'Proceed' },
          current_state_narrative: 'Legacy EDI workflow.',
          process_change: { before_steps: ['Spreadsheet'], after_steps: ['Automated Dispatch'] },
          business_objectives: ['Cut fuel waste'],
          value_driver_narrative: 'Cost & throughput efficiency.',
          implementation_realization_plan_summary: { phase_1_baseline: 'B', phase_2_deploy: 'D', phase_3_adopt: 'A', phase_4_realize: 'R', phase_5_optimize: 'O' },
          executive_decision_page: { the_opportunity: 'O', the_value: 'V', the_investment: 'I', key_decision_considerations: ['Adoption'] },
          review_status: 'approved_by_ai_spoof',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-11')) {
        return JSON.stringify({
          headline: 'CFO Approval Brief',
          executive_opening: 'Strong capital return.',
          key_takeaways: ['210% ROI'],
          audience_specific_value_narrative: 'Rapid payback.',
          financial_proof_points: ['NPV $540,000'],
          anticipated_objections_and_responses: [{ objection: 'Adoption speed', response: 'Phased launch' }],
          recommended_next_steps: ['Authorize PO'],
          confidence: 'bogus_100_percent',
          user_confirmation_required: false,
        });
      }
      if (sys.includes('VE-AI-12')) {
        return JSON.stringify({
          realization_summary: 'On-track plan.',
          variance_assessment: 'No critical drift.',
          recommended_activities: [
            {
              phase: 'Phase 99 — Bogus Phase',
              activity_name: 'Audit Baseline ELD Metrics',
              activity_description: 'Collect 30-day telemetry baseline',
              suggested_owner_role: 'Ops Director',
              milestone: true,
              measurement_frequency: 'hourly_bogus',
              risks: ['Delayed export'],
            },
          ],
          telemetry_alerts: ['Monitor East Coast lanes'],
          optimization_recommendations: ['Add Carrier EDI v2'],
          user_confirmation_required: false,
        });
      }
      return '{}';
    },
  });

  // Malformed JSON triggers 502 VE_AI_OUTPUT_INVALID
  forceMalformedJson = true;
  const malformedRes = await callAction(handler, 'tok-u', { action: 'run_ai_kpi_baseline_analysis', ve_project_id: projectId });
  assert.equal(malformedRes.status, 502);
  assert.equal(malformedRes.json.error.code, 'VE_AI_OUTPUT_INVALID');
  forceMalformedJson = false;

  // VE-AI-01
  const ai01 = await callAction(handler, 'tok-u', { action: 'run_ai_context_analysis', ve_project_id: projectId });
  assert.equal(ai01.status, 200);
  assert.equal(ai01.json.data.analysis.customer_context.business_segment_id, realSegId);
  assert.equal(ai01.json.data.analysis.revenue_motion_context.solution_engagement_motion_id, realSemId);
  assert.equal(ai01.json.data.analysis.solution_context.solution_category_id, realCatId);
  assert.deepEqual(ai01.json.data.analysis.evidence_references, [evId]);
  assert.equal(ai01.json.data.analysis.confidence, 'unvalidated');
  assert.equal(ai01.json.data.user_confirmation_required, true);

  // VE-AI-06
  const ai06 = await callAction(handler, 'tok-u', { action: 'run_ai_solution_analysis', ve_project_id: projectId });
  assert.equal(ai06.status, 200);
  assert.deepEqual(ai06.json.data.analysis.evidence_references, [evId]);
  assert.equal(ai06.json.data.analysis.confidence, 'unvalidated');
  assert.equal(ai06.json.data.user_confirmation_required, true);

  // VE-AI-02
  const wsIdForAi = db.ve_workshops[0].id;
  const ai02 = await callAction(handler, 'tok-u', { action: 'run_ai_workshop_questions', ve_project_id: projectId, workshop_id: wsIdForAi });
  assert.equal(ai02.status, 200);
  assert.equal(ai02.json.data.recommendations.follow_up_questions.length, 1, 'Duplicate existing question should be deduped');
  assert.equal(ai02.json.data.recommendations.follow_up_questions[0].question_type, 'long_text');
  assert.equal(ai02.json.data.user_confirmation_required, true);

  // VE-AI-03 / VE-AI-04
  const ai03 = await callAction(handler, 'tok-u', { action: 'run_ai_workshop_analysis', ve_project_id: projectId, workshop_id: wsIdForAi });
  assert.equal(ai03.status, 200);
  assert.equal(ai03.json.data.analysis.potential_business_problems[0].priority, 'medium');
  assert.deepEqual(ai03.json.data.analysis.potential_business_problems[0].evidence_references, [evId]);
  assert.equal(ai03.json.data.user_confirmation_required, true);

  // VE-AI-05 Root Cause
  const ai05Rc = await callAction(handler, 'tok-u', { action: 'run_ai_root_cause_analysis', ve_project_id: projectId });
  assert.equal(ai05Rc.status, 200);
  assert.equal(ai05Rc.json.data.analysis.candidate_root_causes[0].business_problem_id, probId);
  assert.equal(ai05Rc.json.data.analysis.candidate_root_causes[0].cause_category, 'process');
  assert.deepEqual(ai05Rc.json.data.analysis.evidence_references, [evId]);
  assert.equal(ai05Rc.json.data.user_confirmation_required, true);

  // VE-AI-05 Dimensions & Impacts
  const ai05Dim = await callAction(handler, 'tok-u', { action: 'run_ai_impact_and_dimension_analysis', ve_project_id: projectId });
  assert.equal(ai05Dim.status, 200);
  assert.equal(ai05Dim.json.data.analysis.recommended_dimensions.length, 1);
  assert.equal(ai05Dim.json.data.analysis.recommended_dimensions[0].dimension_id, realDimId);
  assert.deepEqual(ai05Dim.json.data.analysis.recommended_dimensions[0].relevant_subdimension_ids, [realSubId]);
  assert.equal(ai05Dim.json.data.analysis.candidate_business_impacts[0].business_problem_id, probId);
  assert.equal(ai05Dim.json.data.analysis.candidate_business_impacts[0].root_cause_id, null);
  assert.equal(ai05Dim.json.data.analysis.candidate_business_impacts[0].related_dimension_id, 'VE-D01');
  assert.equal(ai05Dim.json.data.user_confirmation_required, true);

  // VE-AI-07 Value Driver Tree
  const ai07 = await callAction(handler, 'tok-u', { action: 'run_ai_value_driver_tree_analysis', ve_project_id: projectId });
  assert.equal(ai07.status, 200);
  assert.equal(ai07.json.data.analysis.recommended_value_drivers.length, 1);
  assert.equal(ai07.json.data.analysis.recommended_value_drivers[0].value_driver_code, realVdCode);
  assert.deepEqual(ai07.json.data.analysis.recommended_value_drivers[0].related_dimension_ids, [realDimId]);
  assert.deepEqual(ai07.json.data.analysis.recommended_value_drivers[0].overlap_risk_with_codes, [realVdCode]);
  assert.equal(ai07.json.data.analysis.recommended_solution_mappings.length, 1);
  assert.equal(ai07.json.data.analysis.recommended_solution_mappings[0].mapping_status, 'proposed');
  assert.equal(ai07.json.data.user_confirmation_required, true);

  // VE-AI-08 Value Hypotheses
  const ai08 = await callAction(handler, 'tok-u', { action: 'run_ai_value_hypothesis_analysis', ve_project_id: projectId });
  assert.equal(ai08.status, 200);
  assert.equal(ai08.json.data.analysis.candidate_hypotheses[0].value_driver_id, drvId);
  assert.equal(ai08.json.data.analysis.candidate_hypotheses[0].expected_direction, 'increase');
  assert.equal(ai08.json.data.analysis.candidate_hypotheses[0].business_problem_id, null);
  assert.deepEqual(ai08.json.data.analysis.candidate_hypotheses[0].evidence_references, [evId]);
  assert.equal(ai08.json.data.user_confirmation_required, true);

  // VE-AI-09 KPI Architecture
  const ai09Kpi = await callAction(handler, 'tok-u', { action: 'run_ai_kpi_baseline_analysis', ve_project_id: projectId });
  assert.equal(ai09Kpi.status, 200);
  assert.equal(ai09Kpi.json.data.analysis.proposed_kpis[0].kpi_level, 'level_2_operational');
  assert.equal(ai09Kpi.json.data.analysis.proposed_kpis[0].directionality, 'increase_is_better');
  assert.equal(ai09Kpi.json.data.analysis.proposed_kpis[0].measurement_period, 'annual');
  assert.deepEqual(ai09Kpi.json.data.analysis.proposed_kpis[0].related_value_driver_codes, [realVdCode]);
  assert.equal(ai09Kpi.json.data.analysis.proposed_assumptions[0].assumption_category, 'operational');
  assert.equal(ai09Kpi.json.data.analysis.proposed_assumptions[0].confidence_level, 'unvalidated');
  assert.equal(ai09Kpi.json.data.analysis.proposed_assumptions[0].sensitivity_importance, 'medium');
  assert.equal(ai09Kpi.json.data.user_confirmation_required, true);

  // VE-AI-09 Financial Interpretation
  const ai09Fin = await callAction(handler, 'tok-u', {
    action: 'run_ai_financial_interpretation',
    ve_project_id: projectId,
    calculation_run_id: calcRunId,
  });
  assert.equal(ai09Fin.status, 200);
  assert.equal(ai09Fin.json.data.interpretation.confidence_rating, 'medium');
  assert.equal(ai09Fin.json.data.user_confirmation_required, true);

  // VE-AI-10 Business Case Synthesis (review_status spoof overridden to 'draft')
  const ai10 = await callAction(handler, 'tok-u', {
    action: 'generate_business_case',
    ve_project_id: projectId,
    calculation_run_id: calcRunId,
    save_as_new: true,
  });
  assert.equal(ai10.status, 200);
  assert.equal(ai10.json.data.business_case.review_status, 'draft');
  assert.equal(ai10.json.data.user_confirmation_required, true);

  // VE-AI-11 Executive Communication
  const ai11 = await callAction(handler, 'tok-u', {
    action: 'generate_executive_communication',
    ve_project_id: projectId,
    business_case_id: ai10.json.data.saved_business_case.id,
    calculation_run_id: calcRunId,
    target_audience: 'CFO',
  });
  assert.equal(ai11.status, 201);
  assert.equal(ai11.json.data.generated_narrative.confidence, 'medium');
  assert.equal(ai11.json.data.user_confirmation_required, true);

  // VE-AI-12 Value Realization Insights
  const ai12 = await callAction(handler, 'tok-u', { action: 'generate_value_realization_insights', ve_project_id: projectId });
  assert.equal(ai12.status, 200);
  assert.equal(ai12.json.data.insights.recommended_activities[0].phase, 'Phase 1 — Baseline');
  assert.equal(ai12.json.data.insights.recommended_activities[0].measurement_frequency, 'monthly');
  assert.equal(ai12.json.data.user_confirmation_required, true);
});

test('Phase 8 E2E: Complete Evidence -> Analytical Chain -> Financial Model -> Business Case Studio -> Realization + ENT-005 Quota + Stale-Run 409 Blocking', async () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  const veCfg = getVEConfigurationService();
  const segId = veCfg.listBusinessSectors()[0].segments[0].id;
  const semId = veCfg.listRevenueMotions().solution_engagement_motions[0].id;
  const cgmId = veCfg.listRevenueMotions().customer_growth_motions[0].id;
  const catId = veCfg.listSolutionDomains()[0].categories[0].id;
  const vdCode = veCfg.listValueDrivers()[0].value_driver_id;

  const db: Record<string, Row[]> = {
    ve_projects: [],
    ve_project_context_snapshots: [],
    ve_solution_profiles: [],
    ve_solution_capabilities: [],
    ve_solution_mappings: [],
    ve_workflow_steps: [],
    ve_workshops: [],
    ve_workshop_questions: [],
    ve_workshop_responses: [],
    ve_workshop_reports: [],
    ve_evidence: [],
    ve_evidence_links: [],
    ve_dimension_assessments: [],
    ve_business_problems: [],
    ve_root_causes: [],
    ve_business_impacts: [],
    ve_value_drivers: [],
    ve_value_driver_relationships: [],
    ve_value_hypotheses: [],
    ve_baselines_kpis: [],
    ve_assumptions: [],
    ve_financial_models: [],
    ve_benefit_streams: [],
    ve_cost_streams: [],
    ve_financial_scenarios: [],
    ve_financial_calculation_runs: [],
    ve_financial_sensitivities: [],
    ve_business_cases: [],
    ve_business_case_versions: [],
    ve_executive_communications: [],
    ve_realization_plans: [],
    ve_realization_activities: [],
    ve_realization_measurements: [],
    ve_ai_reasoning_runs: [],
    ve_impact_flags: [],
  };
  const signedUrls: string[] = [];

  const handler = loadVeEdgeHandler({
    db,
    authUsers: { 'tok-e2e': { id: userId, email: 'lead@atlas-enterprise.test' } },
    authorizedByUser: { [userId]: { authorized: true, org_id: orgId, organization_type: 'Enterprise' } },
    canViewProject: (uid, pid) => uid === userId && db.ve_projects.some((p) => p.id === pid),
    canEditProject: (uid, pid) => uid === userId && db.ve_projects.some((p) => p.id === pid),
    quotaLimitByOrg: { [orgId]: 1 },
    signedUrls,
    geminiResponder: (sys) => {
      if (sys.includes('VE-AI-03')) {
        return JSON.stringify({
          workshop_summary: 'Discovery workshop validated manual claim triage backlog.',
          customer_statements: ['Rework consumes 24 FTE hours weekly'],
          identified_findings: ['Manual Claims Triage Backlog'],
          potential_business_problems: [
            { problem_name: 'Manual Claims Triage Backlog', problem_description: 'Exceptions stall 3 days per batch.', affected_business_process: 'Claims Triage', priority: 'high', evidence_references: [], rationale: 'Verified in WS-01' },
          ],
          potential_root_causes: ['Unindexed OCR documents'],
          business_impact_observations: ['3-day SLA slippage'],
          evidence_gaps: [],
          contradictions: [],
          outstanding_questions: [],
          recommended_next_actions: [],
          evidence_references: [],
          confidence: 'medium',
          user_confirmation_required: true,
        });
      }
      if (sys.includes('VE-AI-10')) {
        return JSON.stringify({
          business_case_title: 'Vanguard Claims Modernization Business Case',
          target_initiative: 'Automated Adjudication Platform',
          purpose: 'Executive CapEx Authorization',
          executive_summary: {
            business_challenge: 'Escalating claims backlog',
            business_problem: 'Manual Claims Triage Backlog',
            root_cause: 'Unindexed OCR documents',
            proposed_solution_components: ['Intelligent Document Extraction'],
            strategic_conclusion: 'Strongly viable economic case.',
          },
          current_state_narrative: 'Analysts hand-key PDF packets.',
          process_change: { before_steps: ['Manual entry'], after_steps: ['Straight-through processing'] },
          business_objectives: ['Reduce cycle time by 40%'],
          value_driver_narrative: 'Labor efficiency & error elimination.',
          implementation_realization_plan_summary: {
            phase_1_baseline: 'Baseline queue KPIs',
            phase_2_deploy: 'Deploy OCR pipeline',
            phase_3_adopt: 'Train regional adjusters',
            phase_4_realize: 'Track monthly FTE hours saved',
            phase_5_optimize: 'Tune confidence thresholds',
          },
          executive_decision_page: {
            the_opportunity: 'Eliminate backlog',
            the_value: '$900K gross benefit',
            the_investment: '$250K TCO',
            key_decision_considerations: ['Adjudicator adoption SLA'],
          },
          review_status: 'draft',
          user_confirmation_required: true,
        });
      }
      if (sys.includes('VE-AI-11')) {
        return JSON.stringify({
          headline: 'CFO Approval Brief — Claims Modernization',
          executive_opening: 'Delivers fast payback within Year 1.',
          key_takeaways: ['Positive NPV', 'Sub-12-month payback'],
          audience_specific_value_narrative: 'Net cash positive from Year 1 onward.',
          financial_proof_points: ['ROI > 200%', 'TCO $250,000'],
          anticipated_objections_and_responses: [{ objection: 'Ramp risk', response: 'Phased 50/80/100 ramp modeled' }],
          recommended_next_steps: ['Sign Phase 1 deployment authorization'],
          confidence: 'high',
          user_confirmation_required: true,
        });
      }
      if (sys.includes('VE-AI-12')) {
        return JSON.stringify({
          realization_summary: '5-phase rollout with weekly claims throughput telemetry.',
          variance_assessment: 'Baseline established; ready for deployment.',
          recommended_activities: [
            {
              phase: 'Phase 1 — Baseline',
              activity_name: 'Capture 30-Day Triage Queue Telemetry',
              activity_description: 'Verify current cycle hours across 3 hubs.',
              suggested_owner_role: 'Claims Operations VP',
              milestone: true,
              measurement_frequency: 'weekly',
              risks: ['Legacy export throttling'],
            },
          ],
          telemetry_alerts: ['Track exception spillover rate'],
          optimization_recommendations: ['Enable automated routing rules'],
          user_confirmation_required: true,
        });
      }
      return JSON.stringify({ ok: true, user_confirmation_required: true });
    },
  });

  // 1. Create Project -> 14 workflow steps + 6 workshops
  const createRes = await callAction(handler, 'tok-e2e', {
    action: 'create_project',
    project_name: 'Vanguard Claims Modernization',
    customer_organization_name: 'Vanguard Mutual Group',
    customer_business_segment_id: segId,
    solution_engagement_motion_id: semId,
    customer_growth_motion_id: cgmId,
    primary_solution_category_id: catId,
  });
  assert.equal(createRes.status, 201);
  const projectId = createRes.json.data.project.id;
  assert.equal(db.ve_workflow_steps.length, 14);
  assert.equal(db.ve_workshops.length, 6);

  // 2. Solution Profile + Capability + Private Evidence Upload URL & Evidence record
  const spRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_solution_profile',
    ve_project_id: projectId,
    solution_name: 'Intelligent Claims Core',
    vendor_name: 'Vanguard Systems',
    solution_category_id: catId,
    profile_status: 'confirmed',
  });
  assert.ok(spRes.status === 200 || spRes.status === 201);

  const capRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_solution_capability',
    ve_project_id: projectId,
    capability_name: 'Automated Claims Extraction',
    validation_status: 'customer_confirmed',
  });
  assert.ok(capRes.status === 200 || capRes.status === 201);
  const capId = capRes.json.data.capability.id;

  const upUrlRes = await callAction(handler, 'tok-e2e', {
    action: 'create_evidence_upload_url',
    ve_project_id: projectId,
    file_name: 'claims_audit_q4.pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 204800,
  });
  assert.equal(upUrlRes.status, 200);
  assert.ok(upUrlRes.json.data.storage_path.startsWith(`${orgId}/${projectId}/`));

  const evRes = await callAction(handler, 'tok-e2e', {
    action: 'create_evidence',
    ve_project_id: projectId,
    evidence_name: 'Q4 Claims Audit Ledger',
    evidence_type: 'verified_evidence',
    validation_status: 'validated',
    storage_path: upUrlRes.json.data.storage_path,
  });
  assert.ok(evRes.status === 200 || evRes.status === 201);
  const evId = evRes.json.data.evidence.id;

  // 3. Discovery Workshop WS-01 -> Response -> AI Report -> Promote Finding into Business Problem
  const wsDetail = await callAction(handler, 'tok-e2e', {
    action: 'get_workshop_detail',
    ve_project_id: projectId,
    workshop_type: 'WS-01',
  });
  assert.equal(wsDetail.status, 200);
  const wsId = wsDetail.json.data.workshop.id;
  const q1 = wsDetail.json.data.questions[0];

  const respRes = await callAction(handler, 'tok-e2e', {
    action: 'save_workshop_response',
    ve_project_id: projectId,
    workshop_id: wsId,
    question_id: q1.id,
    response_text: 'Regional adjusters triage 14,000 packets manually each month.',
    response_status: 'confirmed',
  });
  assert.equal(respRes.status, 200);

  const wsAiRes = await callAction(handler, 'tok-e2e', {
    action: 'run_ai_workshop_analysis',
    ve_project_id: projectId,
    workshop_id: wsId,
  });
  assert.equal(wsAiRes.status, 200);
  assert.ok(wsAiRes.json.data.report.id);

  const promoteRes = await callAction(handler, 'tok-e2e', {
    action: 'promote_workshop_finding',
    ve_project_id: projectId,
    workshop_id: wsId,
    problem_name: 'Manual Claims Triage Backlog',
    problem_description: '14,000 packets require manual verification.',
    priority: 'high',
    validation_status: 'confirmed',
  });
  assert.ok(promoteRes.status === 200 || promoteRes.status === 201);
  const problemId = promoteRes.json.data.business_problem.id;

  // 4. Analytical Chain: Root Cause -> VE Dimension -> Business Impact -> Canonical Driver -> Mapping -> Hypothesis -> KPI & Assumption
  const rcRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_root_cause',
    ve_project_id: projectId,
    business_problem_id: problemId,
    root_cause_name: 'Unstructured PDF Ingestion',
    cause_category: 'system_technology',
  });
  assert.ok(rcRes.status === 200 || rcRes.status === 201);
  const rootCauseId = rcRes.json.data.root_cause.id;

  const dimRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_dimension_assessment',
    ve_project_id: projectId,
    dimension_id: 'VE-D01',
    relevance_level: 'high',
    priority_level: 'high',
    assessment_summary: 'Operational cost inefficiency across claims hubs.',
  });
  assert.equal(dimRes.status, 200);

  const impRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_business_impact',
    ve_project_id: projectId,
    business_problem_id: problemId,
    root_cause_id: rootCauseId,
    impact_name: 'Elevated Claims Processing Cost',
    impact_type: 'financial',
    related_dimension_id: 'VE-D01',
    severity: 'high',
  });
  assert.ok(impRes.status === 200 || impRes.status === 201);

  const drvRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_value_driver',
    ve_project_id: projectId,
    value_driver_code: vdCode,
    validation_status: 'confirmed',
  });
  assert.ok(drvRes.status === 200 || drvRes.status === 201);
  const valueDriverId = drvRes.json.data.value_driver.id;

  const mapRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_solution_mapping',
    ve_project_id: projectId,
    business_problem_id: problemId,
    root_cause_id: rootCauseId,
    solution_capability_id: capId,
    value_driver_id: valueDriverId,
    operational_improvement: 'Eliminates manual re-keying of claim packets',
    mapping_status: 'directly_addressed',
  });
  assert.ok(mapRes.status === 200 || mapRes.status === 201);

  const hypRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_value_hypothesis',
    ve_project_id: projectId,
    hypothesis_title: 'Reduce Claims Labor Cost by 35%',
    hypothesis_statement: 'OCR extraction saves 300k/yr full run-rate.',
    business_problem_id: problemId,
    root_cause_id: rootCauseId,
    solution_capability_id: capId,
    value_driver_id: valueDriverId,
    expected_direction: 'decrease',
  });
  assert.ok(hypRes.status === 200 || hypRes.status === 201);
  const hypId = hypRes.json.data.value_hypothesis.id;

  const revHyp = await callAction(handler, 'tok-e2e', {
    action: 'review_value_hypothesis',
    ve_project_id: projectId,
    hypothesis_id: hypId,
    review_status: 'accepted',
  });
  assert.equal(revHyp.status, 200);

  const kpiRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_baseline_kpi',
    ve_project_id: projectId,
    kpi_name: 'Cost per Processed Claim',
    kpi_level: 'level_2_operational',
    unit: 'USD',
    directionality: 'decrease_is_better',
    baseline_value: 28,
    target_value: 16,
    validation_status: 'validated',
    evidence_record_id: evId,
  });
  assert.ok(kpiRes.status === 200 || kpiRes.status === 201);

  // 5. Financial Model -> Streams -> Deterministic Calculation Run #1
  const fmRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_financial_model',
    ve_project_id: projectId,
    model_name: 'Claims Modernization Financial Model',
    reporting_currency: 'USD',
    analysis_period_count: 3,
    analysis_period_unit: 'year',
    annual_discount_rate: 0.1,
  });
  assert.ok(fmRes.status === 200 || fmRes.status === 201);
  const fmId = fmRes.json.data.financial_model.id;

  const bsRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_benefit_stream',
    ve_project_id: projectId,
    financial_model_id: fmId,
    value_driver_id: valueDriverId,
    hypothesis_id: hypId,
    benefit_name: 'Claims Labor Savings',
    benefit_type: 'BT-02',
    calculation_method_id: 'FM-001',
    calculation_inputs: { baseline_operating_cost: 600000, expected_operating_cost: 200000 },
    full_run_rate_value: 400000,
    ramp_profile: { '1': 0.5, '2': 1.0, '3': 1.0 },
  });
  assert.ok(bsRes.status === 200 || bsRes.status === 201);

  const csInitRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_cost_stream',
    ve_project_id: projectId,
    financial_model_id: fmId,
    cost_name: 'Implementation CapEx',
    cost_category: 'initial_investment',
    amount: 150000,
    start_period: 0,
    recurrence_type: 'one_time',
  });
  assert.ok(csInitRes.status === 200 || csInitRes.status === 201);
  const initCostId = csInitRes.json.data.cost_stream.id;

  const csRecRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_cost_stream',
    ve_project_id: projectId,
    financial_model_id: fmId,
    cost_name: 'Annual Platform Subscription',
    cost_category: 'recurring_cost',
    amount: 50000,
    start_period: 1,
    recurrence_type: 'recurring',
  });
  assert.ok(csRecRes.status === 200 || csRecRes.status === 201);

  const run1Res = await callAction(handler, 'tok-e2e', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectId,
    financial_model_id: fmId,
  });
  assert.equal(run1Res.status, 201);
  const run1Id = run1Res.json.data.calculation_run.id;
  assert.equal(run1Res.json.data.metrics.total_gross_benefits, 1000000);
  assert.equal(run1Res.json.data.metrics.total_tco, 300000);
  assert.ok(run1Res.json.data.calculation_run.validation_results.val_checks.length >= 20);
  assert.ok(run1Res.json.data.calculation_run.validation_results.rec_checks.length >= 10);

  // 6. Generate Business Case v1 + ENT-005 Archival Quota Verification
  const bcGenRes = await callAction(handler, 'tok-e2e', {
    action: 'generate_business_case',
    ve_project_id: projectId,
    calculation_run_id: run1Id,
    save_as_new: true,
  });
  assert.equal(bcGenRes.status, 200);
  const bcId = bcGenRes.json.data.saved_business_case.id;

  // Archive the only business case (org limit = 1)
  const archBcRes = await callAction(handler, 'tok-e2e', {
    action: 'review_business_case',
    ve_project_id: projectId,
    business_case_id: bcId,
    business_case_status: 'archived',
  });
  assert.equal(archBcRes.status, 200);

  const qStatus = await callAction(handler, 'tok-e2e', { action: 'get_quota_status' });
  assert.equal(qStatus.status, 200);
  assert.equal(qStatus.json.data.used, 1);
  assert.equal(qStatus.json.data.limit, 1);
  assert.equal(qStatus.json.data.allowed, false, 'Archived case must STILL count toward ENT-005 cap');

  const secondBcBlocked = await callAction(handler, 'tok-e2e', {
    action: 'upsert_business_case',
    ve_project_id: projectId,
    business_case_name: 'Second Case Over Cap',
    selected_calculation_run_id: run1Id,
  });
  assert.equal(secondBcBlocked.status, 429);
  assert.equal(secondBcBlocked.json.error.code, 'VE_QUOTA_EXCEEDED');

  // Reopen existing business case v1 (update with business_case_id allowed without extra quota)
  const reopenBc = await callAction(handler, 'tok-e2e', {
    action: 'review_business_case',
    ve_project_id: projectId,
    business_case_id: bcId,
    business_case_status: 'draft',
  });
  assert.equal(reopenBc.status, 200);

  // 7. Stale-Run Blocking: Edit Cost Stream -> Run #1 becomes stale -> 409 VE_VERSION_CONFLICT on downstream actions
  const costEdit = await callAction(handler, 'tok-e2e', {
    action: 'upsert_cost_stream',
    ve_project_id: projectId,
    cost_stream_id: initCostId,
    financial_model_id: fmId,
    cost_name: 'Implementation CapEx (Revised)',
    cost_category: 'initial_investment',
    amount: 175000,
    start_period: 0,
    recurrence_type: 'one_time',
  });
  assert.equal(costEdit.status, 200);

  for (const staleAction of [
    { action: 'generate_business_case', ve_project_id: projectId, calculation_run_id: run1Id },
    { action: 'upsert_business_case', ve_project_id: projectId, business_case_id: bcId, selected_calculation_run_id: run1Id },
    { action: 'review_business_case', ve_project_id: projectId, business_case_id: bcId, business_case_status: 'approved' },
    { action: 'generate_executive_communication', ve_project_id: projectId, business_case_id: bcId, calculation_run_id: run1Id, target_audience: 'CFO' },
  ]) {
    const conflict = await callAction(handler, 'tok-e2e', staleAction);
    assert.equal(conflict.status, 409, `Expected 409 VE_VERSION_CONFLICT for stale run on ${staleAction.action}`);
    assert.equal(conflict.json.error.code, 'VE_VERSION_CONFLICT');
  }

  // 8. Recalculate Run #2 -> Bump Business Case v2 -> Approve -> Executive Brief -> Realization Plan & Telemetry
  const run2Res = await callAction(handler, 'tok-e2e', {
    action: 'run_financial_model_calculation',
    ve_project_id: projectId,
    financial_model_id: fmId,
  });
  assert.equal(run2Res.status, 201);
  const run2Id = run2Res.json.data.calculation_run.id;

  const bcV2Res = await callAction(handler, 'tok-e2e', {
    action: 'upsert_business_case',
    ve_project_id: projectId,
    business_case_id: bcId,
    business_case_name: 'Vanguard Claims Modernization v2',
    selected_calculation_run_id: run2Id,
    business_case_status: 'in_review',
  });
  assert.equal(bcV2Res.status, 200);
  assert.equal(bcV2Res.json.data.business_case.current_version, 2);

  const approveV2 = await callAction(handler, 'tok-e2e', {
    action: 'review_business_case',
    ve_project_id: projectId,
    business_case_id: bcId,
    business_case_status: 'approved',
  });
  assert.equal(approveV2.status, 200);
  assert.equal(approveV2.json.data.business_case.business_case_status, 'approved');

  const execRes = await callAction(handler, 'tok-e2e', {
    action: 'generate_executive_communication',
    ve_project_id: projectId,
    business_case_id: bcId,
    calculation_run_id: run2Id,
    target_audience: 'CFO',
  });
  assert.equal(execRes.status, 201);
  const execAccept = await callAction(handler, 'tok-e2e', {
    action: 'review_executive_communication',
    ve_project_id: projectId,
    communication_id: execRes.json.data.communication.id,
    review_status: 'accepted',
  });
  assert.equal(execAccept.status, 200);

  const planRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_realization_plan',
    ve_project_id: projectId,
    business_case_id: bcId,
    plan_name: 'Vanguard 5-Phase Realization Plan',
    plan_status: 'active',
  });
  assert.equal(planRes.status, 201);
  const planId = planRes.json.data.realization_plan.id;

  const actRes = await callAction(handler, 'tok-e2e', {
    action: 'upsert_realization_activity',
    ve_project_id: projectId,
    realization_plan_id: planId,
    activity_name: 'Deploy OCR Triage Pipeline',
    activity_status: 'in_progress',
    milestone: true,
    measurement_frequency: 'monthly',
  });
  assert.equal(actRes.status, 201);

  const measRes = await callAction(handler, 'tok-e2e', {
    action: 'record_realization_measurement',
    ve_project_id: projectId,
    realization_activity_id: actRes.json.data.realization_activity.id,
    measurement_period: 'Month 1',
    target_value: 25000,
    actual_value: 27500,
    currency_code: 'USD',
  });
  assert.equal(measRes.status, 201);

  const realAiRes = await callAction(handler, 'tok-e2e', {
    action: 'generate_value_realization_insights',
    ve_project_id: projectId,
  });
  assert.equal(realAiRes.status, 200);
  assert.equal(realAiRes.json.data.user_confirmation_required, true);

  const hydrate = await callAction(handler, 'tok-e2e', { action: 'get_project', ve_project_id: projectId });
  assert.equal(hydrate.status, 200);
  assert.equal(hydrate.json.data.business_cases.length, 1);
  assert.equal(hydrate.json.data.business_case_versions.length, 2);
  assert.equal(hydrate.json.data.executive_communications.length, 1);
  assert.equal(hydrate.json.data.realization_plans.length, 1);
  assert.equal(hydrate.json.data.realization_activities.length, 1);
  assert.equal(hydrate.json.data.realization_measurements.length, 1);
});

test('Phase 8 Hygiene: VEUpcomingPhasePlaceholder removed, zero prohibited strings, and bundle synced', () => {
  assert.equal(fs.existsSync(PLACEHOLDER_PATH), false, 'VEUpcomingPhasePlaceholder.tsx must stay deleted');

  const appFiles: string[] = [
    MIGRATION_PATH,
    path.resolve(ROOT, 'supabase/functions/value-engineering/app.ts'),
  ];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        appFiles.push(full);
      }
    }
  };
  walk(path.resolve(ROOT, 'src/apps/revos/value-engineering'));

  const prohibited = [/ABC Pharmaceutical/i, /Clinical Trial/i];
  for (const file of appFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(content, /VEUpcomingPhasePlaceholder/, `Stale placeholder reference in ${file}`);
    for (const rx of prohibited) {
      assert.doesNotMatch(content, rx, `Prohibited fixture string ${rx} found in ${file}`);
    }
  }
});
