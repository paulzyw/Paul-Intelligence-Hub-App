import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import {
  sanitizeEvidenceFileName,
  formatEvidenceTypeLabel,
  formatFileSize,
  computeRecommendedNextAction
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
    selectedColumnsLog?: Array<{ table: string; cols: string }>;
    signedStorageLog?: Array<{ op: string; path: string; expiresIn?: number }>;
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
        rows.push(...items);
        if (mode) return { data: items[0] || null, error: null };
        return { data: items, error: null };
      }
      if (op === 'update') {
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
      select(cols = '*', opts?: { count?: string; head?: boolean }) {
        if (options.selectedColumnsLog) {
          options.selectedColumnsLog.push({ table, cols });
        }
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
    storage: {
      from: (bucket: string) => ({
        async createSignedUploadUrl(objPath: string) {
          options.signedStorageLog?.push({ op: `upload:${bucket}`, path: objPath });
          return {
            data: {
              signedUrl: `https://mock.storage.local/upload/${objPath}`,
              token: 'signed-upload-token',
              path: objPath,
            },
            error: null,
          };
        },
        async createSignedUrl(objPath: string, expiresIn: number) {
          options.signedStorageLog?.push({ op: `download:${bucket}`, path: objPath, expiresIn });
          return {
            data: {
              signedUrl: `https://mock.storage.local/download/${objPath}?ttl=${expiresIn}`,
            },
            error: null,
          };
        },
      }),
    },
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
  selectedColumnsLog?: Array<{ table: string; cols: string }>;
  signedStorageLog?: Array<{ op: string; path: string; expiresIn?: number }>;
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
                  promptTokenCount: 300,
                  candidatesTokenCount: 150,
                  thoughtsTokenCount: 0,
                  totalTokenCount: 450,
                },
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected import: ${id}`);
    },
  };

  vm.runInNewContext(code, sandbox, { filename: 'value-engineering-phase4-edge.cjs' });
  assert.ok(capturedHandler);
  return capturedHandler!;
}

async function callAction(
  handler: (req: Request) => Promise<Response>,
  token: string,
  body: Record<string, any>
) {
  const req = new Request('https://mock.edge.local/functions/v1/value-engineering', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const res = await handler(req);
  const json = await res.json();
  return { status: res.status, json };
}

test('Phase 4 Edge Function: Step 2 Solution Profile, Capabilities & VE-AI-06 persist cleanly without category inference', async () => {
  const db: Record<string, Row[]> = {
    ve_projects: [],
    ve_solution_profiles: [],
    ve_solution_capabilities: [],
    ve_evidence: [],
    ve_evidence_links: [],
    ve_workflow_steps: [],
    ve_workshops: [],
    ve_ai_reasoning_runs: [],
  };

  const userA = '00000000-0000-0000-0000-0000000000a1';
  const orgA = '00000000-0000-0000-0000-0000000000b1';
  const fabricatedEvId = '99999999-9999-9999-9999-999999999999';

  const handler = loadVeEdgeHandler({
    db,
    authUsers: { 'tok-a': { id: userA, email: 'a@acme.test' } },
    authorizedByUser: {
      [userA]: { authorized: true, org_id: orgA, membership_id: 'mem-a' },
    },
    canViewProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    canEditProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    geminiResponder: (prompt) => {
      if (prompt.includes('VE-AI-06')) {
        return JSON.stringify({
          analysis_summary: 'Verified telemetry connector capability documented; forecasting claims need proof.',
          documented_capabilities: ['Real-time machine telemetry ingestion'],
          unsupported_claims: ['Predictive anomaly lead time lacks customer baseline artifact'],
          capability_gaps: ['Missing ERP integration spec'],
          potential_problem_alignment: ['May help surface equipment stalls earlier once connected'],
          verification_questions: ['What data sampling cadence does the controller support?'],
          evidence_references: [fabricatedEvId],
          confidence: 'medium',
          recommended_actions: ['Attach technical interface specification'],
          user_confirmation_required: true,
        });
      }
      return '{}';
    },
  });

  const created = await callAction(handler, 'tok-a', {
    action: 'create_project',
    project_name: 'Plant Reliability Initiative',
    customer_organization_name: 'Northbridge Manufacturing',
    customer_business_segment_id: 'CBS-IM-001',
    solution_engagement_motion_id: 'SEM-01',
    customer_growth_motion_id: 'CGM-02',
    primary_solution_category_id: 'DA-03',
  });
  assert.equal(created.status, 201);
  const projectId = created.json.data.project.id;

  const profileRes = await callAction(handler, 'tok-a', {
    action: 'upsert_solution_profile',
    ve_project_id: projectId,
    solution_name: 'PlantPulse Telemetry Core',
    vendor_name: 'Northbridge Digital',
    solution_form: 'Cloud SaaS + Edge Gateway',
    deployment_model: 'Hybrid VPC',
    expected_operational_improvements: ['Faster shift handoff escalation'],
    expected_business_benefits: ['Avoided unplanned downtime cost'],
    profile_status: 'in_review',
  });
  assert.equal(profileRes.status, 200);
  assert.equal(profileRes.json.data.solution_profile.solution_name, 'PlantPulse Telemetry Core');
  assert.equal(profileRes.json.data.solution_profile.version_number, 1);

  const capRes = await callAction(handler, 'tok-a', {
    action: 'upsert_solution_capability',
    ve_project_id: projectId,
    capability_name: 'Automated Sensor Anomaly Alerting',
    capability_description: 'Streams edge sensor thresholds to maintenance queues.',
    functional_mechanism: 'Streaming threshold evaluation',
    affected_business_process: 'Plant Maintenance Operations',
    expected_operational_improvement: 'Faster exception escalation',
    validation_status: 'user_provided',
  });
  assert.equal(capRes.status, 200);
  const capId = capRes.json.data.capability.id;
  assert.equal(capRes.json.data.capability.validation_status, 'user_provided');

  // Run VE-AI-06 and verify fabricated evidence ID is stripped
  const aiRes = await callAction(handler, 'tok-a', {
    action: 'run_ai_solution_analysis',
    ve_project_id: projectId,
  });
  assert.equal(aiRes.status, 200);
  assert.equal(aiRes.json.data.user_confirmation_required, true);
  assert.deepEqual(aiRes.json.data.analysis.evidence_references, []);

  // Verify get_project reloads latest_ai_solution_runs cleanly
  const projDetail = await callAction(handler, 'tok-a', {
    action: 'get_project',
    ve_project_id: projectId,
  });
  assert.equal(projDetail.status, 200);
  assert.equal(projDetail.json.data.latest_ai_solution_runs.length, 1);
  assert.equal(projDetail.json.data.solution_capabilities.length, 1);

  // Delete capability cleans up record
  const delRes = await callAction(handler, 'tok-a', {
    action: 'delete_solution_capability',
    ve_project_id: projectId,
    capability_id: capId,
  });
  assert.equal(delRes.status, 200);
  assert.equal(delRes.json.data.deleted, true);
});

test('Phase 4 Edge Function: Private ve-evidence upload/download security, validation independence, and non-workshop object linking', async () => {
  const db: Record<string, Row[]> = {
    ve_projects: [],
    ve_solution_profiles: [],
    ve_solution_capabilities: [],
    ve_evidence: [],
    ve_evidence_links: [],
    ve_workflow_steps: [],
    ve_workshops: [],
  };
  const selectedColumnsLog: Array<{ table: string; cols: string }> = [];
  const signedStorageLog: Array<{ op: string; path: string; expiresIn?: number }> = [];

  const userA = '00000000-0000-0000-0000-0000000000a2';
  const userB = '00000000-0000-0000-0000-0000000000b2';
  const orgA = '00000000-0000-0000-0000-0000000000e1';
  const orgB = '00000000-0000-0000-0000-0000000000e2';

  const handler = loadVeEdgeHandler({
    db,
    authUsers: {
      'tok-a': { id: userA, email: 'a@acme.test' },
      'tok-b': { id: userB, email: 'b@rival.test' },
    },
    authorizedByUser: {
      [userA]: { authorized: true, org_id: orgA, membership_id: 'mem-a' },
      [userB]: { authorized: true, org_id: orgB, membership_id: 'mem-b' },
    },
    canViewProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    canEditProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    selectedColumnsLog,
    signedStorageLog,
  });

  const created = await callAction(handler, 'tok-a', {
    action: 'create_project',
    project_name: 'Logistics Visibility Assessment',
    customer_organization_name: 'Harbor Freight Partners',
    initial_solution_profile: { solution_name: 'FleetWatch Hub' },
  });
  const projectId = created.json.data.project.id;

  const capRes = await callAction(handler, 'tok-a', {
    action: 'upsert_solution_capability',
    ve_project_id: projectId,
    capability_name: 'Port Exception Feed',
  });
  const capId = capRes.json.data.capability.id;

  // Reject disallowed MIME types and oversized payloads
  const badMime = await callAction(handler, 'tok-a', {
    action: 'create_evidence_upload_url',
    ve_project_id: projectId,
    file_name: 'malware.exe',
    mime_type: 'application/x-msdownload',
    file_size_bytes: 1024,
  });
  assert.equal(badMime.status, 400);

  const tooLarge = await callAction(handler, 'tok-a', {
    action: 'create_evidence_upload_url',
    ve_project_id: projectId,
    file_name: 'huge.pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 25 * 1024 * 1024,
  });
  assert.equal(tooLarge.status, 400);

  // Valid upload URL scopes strictly under {org_id}/{ve_project_id}/{evidence_id}/{filename}
  const uploadUrlRes = await callAction(handler, 'tok-a', {
    action: 'create_evidence_upload_url',
    ve_project_id: projectId,
    file_name: '../ops-telemetry report (Q1).pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 245000,
  });
  assert.equal(uploadUrlRes.status, 200);
  const { evidence_id: preId, storage_path: storagePath, file_name: cleanName } = uploadUrlRes.json.data;
  assert.ok(storagePath.startsWith(`${orgA}/${projectId}/${preId}/`));
  assert.equal(cleanName.includes('..'), false);

  // Reject forged cross-org path in create_evidence
  const forgedEv = await callAction(handler, 'tok-a', {
    action: 'create_evidence',
    ve_project_id: projectId,
    evidence_name: 'Forged Path Attempt',
    evidence_type: 'verified_evidence',
    storage_path: `${orgB}/${projectId}/${preId}/secret.pdf`,
  });
  assert.equal(forgedEv.status, 400);

  // Create evidence linked directly to solution_capability (verify target table selects 'id' only, not non-existent workshop_id)
  const evCreate = await callAction(handler, 'tok-a', {
    action: 'create_evidence',
    ve_project_id: projectId,
    evidence_id: preId,
    evidence_name: 'Q1 Port Telemetry Audit',
    evidence_type: 'customer_reported',
    validation_status: 'unreviewed',
    confidence_level: 'medium',
    storage_path: storagePath,
    original_file_name: cleanName,
    mime_type: 'application/pdf',
    file_size_bytes: 245000,
    link_target: {
      related_object_type: 'solution_capability',
      related_object_id: capId,
      relationship_type: 'validates',
    },
  });
  assert.equal(evCreate.status, 201);
  assert.equal(evCreate.json.data.evidence.evidence_type, 'customer_reported');
  assert.equal(evCreate.json.data.evidence.validation_status, 'unreviewed');
  assert.ok(evCreate.json.data.link);
  const capSelects = selectedColumnsLog.filter((entry) => entry.table === 've_solution_capabilities');
  assert.ok(capSelects.every((entry) => !entry.cols.includes('workshop_id')));

  // Short-lived download URL (300s) + independent validation status governance
  const dlRes = await callAction(handler, 'tok-a', {
    action: 'get_evidence_download_url',
    ve_project_id: projectId,
    evidence_id: preId,
  });
  assert.equal(dlRes.status, 200);
  assert.equal(dlRes.json.data.expires_in_seconds, 300);

  const valRes = await callAction(handler, 'tok-a', {
    action: 'validate_evidence',
    ve_project_id: projectId,
    evidence_id: preId,
    validation_status: 'validated',
    confidence_level: 'high',
    confidence_rationale: 'Reconciled against operations export.',
  });
  assert.equal(valRes.status, 200);
  assert.equal(valRes.json.data.evidence.validation_status, 'validated');
  assert.equal(valRes.json.data.evidence.evidence_type, 'customer_reported');

  // Cross-org user B cannot view or download A's evidence
  const crossAccess = await callAction(handler, 'tok-b', {
    action: 'get_evidence_download_url',
    ve_project_id: projectId,
    evidence_id: preId,
  });
  assert.equal(crossAccess.status, 404);
});

test('Phase 4 Edge Function: Discovery Workshops WS-01..WS-06 seeding, metrics, VE-AI-02..04, report review & problem promotion', async () => {
  const db: Record<string, Row[]> = {
    ve_projects: [],
    ve_workflow_steps: [],
    ve_workshops: [],
    ve_workshop_questions: [],
    ve_workshop_responses: [],
    ve_workshop_reports: [],
    ve_evidence: [],
    ve_evidence_links: [],
    ve_business_problems: [],
    ve_ai_reasoning_runs: [],
  };

  const userA = '00000000-0000-0000-0000-0000000000a3';
  const orgA = '00000000-0000-0000-0000-0000000000f1';

  const handler = loadVeEdgeHandler({
    db,
    authUsers: { 'tok-a': { id: userA, email: 'a@acme.test' } },
    authorizedByUser: {
      [userA]: { authorized: true, org_id: orgA, membership_id: 'mem-a' },
    },
    canViewProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    canEditProject: (uid, pid) => db.ve_projects.some((p) => p.id === pid && p.created_by === uid),
    geminiResponder: (prompt) => {
      if (prompt.includes('VE-AI-02')) {
        return JSON.stringify({
          analysis_summary: 'Customer described manual escalation bottlenecks without frequency quantification.',
          follow_up_questions: [
            {
              question_text: 'How many labor hours per week are spent reconciling exception queues?',
              question_description: 'Quantifies operational effort baseline.',
              question_type: 'numeric',
              why_it_matters: 'Separates anecdotal effort claims from measurable KPI baselines.',
              target_gap: 'Missing weekly reconciliation effort hours',
            },
          ],
          priority_evidence_gaps: ['No time-tracking export uploaded yet'],
          contradictions: [],
          confidence: 'medium',
          user_confirmation_required: true,
        });
      }
      return JSON.stringify({
        workshop_summary: 'WS-02 surfaced recurring manual order exception handling across regional desks.',
        customer_statements: ['Regional coordinators spend shifts manually checking spreadsheets.'],
        identified_findings: ['High manual touch rate per exception order'],
        potential_business_problems: [
          {
            problem_name: 'Manual Exception Reconciliation Bottleneck',
            problem_description: 'Regional desks manually cross-check disconnected logs on every exception.',
            affected_business_process: 'Order Exception Management',
            priority: 'high',
            evidence_references: [],
            rationale: 'Reported during WS-02; awaits quantitative log verification.',
          },
        ],
        potential_root_causes: ['Disconnected regional tracking spreadsheets'],
        business_impact_observations: ['Increased turnaround delay for exception resolution'],
        evidence_gaps: ['Quantitative exception volume report still required'],
        contradictions: [],
        outstanding_questions: ['What share of exceptions trigger rework?'],
        recommended_next_actions: ['Promote confirmed problem and collect 90-day log export'],
        evidence_references: [],
        confidence: 'medium',
        user_confirmation_required: true,
      });
    },
  });

  const created = await callAction(handler, 'tok-a', {
    action: 'create_project',
    project_name: 'Order Operations Modernization',
    customer_organization_name: 'Summit Distribution Co',
    customer_business_segment_id: 'CBS-TL-001',
    solution_engagement_motion_id: 'SEM-01',
    customer_growth_motion_id: 'CGM-01',
    primary_solution_category_id: 'EA-01',
  });
  assert.equal(created.status, 201);
  const projectId = created.json.data.project.id;

  // Opening WS-02 lazily seeds standard WS-02 questions
  const ws2Detail = await callAction(handler, 'tok-a', {
    action: 'get_workshop_detail',
    ve_project_id: projectId,
    workshop_type: 'WS-02',
  });
  assert.equal(ws2Detail.status, 200);
  const ws2Id = ws2Detail.json.data.workshop.id;
  const q1 = ws2Detail.json.data.questions[0];
  assert.ok(q1);

  // Saving response updates questionnaire_completion while still marking critical_gap_count when un-evidenced
  const saveResp = await callAction(handler, 'tok-a', {
    action: 'save_workshop_response',
    ve_project_id: projectId,
    workshop_id: ws2Id,
    question_id: q1.id,
    response_text: 'Coordinators reconcile mismatched shipment manifests manually every morning.',
    response_status: 'submitted',
  });
  assert.equal(saveResp.status, 200);
  assert.ok(saveResp.json.data.workshop.questionnaire_completion > 0);
  assert.equal(saveResp.json.data.workshop.evidence_completeness, 'insufficient');
  assert.ok(saveResp.json.data.workshop.critical_gap_count > 0);

  // Run VE-AI-02 follow-ups & add curated question to workshop
  const aiQ = await callAction(handler, 'tok-a', {
    action: 'run_ai_workshop_questions',
    ve_project_id: projectId,
    workshop_id: ws2Id,
  });
  assert.equal(aiQ.status, 200);
  assert.equal(aiQ.json.data.recommendations.follow_up_questions.length, 1);

  const fq = aiQ.json.data.recommendations.follow_up_questions[0];
  const addedQ = await callAction(handler, 'tok-a', {
    action: 'add_workshop_followup_question',
    ve_project_id: projectId,
    workshop_id: ws2Id,
    question_text: fq.question_text,
    question_type: fq.question_type,
    why_it_matters: fq.why_it_matters,
    target_gap: fq.target_gap,
    reasoning_run_id: aiQ.json.data.reasoning_run.id,
  });
  assert.equal(addedQ.status, 201);
  assert.equal(addedQ.json.data.question.question_level, 'ai_follow_up');

  // Run VE-AI-03 synthesis -> creates pending_review report, then human accepts & promotes problem
  const aiSyn = await callAction(handler, 'tok-a', {
    action: 'run_ai_workshop_analysis',
    ve_project_id: projectId,
    workshop_id: ws2Id,
    component_id: 'VE-AI-03',
  });
  assert.equal(aiSyn.status, 200);
  assert.equal(aiSyn.json.data.report.review_status, 'pending_review');
  assert.equal(aiSyn.json.data.report.report_version, 1);

  const rev = await callAction(handler, 'tok-a', {
    action: 'review_workshop_report',
    ve_project_id: projectId,
    report_id: aiSyn.json.data.report.id,
    review_status: 'accepted',
  });
  assert.equal(rev.status, 200);
  assert.equal(rev.json.data.report.review_status, 'accepted');

  const cand = aiSyn.json.data.analysis.potential_business_problems[0];
  const promoted = await callAction(handler, 'tok-a', {
    action: 'promote_workshop_finding',
    ve_project_id: projectId,
    workshop_id: ws2Id,
    problem_name: cand.problem_name,
    problem_description: cand.problem_description,
    affected_business_process: cand.affected_business_process,
    priority: cand.priority,
    validation_status: 'customer_reported',
    reasoning_run_id: aiSyn.json.data.reasoning_run.id,
  });
  assert.equal(promoted.status, 201);
  assert.equal(promoted.json.data.business_problem.validation_status, 'customer_reported');

  // Complete workshop cleanly even when documented evidence gaps remain open
  const completed = await callAction(handler, 'tok-a', {
    action: 'complete_workshop',
    ve_project_id: projectId,
    workshop_id: ws2Id,
  });
  assert.equal(completed.status, 200);
  assert.equal(completed.json.data.workshop.status, 'completed');
  assert.ok(completed.json.data.workshop.critical_gap_count > 0);
});

test('Phase 4 Frontend helpers & workspace roadmap checks stay clean and fixture-free', () => {
  assert.equal(sanitizeEvidenceFileName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeEvidenceFileName('Customer Metrics (2026).csv'), 'Customer_Metrics_2026_.csv');
  assert.equal(formatEvidenceTypeLabel('documented_solution_capability'), 'Documented Capability');
  assert.equal(formatFileSize(2048), '2.0 KB');

  assert.equal(VE_STEP_UNLOCK_INFO[2].unlockedInPhase, 'Phase 4 (Active)');
  assert.equal(VE_STEP_UNLOCK_INFO[3].unlockedInPhase, 'Phase 4 (Active)');
  assert.equal(VE_STEP_UNLOCK_INFO[4].unlockedInPhase, 'Phase 4 (Active)');

  const mockDetail = {
    project: {
      id: 'p1',
      org_id: 'o1',
      owner_membership_id: null,
      organizational_unit_id: null,
      created_by: 'u1',
      updated_by: null,
      project_name: 'Logistics Optimization',
      customer_organization_name: 'Summit Co',
      customer_organization_reference: null,
      project_description: '',
      project_objective: 'Reduce exception backlog.',
      customer_background: '',
      primary_opportunity_id: null,
      primary_opportunity_source: null,
      opportunity_context: {},
      customer_business_segment_id: 'cbs_wholesale_distribution',
      secondary_segment_ids: [],
      solution_engagement_motion_id: 'sem_digital_solution_selling',
      customer_growth_motion_id: 'cgm_new_customer_acquisition',
      primary_solution_category_id: 'sc_supply_chain_control_tower',
      secondary_solution_category_ids: [],
      classification_status: 'confirmed',
      classification_source: 'manual',
      configuration_version: '1.0.0',
      current_context_version_id: null,
      current_phase: 'PHASE_1',
      workflow_status: 'in_progress',
      project_health: 'on_track',
      archived_at: null,
      archived_by: null,
      created_at: '',
      updated_at: '',
    },
    latest_snapshot: null,
    snapshots: [],
    solution_profile: null,
    solution_capabilities: [],
    workflow_steps: [],
    workshops: [
      {
        id: 'ws1',
        org_id: 'o1',
        ve_project_id: 'p1',
        workshop_type: 'WS-01',
        workshop_name: 'Business Context Discovery',
        description: '',
        status: 'not_started',
        updated_at: '',
      },
    ],
    open_impact_flags: [],
    latest_ai_context_runs: [
      {
        id: 'r1',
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
        review_status: 'pending_review',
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
    counts: { evidence: 0, business_cases: 0 },
  } as VEProjectDetailPayload;

  assert.equal(computeRecommendedNextAction(mockDetail).targetSection, 'step_2');

  const phase4Components = [
    'src/apps/revos/value-engineering/components/VESolutionDefinitionView.tsx',
    'src/apps/revos/value-engineering/components/VEEvidenceRepositoryView.tsx',
    'src/apps/revos/value-engineering/components/VEEvidenceAttachModal.tsx',
    'src/apps/revos/value-engineering/components/VEDiscoveryWorkshopsView.tsx',
  ];
  for (const rel of phase4Components) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(/ABC Pharmaceutical|Clinical Trial/i.test(content), false, `Found PDF fixture text in ${rel}`);
  }

  const attachModalCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/value-engineering/components/VEEvidenceAttachModal.tsx'),
    'utf8'
  );
  assert.ok(attachModalCode.includes('createPortal(modalContent, document.body)'));
  assert.ok(attachModalCode.includes('Project Evidence'));
  assert.equal(attachModalCode.includes('Attach Project Evidence'), false);
  assert.ok(attachModalCode.includes("'Save Evidence'"));
  assert.equal(attachModalCode.includes('Save & Attach Evidence'), false);
  assert.ok(attachModalCode.includes('Max 2 MB'));
  assert.ok(attachModalCode.includes('!selectedFile && !evidenceDescription.trim()'));
  assert.equal(attachModalCode.includes('20 MB'), false);

  const veServiceCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/value-engineering/services/valueEngineeringService.ts'),
    'utf8'
  );
  assert.ok(veServiceCode.includes('VE_EVIDENCE_MAX_BYTES = 2 * 1024 * 1024'));
});
