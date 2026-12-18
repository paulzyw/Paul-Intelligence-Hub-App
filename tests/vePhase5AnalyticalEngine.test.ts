import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import { getVEConfigurationService } from '../src/apps/revos/value-engineering/config';
import {
  computeRecommendedNextAction,
  detectValueDriverOverlaps,
  validateCausalChainCompleteness,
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

        // Enforce DB unique constraint on ve_value_driver_relationships
        if (table === 've_value_driver_relationships') {
          for (const item of items) {
            const duplicate = rows.some(
              (existing) =>
                existing.ve_project_id === item.ve_project_id &&
                existing.source_object_type === item.source_object_type &&
                existing.source_object_id === item.source_object_id &&
                existing.target_object_type === item.target_object_type &&
                existing.target_object_id === item.target_object_id
            );
            if (duplicate) {
              return {
                data: null,
                error: { message: 'duplicate key value violates unique constraint "uq_ve_vd_relationship"' },
              };
            }
          }
        }

        // Enforce DB unique constraint on ve_dimension_assessments
        if (table === 've_dimension_assessments') {
          for (const item of items) {
            const duplicate = rows.some(
              (existing) =>
                existing.ve_project_id === item.ve_project_id &&
                existing.dimension_id === item.dimension_id
            );
            if (duplicate) {
              return {
                data: null,
                error: { message: 'duplicate key value violates unique constraint "uq_ve_dimension_assessment"' },
              };
            }
          }
        }

        rows.push(...items);
        if (mode) return { data: items[0] || null, error: null };
        return { data: items, error: null };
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
                  promptTokenCount: 400,
                  candidatesTokenCount: 220,
                  thoughtsTokenCount: 0,
                  totalTokenCount: 620,
                },
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected import: ${id}`);
    },
  };

  vm.runInNewContext(code, sandbox, { filename: 'value-engineering-phase5-edge.cjs' });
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

function createBaseDb(): Record<string, Row[]> {
  return {
    ve_projects: [],
    ve_project_context_snapshots: [],
    ve_solution_profiles: [],
    ve_solution_capabilities: [],
    ve_workflow_steps: [],
    ve_workshops: [],
    ve_evidence: [],
    ve_evidence_links: [],
    ve_business_problems: [],
    ve_root_causes: [],
    ve_business_impacts: [],
    ve_dimension_assessments: [],
    ve_value_drivers: [],
    ve_solution_mappings: [],
    ve_value_driver_relationships: [],
    ve_value_hypotheses: [],
    ve_ai_reasoning_runs: [],
  };
}

test('Phase 5 Security & Isolation: unauthenticated (401) and cross-org / super_admin non-bypass (403/404) checks', async () => {
  const db = createBaseDb();
  const userA = '00000000-0000-0000-0000-000000000501';
  const superAdminOtherOrg = '00000000-0000-0000-0000-000000000502';
  const orgA = '00000000-0000-0000-0000-000000000601';
  const orgB = '00000000-0000-0000-0000-000000000602';

  const handler = loadVeEdgeHandler({
    db,
    authUsers: {
      'tok-a': { id: userA, email: 'owner@acme.test' },
      'tok-super-b': { id: superAdminOtherOrg, email: 'super@other.test' },
    },
    authorizedByUser: {
      [userA]: { authorized: true, org_id: orgA, membership_id: 'mem-a', role: 'enterprise_user' },
      [superAdminOtherOrg]: { authorized: true, org_id: orgB, membership_id: 'mem-b', role: 'super_admin' },
    },
    canViewProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    canEditProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
  });

  const created = await callAction(handler, 'tok-a', {
    action: 'create_project',
    project_name: 'Supply Chain Yard Scheduling',
    customer_organization_name: 'Metro Freight Network',
    customer_business_segment_id: 'CBS-IM-001',
    solution_engagement_motion_id: 'SEM-01',
    customer_growth_motion_id: 'CGM-02',
    primary_solution_category_id: 'DA-03',
  });
  assert.equal(created.status, 201);
  const projectId = created.json.data.project.id;

  const actionsToCheck = [
    { action: 'upsert_business_problem', ve_project_id: projectId, problem_name: 'Gate Backlog' },
    { action: 'upsert_root_cause', ve_project_id: projectId, business_problem_id: crypto.randomUUID(), root_cause_name: 'Manual Dispatch' },
    { action: 'upsert_value_driver', ve_project_id: projectId, value_driver_code: 'VD-OP-001' },
    { action: 'upsert_value_hypothesis', ve_project_id: projectId, hypothesis_title: 'Reduce Yard Dwell' },
  ];

  for (const body of actionsToCheck) {
    const unauth = await callAction(handler, null, body);
    assert.equal(unauth.status, 401, `Expected 401 for unauthenticated ${body.action}`);

    // Even super_admin in another organization gets rejected (no admin bypass)
    const crossUser = await callAction(handler, 'tok-super-b', body);
    assert.ok(
      crossUser.status === 403 || crossUser.status === 404,
      `Expected 403/404 for cross-org user on ${body.action}, got ${crossUser.status}`
    );
  }
});

test('Phase 5 Taxonomy & Baseline Integrity: canonical drivers/dimensions enforcement, idempotent causal edges, AI draft guardrails & step 8 progression', async () => {
  const db = createBaseDb();
  const userA = '00000000-0000-0000-0000-000000000511';
  const userB = '00000000-0000-0000-0000-000000000512';
  const orgA = '00000000-0000-0000-0000-000000000611';
  const orgB = '00000000-0000-0000-0000-000000000612';
  const fabricatedEvId = '88888888-8888-8888-8888-888888888888';

  let seededIds: {
    problemId?: string;
    rootCauseId?: string;
    capId?: string;
    driverId?: string;
    validEvId?: string;
  } = {};

  const handler = loadVeEdgeHandler({
    db,
    authUsers: {
      'tok-a': { id: userA, email: 'analyst@acme.test' },
      'tok-b': { id: userB, email: 'rival@beta.test' },
    },
    authorizedByUser: {
      [userA]: { authorized: true, org_id: orgA, membership_id: 'mem-a' },
      [userB]: { authorized: true, org_id: orgB, membership_id: 'mem-b' },
    },
    canViewProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    canEditProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    geminiResponder: (prompt) => {
      if (prompt.includes('VE-AI-03')) {
        return JSON.stringify({
          analysis_summary: 'Root cause hypothesis links manual spreadsheet planning to chronic dock bottlenecks.',
          candidate_root_causes: [
            {
              business_problem_id: seededIds.problemId,
              root_cause_name: 'Disconnected shift handoff sheets',
              root_cause_description: 'Supervisors track dock assignments in local spreadsheets.',
              cause_category: 'process',
              supporting_evidence_summary: 'Reported in operations intake.',
              contradictory_evidence_summary: '',
              evidence_references: [seededIds.validEvId, fabricatedEvId],
              confidence: 'medium',
            },
          ],
          investigation_questions: ['How often do two shifts overwrite dock schedules?'],
          evidence_gaps: ['Missing 30-day dock utilization audit export'],
          evidence_references: [fabricatedEvId],
          confidence: 'medium',
          user_confirmation_required: true,
        });
      }
      if (prompt.includes('VE-AI-05')) {
        return JSON.stringify({
          analysis_summary: 'Primary operational friction concentrates in VE-D01 and VE-D02.',
          recommended_dimensions: [
            {
              dimension_id: 'VE-D01',
              relevant_subdimension_ids: ['VE-D01-S01', 'VE-D99-BAD'],
              relevance_level: 'high',
              priority_level: 'high',
              assessment_summary: 'High cycle-time variability across regional docks.',
            },
            {
              dimension_id: 'VE-D99',
              relevant_subdimension_ids: [],
              relevance_level: 'high',
              priority_level: 'high',
              assessment_summary: 'Non-canonical dimension should be filtered out.',
            },
          ],
          candidate_business_impacts: [
            {
              business_problem_id: seededIds.problemId,
              root_cause_id: seededIds.rootCauseId,
              impact_name: 'Unplanned Overtime During Peak Dispatch',
              impact_description: 'Re-sequencing trailers manually increases shift overtime.',
              impact_type: 'financial',
              related_dimension_id: 'VE-D01',
              severity: 'high',
              recurrence: 'recurring',
              evidence_references: [seededIds.validEvId, fabricatedEvId],
              confidence: 'medium',
            },
          ],
          evidence_gaps: ['Verify hourly overtime rate from payroll export'],
          evidence_references: [fabricatedEvId],
          confidence: 'medium',
          user_confirmation_required: true,
        });
      }
      if (prompt.includes('VE-AI-07')) {
        return JSON.stringify({
          analysis_summary: 'Canonical value driver chain links Yard Telemetry to Process Productivity.',
          recommended_value_drivers: [
            {
              value_driver_code: 'VD-OP-001',
              rationale: 'Automated queue routing removes manual dispatch overhead.',
              related_dimension_ids: ['VE-D01', 'INVALID-DIM'],
              overlap_risk_with_codes: ['VD-OP-003', 'VD-CUSTOM-999'],
              confidence: 'medium',
            },
            {
              value_driver_code: 'VD-CUSTOM-INVALID',
              rationale: 'Should be stripped by canonical baseline validator.',
              related_dimension_ids: ['VE-D01'],
              overlap_risk_with_codes: [],
              confidence: 'low',
            },
          ],
          recommended_solution_mappings: [
            {
              business_problem_id: seededIds.problemId,
              root_cause_id: seededIds.rootCauseId,
              solution_capability_id: seededIds.capId,
              operational_improvement: 'Real-time dock slot auto-assignment',
              value_driver_code: 'VD-OP-001',
              expected_benefit_summary: 'Higher trailer turns per bay shift',
              mapping_status: 'proposed',
              rationale: 'Capability directly automates scheduling.',
            },
          ],
          double_counting_warnings: ['Avoid double-counting VD-OP-001 with VD-CO-001 labor savings.'],
          unaddressed_gaps: ['No carrier check-in latency baseline attached yet'],
          evidence_references: [fabricatedEvId],
          confidence: 'medium',
          user_confirmation_required: true,
        });
      }
      return JSON.stringify({
        analysis_summary: 'Draft hypothesis connects automated dock routing to higher dispatch throughput.',
        candidate_hypotheses: [
          {
            hypothesis_title: 'Increase Dock Throughput via Automated Slot Routing',
            hypothesis_statement:
              'If Automated Slot Routing replaces manual spreadsheets, then dispatcher hours per load decreases without unvalidated assumptions.',
            business_problem_id: seededIds.problemId,
            root_cause_id: seededIds.rootCauseId,
            solution_capability_id: seededIds.capId,
            value_driver_id: seededIds.driverId,
            related_kpi_name: 'Loads Dispatched per Planner Shift',
            expected_direction: 'increase',
            expected_improvement_summary: 'Higher daily trailer turn rate (target TBD after KPI baseline validation)',
            verification_criteria: 'Compare 60-day post-rollout TMS timestamps vs baseline logs.',
            required_assumptions: ['Carriers adopt pre-arrival portal check-in'],
            evidence_references: [seededIds.validEvId, fabricatedEvId],
            confidence: 'medium',
          },
        ],
        critical_validation_questions: ['What is the verified Q1 trailer turn baseline?'],
        evidence_references: [fabricatedEvId],
        confidence: 'medium',
        user_confirmation_required: true,
      });
    },
  });

  // Create Project A & Project B (for cross-project relationship injection checks)
  const projARes = await callAction(handler, 'tok-a', {
    action: 'create_project',
    project_name: 'Regional Hub Throughput Program',
    customer_organization_name: 'Metro Freight Network',
    customer_business_segment_id: 'CBS-IM-001',
    solution_engagement_motion_id: 'SEM-01',
    customer_growth_motion_id: 'CGM-02',
    primary_solution_category_id: 'DA-03',
    initial_solution_profile: { solution_name: 'YardCore Platform' },
  });
  const projectAId = projARes.json.data.project.id;

  const projBRes = await callAction(handler, 'tok-b', {
    action: 'create_project',
    project_name: 'Separate Org Project',
    customer_organization_name: 'Beta Logistics',
    customer_business_segment_id: 'CBS-IM-001',
    solution_engagement_motion_id: 'SEM-01',
    customer_growth_motion_id: 'CGM-02',
    primary_solution_category_id: 'DA-03',
  });
  const projectBId = projBRes.json.data.project.id;

  // Seed capability & problem in Project B to test cross-project tree node injection
  const foreignProb = await callAction(handler, 'tok-b', {
    action: 'upsert_business_problem',
    ve_project_id: projectBId,
    problem_name: 'Foreign Project Problem',
  });
  assert.equal(foreignProb.status, 201);
  const foreignProblemId = foreignProb.json.data.business_problem.id;

  // Seed valid evidence in Project A
  const evA = {
    id: crypto.randomUUID(),
    org_id: orgA,
    ve_project_id: projectAId,
    evidence_name: 'Q1 Yard Dispatch Audit',
    evidence_type: 'customer_reported',
    source_type: 'customer_document',
    validation_status: 'validated',
    confidence_level: 'high',
    created_by: userA,
  };
  db.ve_evidence.push(evA);
  seededIds.validEvId = evA.id;

  // Step 2: Capability in Project A
  const capRes = await callAction(handler, 'tok-a', {
    action: 'upsert_solution_capability',
    ve_project_id: projectAId,
    capability_name: 'Automated Dock Slot Routing',
    capability_description: 'Assigns inbound carriers dynamically based on live bay readiness.',
  });
  assert.equal(capRes.status, 200);
  seededIds.capId = capRes.json.data.capability.id;

  // Step 5: Problem validation (reject invalid dimension_ids)
  const badProbDim = await callAction(handler, 'tok-a', {
    action: 'upsert_business_problem',
    ve_project_id: projectAId,
    problem_name: 'Manual Dock Re-Sequencing',
    dimension_ids: ['VE-D99'],
  });
  assert.equal(badProbDim.status, 400);

  const probRes = await callAction(handler, 'tok-a', {
    action: 'upsert_business_problem',
    ve_project_id: projectAId,
    problem_name: 'Manual Dock Re-Sequencing Delays',
    affected_business_process: 'Outbound Yard Dispatch',
    dimension_ids: ['VE-D01', 'VE-D02'],
    priority: 'high',
  });
  assert.equal(probRes.status, 201);
  seededIds.problemId = probRes.json.data.business_problem.id;

  // Run VE-AI-03 & verify fabricated evidence IDs stripped + draft mode enforced
  const ai03 = await callAction(handler, 'tok-a', {
    action: 'run_ai_root_cause_analysis',
    ve_project_id: projectAId,
  });
  assert.equal(ai03.status, 200);
  assert.equal(ai03.json.data.user_confirmation_required, true);
  assert.deepEqual(ai03.json.data.analysis.evidence_references, []);
  assert.deepEqual(ai03.json.data.analysis.candidate_root_causes[0].evidence_references, [evA.id]);
  assert.equal(db.ve_root_causes.length, 0, 'VE-AI-03 must never auto-create confirmed root causes');

  // Create root cause manually -> auto-creates causal edge Problem -> Root Cause
  const rcRes = await callAction(handler, 'tok-a', {
    action: 'upsert_root_cause',
    ve_project_id: projectAId,
    business_problem_id: seededIds.problemId,
    root_cause_name: 'Disconnected spreadsheet dock scheduling',
    cause_category: 'process',
    validation_status: 'confirmed',
  });
  assert.equal(rcRes.status, 201);
  seededIds.rootCauseId = rcRes.json.data.root_cause.id;
  assert.equal(db.ve_value_driver_relationships.length, 1);

  // Step 6: Dimension assessment canonical validation
  const badDim = await callAction(handler, 'tok-a', {
    action: 'upsert_dimension_assessment',
    ve_project_id: projectAId,
    dimension_id: 'VE-CUSTOM-01',
  });
  assert.equal(badDim.status, 400);

  // Subdimension from VE-D02 submitted under VE-D01 must fail
  const wrongSubDim = await callAction(handler, 'tok-a', {
    action: 'upsert_dimension_assessment',
    ve_project_id: projectAId,
    dimension_id: 'VE-D01',
    relevant_subdimension_ids: ['VE-D02-S01'],
  });
  assert.equal(wrongSubDim.status, 400);

  const validDim = await callAction(handler, 'tok-a', {
    action: 'upsert_dimension_assessment',
    ve_project_id: projectAId,
    dimension_id: 'VE-D01',
    relevant_subdimension_ids: ['VE-D01-S01', 'VE-D01-S02'],
    relevance_level: 'high',
    priority_level: 'high',
    assessment_status: 'validated',
    assessment_summary: 'Verified manual scheduling turnaround variance.',
  });
  assert.equal(validDim.status, 200);
  assert.equal(validDim.json.data.dimension_assessment.dimension_id, 'VE-D01');

  // Run VE-AI-05 and verify invalid dimensions/subdimensions and fabricated evidence IDs stripped
  const ai05 = await callAction(handler, 'tok-a', {
    action: 'run_ai_impact_and_dimension_analysis',
    ve_project_id: projectAId,
  });
  assert.equal(ai05.status, 200);
  assert.equal(ai05.json.data.user_confirmation_required, true);
  assert.equal(ai05.json.data.analysis.recommended_dimensions.length, 1);
  assert.deepEqual(ai05.json.data.analysis.recommended_dimensions[0].relevant_subdimension_ids, ['VE-D01-S01']);
  assert.deepEqual(ai05.json.data.analysis.candidate_business_impacts[0].evidence_references, [evA.id]);
  assert.equal(db.ve_business_impacts.length, 0, 'VE-AI-05 must never auto-insert business impacts');

  const impRes = await callAction(handler, 'tok-a', {
    action: 'upsert_business_impact',
    ve_project_id: projectAId,
    business_problem_id: seededIds.problemId,
    root_cause_id: seededIds.rootCauseId,
    impact_name: 'Unplanned Dispatch Overtime',
    impact_type: 'financial',
    related_dimension_id: 'VE-D01',
    validation_status: 'confirmed',
  });
  assert.equal(impRes.status, 201);

  // Step 7: Canonical Value Driver enforcement (reject custom drivers)
  const customDriver = await callAction(handler, 'tok-a', {
    action: 'upsert_value_driver',
    ve_project_id: projectAId,
    value_driver_code: 'VD-CUSTOM-FREEFORM',
  });
  assert.equal(customDriver.status, 400);

  const validDriver = await callAction(handler, 'tok-a', {
    action: 'upsert_value_driver',
    ve_project_id: projectAId,
    value_driver_code: 'VD-OP-001',
    validation_status: 'confirmed',
  });
  assert.equal(validDriver.status, 201);
  assert.equal(validDriver.json.data.value_driver.driver_family_id, 'VD-F01');
  seededIds.driverId = validDriver.json.data.value_driver.id;

  // Idempotent causal edge creation when adding multiple solution mappings sharing (root_cause_id, solution_capability_id)
  const map1 = await callAction(handler, 'tok-a', {
    action: 'upsert_solution_mapping',
    ve_project_id: projectAId,
    business_problem_id: seededIds.problemId,
    root_cause_id: seededIds.rootCauseId,
    solution_capability_id: seededIds.capId,
    value_driver_id: seededIds.driverId,
    operational_improvement: 'Auto-assign outbound bay slots',
    mapping_status: 'directly_addressed',
  });
  assert.equal(map1.status, 201);

  const map2 = await callAction(handler, 'tok-a', {
    action: 'upsert_solution_mapping',
    ve_project_id: projectAId,
    business_problem_id: seededIds.problemId,
    root_cause_id: seededIds.rootCauseId,
    solution_capability_id: seededIds.capId,
    value_driver_id: seededIds.driverId,
    operational_improvement: 'Eliminate manual shift spreadsheet reconciliations',
    mapping_status: 'directly_addressed',
  });
  assert.equal(map2.status, 201);

  // Reject self-referencing & cross-project tree relationships
  const selfRel = await callAction(handler, 'tok-a', {
    action: 'upsert_value_driver_relationship',
    ve_project_id: projectAId,
    source_object_type: 'value_driver',
    source_object_id: seededIds.driverId,
    target_object_type: 'value_driver',
    target_object_id: seededIds.driverId,
    relationship_type: 'drives',
  });
  assert.equal(selfRel.status, 400);

  const crossProjRel = await callAction(handler, 'tok-a', {
    action: 'upsert_value_driver_relationship',
    ve_project_id: projectAId,
    source_object_type: 'business_problem',
    source_object_id: foreignProblemId,
    target_object_type: 'value_driver',
    target_object_id: seededIds.driverId,
    relationship_type: 'drives',
  });
  assert.ok(crossProjRel.status === 403 || crossProjRel.status === 404);

  // Run VE-AI-07 & verify non-canonical driver codes are stripped
  const ai07 = await callAction(handler, 'tok-a', {
    action: 'run_ai_value_driver_tree_analysis',
    ve_project_id: projectAId,
  });
  assert.equal(ai07.status, 200);
  assert.equal(ai07.json.data.user_confirmation_required, true);
  assert.equal(ai07.json.data.analysis.recommended_value_drivers.length, 1);
  assert.equal(ai07.json.data.analysis.recommended_value_drivers[0].value_driver_code, 'VD-OP-001');
  assert.deepEqual(ai07.json.data.analysis.recommended_value_drivers[0].related_dimension_ids, ['VE-D01']);
  assert.deepEqual(ai07.json.data.analysis.recommended_value_drivers[0].overlap_risk_with_codes, ['VD-OP-003']);

  // Step 8: VE-AI-08 & Human Hypothesis Review
  const ai08 = await callAction(handler, 'tok-a', {
    action: 'run_ai_value_hypothesis_analysis',
    ve_project_id: projectAId,
  });
  assert.equal(ai08.status, 200);
  assert.equal(ai08.json.data.user_confirmation_required, true);
  assert.deepEqual(ai08.json.data.analysis.candidate_hypotheses[0].evidence_references, [evA.id]);
  assert.equal(db.ve_value_hypotheses.length, 0, 'VE-AI-08 must keep drafts pending adoption');

  const hypCreate = await callAction(handler, 'tok-a', {
    action: 'upsert_value_hypothesis',
    ve_project_id: projectAId,
    hypothesis_title: 'Increase Dock Throughput via Automated Slot Routing',
    hypothesis_statement: 'Automated slot routing reduces manual planner coordination hours.',
    business_problem_id: seededIds.problemId,
    root_cause_id: seededIds.rootCauseId,
    solution_capability_id: seededIds.capId,
    value_driver_id: seededIds.driverId,
    validation_status: 'under_review',
    review_status: 'pending_review',
  });
  assert.equal(hypCreate.status, 201);
  const hypId = hypCreate.json.data.value_hypothesis.id;

  const hypAccept = await callAction(handler, 'tok-a', {
    action: 'review_value_hypothesis',
    ve_project_id: projectAId,
    hypothesis_id: hypId,
    review_status: 'accepted',
    confidence_level: 'high',
  });
  assert.equal(hypAccept.status, 200);
  assert.equal(hypAccept.json.data.value_hypothesis.review_status, 'accepted');
  assert.equal(hypAccept.json.data.value_hypothesis.validation_status, 'confirmed');

  // Marking step 8 completed transitions project phase cleanly to PHASE_2
  const stepDone = await callAction(handler, 'tok-a', {
    action: 'update_workflow_step_status',
    ve_project_id: projectAId,
    step_number: 8,
    workflow_status: 'completed',
  });
  assert.equal(stepDone.status, 200);

  const detailRes = await callAction(handler, 'tok-a', {
    action: 'get_project',
    ve_project_id: projectAId,
  });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.json.data.project.current_phase, 'PHASE_2');
  assert.equal(detailRes.json.data.business_problems.length, 1);
  assert.equal(detailRes.json.data.root_causes.length, 1);
  assert.equal(detailRes.json.data.business_impacts.length, 1);
  assert.equal(detailRes.json.data.dimension_assessments.length, 1);
  assert.equal(detailRes.json.data.value_drivers.length, 1);
  assert.equal(detailRes.json.data.solution_mappings.length, 2);
  assert.equal(detailRes.json.data.value_hypotheses.length, 1);
  assert.ok(detailRes.json.data.latest_ai_analytical_runs.length >= 4);
});

test('Phase 5 Frontend Helpers, Overlap Detection, Causal Chain Completeness & Fixture Cleanliness', () => {
  for (const stepNum of [5, 6, 7, 8] as const) {
    assert.equal(VE_STEP_UNLOCK_INFO[stepNum].unlockedInPhase, 'Phase 5 (Active)');
  }

  // Overlap detection across canonical value drivers (VD-OP-001 vs VD-OP-003 / VD-CO-001)
  const veConfig = getVEConfigurationService();
  const canonicalDrivers = veConfig.listValueDrivers();
  const warnings = detectValueDriverOverlaps(
    [
      {
        id: 'vd-1',
        org_id: 'o1',
        ve_project_id: 'p1',
        value_driver_code: 'VD-OP-001',
        value_driver_name: 'Process Productivity Improvement',
        value_driver_description: '',
        driver_family_id: 'VD-F01',
        related_dimension_ids: ['VE-D01'],
        validation_status: 'confirmed',
        updated_at: '',
      },
      {
        id: 'vd-2',
        org_id: 'o1',
        ve_project_id: 'p1',
        value_driver_code: 'VD-CO-001',
        value_driver_name: 'Direct Labor Cost Reduction',
        value_driver_description: '',
        driver_family_id: 'VD-F02',
        related_dimension_ids: ['VE-D02'],
        validation_status: 'confirmed',
        updated_at: '',
      },
    ],
    canonicalDrivers
  );
  assert.ok(warnings.length >= 1, 'Expected double-counting overlap warning for VD-OP-001 + VD-CO-001');

  // Progression through computeRecommendedNextAction from step_5 -> step_6 -> step_7 -> step_8
  const baseDetail: VEProjectDetailPayload = {
    project: {
      id: 'p1',
      org_id: 'o1',
      owner_membership_id: null,
      organizational_unit_id: null,
      created_by: 'u1',
      updated_by: null,
      project_name: 'Freight Hub Modernization',
      customer_organization_name: 'Metro Freight Network',
      customer_organization_reference: null,
      project_description: '',
      project_objective: 'Improve dock turnaround',
      customer_background: '',
      primary_opportunity_id: null,
      primary_opportunity_source: null,
      opportunity_context: {},
      customer_business_segment_id: 'CBS-IM-001',
      secondary_segment_ids: [],
      solution_engagement_motion_id: 'SEM-01',
      customer_growth_motion_id: 'CGM-02',
      primary_solution_category_id: 'DA-03',
      secondary_solution_category_ids: [],
      classification_status: 'confirmed',
      classification_source: 'manual',
      configuration_version: '1.0.0',
      current_context_version_id: null,
      current_phase: 'PHASE_2',
      workflow_status: 'in_progress',
      project_health: 'on_track',
      archived_at: null,
      archived_by: null,
      created_at: '',
      updated_at: '',
    },
    latest_snapshot: null,
    snapshots: [],
    solution_profile: {
      id: 'sp1',
      org_id: 'o1',
      ve_project_id: 'p1',
      solution_name: 'YardCore Platform',
      vendor_name: 'Metro Digital',
      solution_form: 'Cloud SaaS',
      deployment_model: 'Cloud',
      expected_operational_improvements: [],
      expected_business_benefits: [],
      profile_status: 'confirmed',
      version_number: 1,
      updated_at: '',
    },
    solution_capabilities: [
      {
        id: 'cap1',
        org_id: 'o1',
        ve_project_id: 'p1',
        capability_name: 'Automated Dock Slot Routing',
        capability_description: '',
        functional_mechanism: '',
        affected_business_process: 'Dispatch',
        expected_operational_improvement: '',
        validation_status: 'confirmed',
        updated_at: '',
      },
    ],
    workflow_steps: [],
    workshops: [
      {
        id: 'ws1',
        org_id: 'o1',
        ve_project_id: 'p1',
        workshop_type: 'WS-01',
        workshop_name: 'Business Context Discovery',
        description: '',
        status: 'completed',
        updated_at: '',
      },
    ],
    open_impact_flags: [],
    latest_ai_context_runs: [
      {
        id: 'ai-ctx-1',
        org_id: 'o1',
        ve_project_id: 'p1',
        reasoning_component_id: 'VE-AI-01',
        model_provider: 'google_gemini',
        model_identifier: 'gemini-3.1-flash-lite',
        prompt_version: '1.0',
        output_schema_version: '1.0',
        context_version_id: null,
        output_payload: null,
        output_status: 'completed',
        review_status: 'accepted',
        started_at: '',
        completed_at: '',
      },
    ],
    resolved_classification: {
      customer_business_segment: { status: 'determined', secondary_segments: [] },
      revenue_motion: { solution_engagement_motion_status: 'determined', customer_growth_motion_status: 'determined' },
      solution_category: { status: 'determined', secondary_categories: [] },
      missing_classifications: [],
      ready_for_discovery: true,
    },
    business_problems: [],
    root_causes: [],
    business_impacts: [],
    dimension_assessments: [],
    value_drivers: [],
    solution_mappings: [],
    value_hypotheses: [],
    counts: { evidence: 1, business_cases: 0 },
  };

  assert.equal(computeRecommendedNextAction(baseDetail).targetSection, 'step_5');

  const withStep5: VEProjectDetailPayload = {
    ...baseDetail,
    business_problems: [
      {
        id: 'bp1',
        org_id: 'o1',
        ve_project_id: 'p1',
        problem_name: 'Manual Dock Delays',
        problem_description: '',
        affected_business_process: 'Dispatch',
        priority: 'high',
        confidence_level: 'high',
        validation_status: 'confirmed',
        updated_at: '',
      },
    ],
    root_causes: [
      {
        id: 'rc1',
        org_id: 'o1',
        ve_project_id: 'p1',
        business_problem_id: 'bp1',
        root_cause_name: 'Disconnected shift spreadsheets',
        root_cause_description: '',
        cause_category: 'process',
        confidence_level: 'high',
        validation_status: 'confirmed',
        updated_at: '',
      },
    ],
  };
  assert.equal(computeRecommendedNextAction(withStep5).targetSection, 'step_6');

  const withStep6: VEProjectDetailPayload = {
    ...withStep5,
    dimension_assessments: [
      {
        id: 'da1',
        org_id: 'o1',
        ve_project_id: 'p1',
        dimension_id: 'VE-D01',
        relevant_subdimension_ids: ['VE-D01-S01'],
        relevance_level: 'high',
        priority_level: 'high',
        assessment_status: 'validated',
        assessment_summary: 'Verified turnaround variance.',
        reasoning_run_id: null,
        assessed_by: 'u1',
        assessed_at: '',
        created_at: '',
        updated_at: '',
      },
    ],
    business_impacts: [
      {
        id: 'bi1',
        org_id: 'o1',
        ve_project_id: 'p1',
        business_problem_id: 'bp1',
        root_cause_id: 'rc1',
        impact_name: 'Overtime Dispatch Hours',
        impact_description: '',
        impact_type: 'financial',
        related_dimension_id: 'VE-D01',
        related_kpi_id: null,
        impact_value: {},
        confidence_level: 'high',
        validation_status: 'confirmed',
        reasoning_run_id: null,
        created_at: '',
        updated_at: '',
      },
    ],
  };
  assert.equal(computeRecommendedNextAction(withStep6).targetSection, 'step_7');

  const withStep7: VEProjectDetailPayload = {
    ...withStep6,
    value_drivers: [
      {
        id: 'vd1',
        org_id: 'o1',
        ve_project_id: 'p1',
        value_driver_code: 'VD-OP-001',
        driver_family_id: 'VD-F01',
        value_driver_name: 'Process Productivity Improvement',
        value_driver_description: '',
        parent_value_driver_id: null,
        related_dimension_ids: ['VE-D01'],
        driver_category: 'Operational Efficiency',
        calculation_method_id: null,
        validation_status: 'confirmed',
        reasoning_run_id: null,
        created_at: '',
        updated_at: '',
      },
    ],
    solution_mappings: [
      {
        id: 'sm1',
        org_id: 'o1',
        ve_project_id: 'p1',
        business_problem_id: 'bp1',
        root_cause_id: 'rc1',
        solution_capability_id: 'cap1',
        operational_improvement: 'Auto-assign dock bays',
        value_driver_id: 'vd1',
        expected_benefit_summary: 'Reduce planner effort',
        mapping_status: 'directly_addressed',
        reasoning_run_id: null,
        user_confirmed_by: 'u1',
        confirmed_at: '',
        created_at: '',
        updated_at: '',
      },
    ],
  };
  assert.equal(computeRecommendedNextAction(withStep7).targetSection, 'step_8');

  // Verify completeness validator passes once accepted hypothesis is added
  const completeDetail: VEProjectDetailPayload = {
    ...withStep7,
    value_hypotheses: [
      {
        id: 'vh1',
        org_id: 'o1',
        ve_project_id: 'p1',
        hypothesis_title: 'Reduce Dispatch Effort',
        hypothesis_statement: 'Automated routing eliminates manual spreadsheets.',
        business_problem_id: 'bp1',
        root_cause_id: 'rc1',
        solution_capability_id: 'cap1',
        value_driver_id: 'vd1',
        related_kpi_id: null,
        expected_improvement: {},
        required_assumptions: ['Pre-arrival portal adoption'],
        confidence_level: 'high',
        validation_status: 'confirmed',
        review_status: 'accepted',
        reasoning_run_id: null,
        reviewed_by: 'u1',
        reviewed_at: '',
        created_at: '',
        updated_at: '',
      },
    ],
  };
  const completeness = validateCausalChainCompleteness(completeDetail);
  assert.equal(completeness.readyForQuantification, true);
  assert.equal(completeness.issues.length, 0);

  // Fixture cleanliness check across Phase 5 components and this test
  const forbiddenFixturePattern = new RegExp(['ABC Pharma', 'ceutical|Clinical ', 'Trial'].join(''), 'i');
  const phase5Files = [
    'src/apps/revos/value-engineering/ValueEngineeringModule.tsx',
    'src/apps/revos/value-engineering/components/VEProjectOverviewView.tsx',
    'src/apps/revos/value-engineering/components/VEBusinessProblemsRootCausesView.tsx',
    'src/apps/revos/value-engineering/components/VEBusinessImpactDimensionsView.tsx',
    'src/apps/revos/value-engineering/components/VEValueDriverTreeView.tsx',
    'src/apps/revos/value-engineering/components/VEValueHypothesesView.tsx',
    'tests/vePhase5AnalyticalEngine.test.ts',
  ];
  for (const rel of phase5Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(
      forbiddenFixturePattern.test(content),
      false,
      `Found prohibited PDF fixture text in ${rel}`
    );
  }
});
