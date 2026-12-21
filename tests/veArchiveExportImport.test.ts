import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import {
  VE_ARCHIVE_EXTENSION,
  VE_ARCHIVE_FORMAT,
  buildVeArchiveBundle,
  buildVeArchiveFilename,
  countBusinessCasesRequiredForImport,
  exportVeProjectsViaAuthenticatedClient,
  exportVeProjectsViaBackend,
  importVeProjectsViaAuthenticatedClient,
  importVeProjectsViaBackend,
  isUnsupportedVeArchiveActionError,
  parseAndVerifyVeArchive,
  resolveImportedVeProjectName,
  scrubVeProjectGraph,
  serializeVeArchive
} from '../src/apps/revos/value-engineering/services/veArchiveService';
import {
  VEClientError,
  valueEngineeringService
} from '../src/apps/revos/value-engineering/services/valueEngineeringService';

type Row = Record<string, any>;

const EDGE_FN_PATH = path.resolve(
  process.cwd(),
  'supabase/functions/value-engineering/index.ts'
);

function createMockSupabaseClient(
  db: Record<string, Row[]>,
  storageBucket: Map<string, { bytes: Uint8Array; contentType: string }>,
  options: {
    authUsers: Record<string, { id: string; email: string }>;
    callerUserId?: string | null;
    authorizedByUser?: Record<
      string,
      {
        authorized: boolean;
        org_id?: string;
        membership_id?: string;
        organizational_unit_id?: string;
        code?: string;
        http_status?: number;
        message?: string;
      }
    >;
    canViewProject?: (userId: string | null, projectId: string) => boolean;
    canEditProject?: (userId: string | null, projectId: string) => boolean;
    canInsertInOrg?: (userId: string | null, orgId: string) => boolean;
    quotaLimitByOrg?: Record<string, number>;
    failInsertOnTable?: string | null;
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
        if (options.failInsertOnTable && table === options.failInsertOnTable) {
          return { data: null, error: { message: `Simulated insert failure on ${table}` } };
        }
        const items = (Array.isArray(payload) ? payload : [payload]).map((r) => ({
          id: r.id || crypto.randomUUID(),
          created_at: r.created_at || new Date().toISOString(),
          updated_at: r.updated_at || new Date().toISOString(),
          ...r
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
      if (mode === 'single') {
        return { data: matched[0] || null, error: matched[0] ? null : { message: 'Not found' } };
      }
      if (mode === 'maybeSingle') {
        return { data: matched[0] || null, error: null };
      }
      return { data: matched.map((r) => JSON.parse(JSON.stringify(r))), error: null, count: totalCount };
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
      then: (resolve: any, reject: any) => exec().then(resolve, reject)
    };
    return builder;
  };

  return {
    auth: {
      async getUser(token?: string) {
        if (!token && options.callerUserId) {
          const matchedUser = Object.values(options.authUsers).find(
            (u) => u.id === options.callerUserId
          );
          if (matchedUser) return { data: { user: matchedUser }, error: null };
        }
        const user = token ? options.authUsers[token] : undefined;
        if (!user) return { data: { user: null }, error: { message: 'Invalid token' } };
        return { data: { user }, error: null };
      }
    },
    storage: {
      from(_bucket: string) {
        return {
          async download(storagePath: string) {
            const entry = storageBucket.get(storagePath);
            if (!entry) return { data: null, error: { message: 'Not found' } };
            return {
              data: new Blob([entry.bytes], { type: entry.contentType }),
              error: null
            };
          },
          async upload(storagePath: string, data: Uint8Array, opts?: { contentType?: string }) {
            storageBucket.set(storagePath, {
              bytes: new Uint8Array(data),
              contentType: opts?.contentType || 'application/octet-stream'
            });
            return { data: { path: storagePath }, error: null };
          },
          async remove(paths: string[]) {
            for (const p of paths) {
              storageBucket.delete(p);
            }
            return { data: null, error: null };
          }
        };
      }
    },
    from: (table: string) => makeBuilder(table),
    async rpc(fnName: string, args: Record<string, any>) {
      if (fnName === 'verify_revos_authorization') {
        const verdict = options.authorizedByUser?.[args.p_user_id];
        if (!verdict) {
          return {
            data: { authorized: false, http_status: 403, code: 'FORBIDDEN', message: 'Denied' },
            error: null
          };
        }
        return { data: verdict, error: null };
      }
      if (fnName === 'uoam_can_access_ve_project') {
        if (args.p_access_mode === 'edit' && options.canEditProject) {
          return {
            data: options.canEditProject(options.callerUserId ?? null, args.p_project_id),
            error: null
          };
        }
        return {
          data: options.canViewProject
            ? options.canViewProject(options.callerUserId ?? null, args.p_project_id)
            : false,
          error: null
        };
      }
      if (fnName === 'uoam_can_insert_in_org') {
        if (options.canInsertInOrg) {
          return {
            data: options.canInsertInOrg(args.p_user_id ?? null, args.p_organization_id),
            error: null
          };
        }
        return { data: true, error: null };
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
            remaining: Math.max(0, limit - used)
          },
          error: null
        };
      }
      return { data: null, error: null };
    }
  };
}

function loadVeEdgeHandler(options: {
  db: Record<string, Row[]>;
  storageBucket: Map<string, { bytes: Uint8Array; contentType: string }>;
  authUsers: Record<string, { id: string; email: string }>;
  authorizedByUser: Record<string, any>;
  canViewProject?: (userId: string | null, projectId: string) => boolean;
  canEditProject?: (userId: string | null, projectId: string) => boolean;
  canInsertInOrg?: (userId: string | null, orgId: string) => boolean;
  quotaLimitByOrg?: Record<string, number>;
}) {
  const buildResult = esbuild.buildSync({
    entryPoints: [EDGE_FN_PATH],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    target: 'es2022',
    external: ['https://deno.land/*', 'https://esm.sh/*', 'npm:@google/genai']
  });

  const code = buildResult.outputFiles[0].text;
  let capturedHandler: ((req: Request) => Promise<Response>) | null = null;

  const envMap: Record<string, string> = {
    SUPABASE_URL: 'https://mock.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-secret',
    SUPABASE_ANON_KEY: 'anon-public-key',
    GEMINI_API_KEY: 'mock-gemini-key'
  };

  const sandbox: any = {
    Deno: { env: { get: (k: string) => envMap[k] || '' } },
    crypto,
    Response,
    Request,
    Headers,
    URL,
    Blob,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    btoa,
    atob,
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
          }
        };
      }
      if (id.startsWith('https://esm.sh/@supabase/supabase-js')) {
        return {
          createClient: (_url: string, _key: string, clientOpts?: any) => {
            const hdrAuth = clientOpts?.global?.headers?.Authorization || '';
            const token = hdrAuth.startsWith('Bearer ') ? hdrAuth.slice(7).trim() : null;
            const caller = token ? options.authUsers[token]?.id || null : null;
            return createMockSupabaseClient(options.db, options.storageBucket, {
              ...options,
              callerUserId: caller
            });
          }
        };
      }
      if (id === 'npm:@google/genai') {
        return { GoogleGenAI: class {} };
      }
      throw new Error(`Unexpected import: ${id}`);
    }
  };

  vm.runInNewContext(code, sandbox);
  if (!capturedHandler) throw new Error('Edge handler was not registered');
  return capturedHandler;
}

async function invokeEdge(
  handler: (req: Request) => Promise<Response>,
  token: string | null,
  body: Record<string, any>
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await handler(
    new Request('https://mock.supabase.co/functions/v1/value-engineering', {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    })
  );
  const json = await res.json();
  return { status: res.status, json };
}

test('veArchiveService builds, names (.revos-value), verifies checksum, and rejects tampering or wrong formats', async () => {
  const rawGraph = {
    project: {
      id: 'proj-orig-1',
      org_id: 'org-secret-a',
      created_by: 'user-secret-a',
      owner_membership_id: 'mem-a',
      organizational_unit_id: 'ou-a',
      primary_opportunity_id: 'opp-secret-9',
      primary_opportunity_source: 'opportunities',
      project_name: 'Global ERP Modernization',
      customer_organization_name: 'Acme Industrial',
      current_phase: 'PHASE_3',
      opportunity_context: {
        opportunity_name: 'ERP Opp',
        org_id: 'org-secret-a',
        __ve_trash: { deleted_at: '2026-01-01T00:00:00Z' }
      }
    },
    workflow_steps: [{ workflow_step_id: 'STEP_01', workflow_status: 'completed' }],
    evidence: [
      {
        id: 'ev-1',
        org_id: 'org-secret-a',
        storage_path: 'org-secret-a/proj-orig-1/ev-1/doc.pdf',
        evidence_name: 'Telemetry Log'
      }
    ],
    business_cases: [{ id: 'bc-1', case_title: 'Acme Board Case' }],
    financial_model: { id: 'fm-1', reporting_currency: 'EUR' },
    financial_calculation_runs: [
      { id: 'run-1', metric_results: { roi_pct: 215.4, npv: 1450000 } }
    ]
  };

  const scrubbed = scrubVeProjectGraph(rawGraph);
  assert.equal('org_id' in scrubbed.project, false);
  assert.equal('created_by' in scrubbed.project, false);
  assert.equal('primary_opportunity_id' in scrubbed.project, false);
  assert.equal('__ve_trash' in scrubbed.project.opportunity_context, false);
  assert.equal('storage_path' in scrubbed.evidence[0], false);

  const bundle = await buildVeArchiveBundle([{ data: rawGraph }], new Date('2026-12-21T08:00:00Z'));
  assert.equal(bundle.format, VE_ARCHIVE_FORMAT);
  assert.equal(bundle.projects.length, 1);
  assert.equal(bundle.projects[0].summary.reportingCurrency, 'EUR');
  assert.equal(bundle.projects[0].summary.latestRoi, 215.4);
  assert.equal(countBusinessCasesRequiredForImport(bundle.projects), 1);

  const filename = buildVeArchiveFilename(
    bundle.projects.map((p) => p.summary),
    new Date('2026-12-21T08:00:00Z')
  );
  assert.ok(filename.endsWith(VE_ARCHIVE_EXTENSION));
  assert.equal(filename, 'revos-value-global-erp-modernization-2026-12-21.revos-value');

  const multiFilename = buildVeArchiveFilename(
    [{ projectName: 'One' }, { projectName: 'Two' }],
    new Date('2026-12-21T08:00:00Z')
  );
  assert.equal(multiFilename, 'revos-value-2-projects-2026-12-21.revos-value');

  const jsonText = serializeVeArchive(bundle);
  const verified = await parseAndVerifyVeArchive(jsonText);
  assert.equal(verified.ok, true);

  // Tamper test
  const tampered = JSON.parse(jsonText);
  tampered.projects[0].data.project.project_name = 'Tampered Name';
  const failedTamper = await parseAndVerifyVeArchive(JSON.stringify(tampered));
  assert.equal(failedTamper.ok, false);
  if (!failedTamper.ok) {
    assert.match(failedTamper.error, /checksum mismatch/i);
  }

  // Wrong archive format test
  const wrongFormat = await parseAndVerifyVeArchive(
    JSON.stringify({ ...tampered, format: 'revos-pipeline-opportunity-archive' })
  );
  assert.equal(wrongFormat.ok, false);
  if (!wrongFormat.ok) {
    assert.match(wrongFormat.error, /\.revos-value/);
  }

  assert.equal(
    resolveImportedVeProjectName('Alpha', ['alpha', 'alpha (imported)']),
    'Alpha (Imported 2)'
  );
});

test('Value Engineering export_projects_archive & import_projects_archive preserve full 35-table graph across accounts with strict isolation and ENT-005 quota enforcement', async () => {
  const ORG_A = 'a0000000-0000-4000-8000-000000000001';
  const ORG_B = 'b0000000-0000-4000-8000-000000000002';
  const USER_A = 'a1000000-0000-4000-8000-000000000001';
  const USER_B = 'b1000000-0000-4000-8000-000000000002';
  const MEM_A = 'a2000000-0000-4000-8000-000000000001';
  const MEM_B = 'b2000000-0000-4000-8000-000000000002';
  const OU_A = 'a3000000-0000-4000-8000-000000000001';
  const OU_B = 'b3000000-0000-4000-8000-000000000002';

  const projId = '11111111-1111-4111-8111-111111111111';
  const snapId = '22222222-2222-4222-8222-222222222222';
  const solProfileId = '33333333-3333-4333-8333-333333333333';
  const capId = '44444444-4444-4444-8444-444444444444';
  const wsId = '55555555-5555-4555-8555-555555555555';
  const qId = '66666666-6666-4666-8666-666666666666';
  const respId = '77777777-7777-4777-8777-777777777777';
  const repId = '88888888-8888-4888-8888-888888888888';
  const evId = '99999999-9999-4999-8999-999999999999';
  const aiRunId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const probId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const rcId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const impId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const drvParentId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const drvChildId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
  const mapId = '12121212-1212-4121-8121-121212121212';
  const hypId = '13131313-1313-4131-8131-131313131313';
  const kpiId = '14141414-1414-4144-8144-141414141414';
  const assumpId = '15151515-1515-4155-8155-151515151515';
  const fmId = '16161616-1616-4166-8166-161616161616';
  const bs1Id = '17171717-1717-4177-8177-171717171717';
  const bs2Id = '18181818-1818-4188-8188-181818181818';
  const csId = '19191919-1919-4199-8199-191919191919';
  const runId = '20202020-2020-4202-8202-202020202020';
  const bcId = '21212121-2121-4212-8212-212121212121';
  const commId = '23232323-2323-4232-8232-232323232323';
  const rpId = '24242424-2424-4242-8242-242424242424';
  const act1Id = '25252525-2525-4252-8252-252525252525';
  const act2Id = '26262626-2626-4262-8262-262626262626';
  const measId = '27272727-2727-4272-8272-272727272727';

  const evStoragePath = `${ORG_A}/${projId}/${evId}/telemetry.pdf`;
  const pdfBytes = new TextEncoder().encode('%PDF-1.4\n%Mock evidence\n');

  const storageBucket = new Map<string, { bytes: Uint8Array; contentType: string }>([
    [evStoragePath, { bytes: pdfBytes, contentType: 'application/pdf' }]
  ]);

  const db: Record<string, Row[]> = {
    ve_projects: [
      {
        id: projId,
        org_id: ORG_A,
        owner_membership_id: MEM_A,
        organizational_unit_id: OU_A,
        created_by: USER_A,
        updated_by: USER_A,
        project_name: 'Cloud Telemetry Transformation',
        customer_organization_name: 'Northstar Logistics',
        customer_organization_reference: 'CRM-99',
        project_description: 'Full stack value model',
        project_objective: 'Reduce downtime by 30%',
        customer_background: 'Legacy ERP telemetry',
        primary_opportunity_id: 'opp-crm-a',
        primary_opportunity_source: 'pipeline_opportunities',
        opportunity_context: { opportunity_name: 'Northstar Opp', deal_value: 500000 },
        customer_business_segment_id: 'not_yet_determined',
        secondary_segment_ids: [],
        solution_engagement_motion_id: 'not_yet_determined',
        customer_growth_motion_id: 'not_yet_determined',
        primary_solution_category_id: 'not_yet_determined',
        secondary_solution_category_ids: [],
        classification_status: 'incomplete',
        classification_source: 'manual',
        configuration_version: '2026.1',
        current_context_version_id: snapId,
        current_phase: 'PHASE_4',
        workflow_status: 'in_progress',
        project_health: 'on_track',
        archived_at: null
      }
    ],
    ve_project_context_snapshots: [
      {
        id: snapId,
        org_id: ORG_A,
        ve_project_id: projId,
        version_number: 1,
        context_profile: {
          project_id: projId,
          project_name: 'Cloud Telemetry Transformation',
          solution_profile_summary: { id: solProfileId, solution_name: 'Telemetry Suite' }
        },
        classification_config_versions: { v: '1' },
        intelligence_config_versions: { v: '1' },
        completeness_status: 'complete',
        changed_fields: ['init'],
        change_summary: 'Initial snapshot',
        created_by: USER_A
      }
    ],
    ve_solution_profiles: [
      {
        id: solProfileId,
        org_id: ORG_A,
        ve_project_id: projId,
        solution_name: 'Telemetry Suite',
        vendor_name: 'RevOS Partner',
        profile_status: 'confirmed',
        created_by: USER_A
      }
    ],
    ve_solution_capabilities: [
      {
        id: capId,
        org_id: ORG_A,
        ve_project_id: projId,
        solution_profile_id: solProfileId,
        capability_name: 'Predictive Anomaly Alerts',
        capability_description: 'Real-time alert routing',
        evidence_record_id: evId,
        created_by: USER_A
      }
    ],
    ve_workflow_steps: [
      {
        id: crypto.randomUUID(),
        org_id: ORG_A,
        ve_project_id: projId,
        step_number: 1,
        workflow_step_id: 'STEP_01',
        workflow_phase_id: 'PHASE_1',
        step_name: 'Context & Setup',
        workflow_status: 'completed'
      }
    ],
    ve_workshops: [
      {
        id: wsId,
        org_id: ORG_A,
        ve_project_id: projId,
        workshop_type: 'WS-01',
        workshop_name: 'Executive Discovery',
        description: 'Discovery',
        status: 'completed'
      }
    ],
    ve_workshop_questions: [
      {
        id: qId,
        org_id: ORG_A,
        ve_project_id: projId,
        workshop_id: wsId,
        question_text: 'What is downtime cost?',
        question_type: 'numeric',
        question_level: 'standard',
        is_required: true,
        display_order: 1,
        status: 'answered',
        generated_by_reasoning_run_id: aiRunId
      }
    ],
    ve_workshop_responses: [
      {
        id: respId,
        org_id: ORG_A,
        ve_project_id: projId,
        workshop_id: wsId,
        question_id: qId,
        response_text: '$18,000/hr',
        response_status: 'confirmed',
        entered_by: USER_A
      }
    ],
    ve_workshop_reports: [
      {
        id: repId,
        org_id: ORG_A,
        ve_project_id: projId,
        workshop_id: wsId,
        reasoning_run_id: aiRunId,
        report_version: 1,
        report_content: { workshop_summary: 'Confirmed high downtime exposure' },
        review_status: 'accepted',
        created_by: USER_A
      }
    ],
    ve_ai_reasoning_runs: [
      {
        id: aiRunId,
        org_id: ORG_A,
        ve_project_id: projId,
        context_version_id: snapId,
        component_id: 'VE-AI-03',
        evidence_reference_ids: [evId],
        input_snapshot: {
          project_id: projId,
          task_payload: { workshop_id: wsId }
        },
        output_payload: { workshop_summary: 'Confirmed high downtime exposure' },
        initiated_by: USER_A,
        created_by: USER_A
      }
    ],
    ve_evidence: [
      {
        id: evId,
        org_id: ORG_A,
        ve_project_id: projId,
        evidence_name: 'Telemetry Export PDF',
        evidence_description: 'Raw downtime logs',
        evidence_type: 'verified_evidence',
        source_type: 'customer_document',
        storage_path: evStoragePath,
        original_file_name: 'telemetry.pdf',
        mime_type: 'application/pdf',
        file_size_bytes: pdfBytes.byteLength,
        validation_status: 'validated',
        confidence_level: 'high',
        workshop_id: wsId,
        entered_by: USER_A,
        created_by: USER_A
      }
    ],
    ve_evidence_links: [
      {
        id: crypto.randomUUID(),
        org_id: ORG_A,
        ve_project_id: projId,
        evidence_id: evId,
        related_object_type: 'value_driver',
        related_object_id: drvChildId,
        relationship_type: 'supports',
        created_by: USER_A
      }
    ],
    ve_dimension_assessments: [
      {
        id: crypto.randomUUID(),
        org_id: ORG_A,
        ve_project_id: projId,
        dimension_id: 'DIM_OP_EFF',
        relevant_subdimension_ids: [],
        relevance_level: 'high',
        priority_level: 'high',
        assessment_status: 'validated',
        assessment_summary: 'Critical efficiency lever',
        created_by: USER_A
      }
    ],
    ve_business_problems: [
      {
        id: probId,
        org_id: ORG_A,
        ve_project_id: projId,
        problem_name: 'Unplanned Downtime',
        problem_description: 'Frequent outages',
        affected_business_process: 'Fulfillment',
        priority: 'high',
        source_workshop_id: wsId,
        created_by: USER_A
      }
    ],
    ve_root_causes: [
      {
        id: rcId,
        org_id: ORG_A,
        ve_project_id: projId,
        business_problem_id: probId,
        root_cause_name: 'Reactive Monitoring',
        root_cause_description: 'No predictive threshold alerts',
        cause_category: 'system_technology',
        created_by: USER_A
      }
    ],
    ve_business_impacts: [
      {
        id: impId,
        org_id: ORG_A,
        ve_project_id: projId,
        business_problem_id: probId,
        root_cause_id: rcId,
        impact_name: 'SLA Penalties',
        related_kpi_id: kpiId,
        created_by: USER_A
      }
    ],
    ve_value_drivers: [
      {
        id: drvParentId,
        org_id: ORG_A,
        ve_project_id: projId,
        value_driver_code: 'VD-PARENT',
        driver_family_id: 'op_cost',
        value_driver_name: 'Reliability Optimization',
        parent_value_driver_id: null,
        created_by: USER_A
      },
      {
        id: drvChildId,
        org_id: ORG_A,
        ve_project_id: projId,
        value_driver_code: 'VD-CHILD',
        driver_family_id: 'op_cost',
        value_driver_name: 'Downtime Reduction',
        parent_value_driver_id: drvParentId,
        created_by: USER_A
      }
    ],
    ve_solution_mappings: [
      {
        id: mapId,
        org_id: ORG_A,
        ve_project_id: projId,
        business_problem_id: probId,
        root_cause_id: rcId,
        solution_capability_id: capId,
        value_driver_id: drvChildId,
        mapping_status: 'directly_addressed',
        created_by: USER_A
      }
    ],
    ve_value_driver_relationships: [
      {
        id: crypto.randomUUID(),
        org_id: ORG_A,
        ve_project_id: projId,
        source_object_type: 'solution_capability',
        source_object_id: capId,
        target_object_type: 'value_driver',
        target_object_id: drvChildId,
        relationship_type: 'enables',
        relationship_status: 'confirmed',
        created_by: USER_A
      }
    ],
    ve_value_hypotheses: [
      {
        id: hypId,
        org_id: ORG_A,
        ve_project_id: projId,
        hypothesis_title: 'Cut unplanned downtime 30%',
        hypothesis_statement: 'Predictive alerts reduce downtime',
        business_problem_id: probId,
        root_cause_id: rcId,
        solution_capability_id: capId,
        value_driver_id: drvChildId,
        related_kpi_id: kpiId,
        created_by: USER_A
      }
    ],
    ve_baselines_kpis: [
      {
        id: kpiId,
        org_id: ORG_A,
        ve_project_id: projId,
        kpi_name: 'Monthly Outage Hours',
        baseline_value: 20,
        target_value: 14,
        directionality: 'decrease_is_better',
        evidence_record_id: evId,
        created_by: USER_A
      }
    ],
    ve_assumptions: [
      {
        id: assumpId,
        org_id: ORG_A,
        ve_project_id: projId,
        assumption_name: 'Hourly Downtime Rate',
        numeric_value: 18000,
        evidence_record_id: evId,
        created_by: USER_A
      }
    ],
    ve_financial_models: [
      {
        id: fmId,
        org_id: ORG_A,
        ve_project_id: projId,
        model_name: '3-Year Value Model',
        reporting_currency: 'USD',
        analysis_horizon_years: 3,
        latest_calculation_run_id: runId,
        created_by: USER_A
      }
    ],
    ve_benefit_streams: [
      {
        id: bs1Id,
        org_id: ORG_A,
        ve_project_id: projId,
        financial_model_id: fmId,
        benefit_name: 'Core Uptime Savings',
        dependency_ids: [],
        assumption_ids: [assumpId],
        evidence_ids: [evId],
        value_driver_id: drvParentId,
        hypothesis_id: hypId,
        created_by: USER_A
      },
      {
        id: bs2Id,
        org_id: ORG_A,
        ve_project_id: projId,
        financial_model_id: fmId,
        benefit_name: 'Secondary SLA Avoidance',
        dependency_ids: [bs1Id],
        assumption_ids: [assumpId],
        evidence_ids: [evId],
        value_driver_id: drvChildId,
        hypothesis_id: hypId,
        created_by: USER_A
      }
    ],
    ve_cost_streams: [
      {
        id: csId,
        org_id: ORG_A,
        ve_project_id: projId,
        financial_model_id: fmId,
        cost_name: 'Platform License',
        assumption_ids: [assumpId],
        evidence_ids: [evId],
        created_by: USER_A
      }
    ],
    ve_financial_scenarios: [
      {
        id: crypto.randomUUID(),
        org_id: ORG_A,
        ve_project_id: projId,
        financial_model_id: fmId,
        scenario_type: 'expected',
        scenario_name: 'Expected Case',
        created_by: USER_A
      }
    ],
    ve_financial_calculation_runs: [
      {
        id: runId,
        org_id: ORG_A,
        ve_project_id: projId,
        financial_model_id: fmId,
        run_number: 1,
        metric_results: { roi_pct: 192.5, npv: 980000 },
        calculated_by: USER_A,
        created_by: USER_A
      }
    ],
    ve_financial_sensitivities: [
      {
        id: crypto.randomUUID(),
        org_id: ORG_A,
        ve_project_id: projId,
        financial_model_id: fmId,
        calculation_run_id: runId,
        parameter_name: 'Adoption Rate',
        created_by: USER_A
      }
    ],
    ve_business_cases: [
      {
        id: bcId,
        org_id: ORG_A,
        ve_project_id: projId,
        case_title: 'Northstar Executive Case',
        selected_calculation_run_id: runId,
        generated_by_reasoning_run_id: aiRunId,
        current_version: 1,
        created_by: USER_A
      }
    ],
    ve_business_case_versions: [
      {
        id: crypto.randomUUID(),
        org_id: ORG_A,
        ve_project_id: projId,
        business_case_id: bcId,
        version_number: 1,
        selected_calculation_run_id: runId,
        snapshot_payload: { roi_pct: 192.5 },
        created_by: USER_A
      }
    ],
    ve_executive_communications: [
      {
        id: commId,
        org_id: ORG_A,
        ve_project_id: projId,
        business_case_id: bcId,
        calculation_run_id: runId,
        reasoning_run_id: aiRunId,
        communication_title: 'CFO One-Pager',
        created_by: USER_A
      }
    ],
    ve_realization_plans: [
      {
        id: rpId,
        org_id: ORG_A,
        ve_project_id: projId,
        business_case_id: bcId,
        plan_name: 'Post-Close Realization',
        created_by: USER_A
      }
    ],
    ve_realization_activities: [
      {
        id: act1Id,
        org_id: ORG_A,
        ve_project_id: projId,
        realization_plan_id: rpId,
        activity_title: 'Connect Telemetry',
        dependencies: [],
        related_value_driver_id: drvParentId,
        related_benefit_stream_id: bs1Id,
        related_solution_capability_id: capId,
        owner_user_id: USER_A,
        created_by: USER_A
      },
      {
        id: act2Id,
        org_id: ORG_A,
        ve_project_id: projId,
        realization_plan_id: rpId,
        activity_title: 'Roll Out Dashboards',
        dependencies: [act1Id],
        related_value_driver_id: drvChildId,
        related_benefit_stream_id: bs2Id,
        related_solution_capability_id: capId,
        owner_user_id: USER_A,
        created_by: USER_A
      }
    ],
    ve_realization_measurements: [
      {
        id: measId,
        org_id: ORG_A,
        ve_project_id: projId,
        realization_activity_id: act2Id,
        benefit_stream_id: bs2Id,
        kpi_baseline_id: kpiId,
        measurement_evidence_id: evId,
        measurement_period: '2026-Q4',
        target_value: 14,
        actual_value: 13.5,
        recorded_by: USER_A,
        created_by: USER_A
      }
    ],
    ve_impact_flags: [
      {
        id: crypto.randomUUID(),
        org_id: ORG_A,
        ve_project_id: projId,
        source_object_type: 'evidence',
        source_object_id: evId,
        affected_object_type: 'business_case',
        affected_object_id: bcId,
        reason: 'Evidence verified',
        status: 'resolved',
        resolved_at: '2026-12-20T00:00:00Z',
        resolved_by: USER_A,
        created_by: USER_A
      }
    ]
  };

  let denyOrgBInsert = false;

  const handler = loadVeEdgeHandler({
    db,
    storageBucket,
    authUsers: {
      'token-a': { id: USER_A, email: 'a@example.com' },
      'token-b': { id: USER_B, email: 'b@example.com' }
    },
    authorizedByUser: {
      [USER_A]: {
        authorized: true,
        org_id: ORG_A,
        membership_id: MEM_A,
        organizational_unit_id: OU_A
      },
      [USER_B]: {
        authorized: true,
        org_id: ORG_B,
        membership_id: MEM_B,
        organizational_unit_id: OU_B
      }
    },
    canViewProject: (userId, projectId) => {
      const p = db.ve_projects.find((r) => r.id === projectId);
      if (!p) return false;
      if (userId === USER_A) return p.org_id === ORG_A && p.created_by === USER_A;
      if (userId === USER_B) return p.org_id === ORG_B && p.created_by === USER_B;
      return false;
    },
    canEditProject: (userId, projectId) => {
      const p = db.ve_projects.find((r) => r.id === projectId);
      if (!p) return false;
      return (userId === USER_A && p.created_by === USER_A) || (userId === USER_B && p.created_by === USER_B);
    },
    canInsertInOrg: (userId, orgId) => !(denyOrgBInsert && userId === USER_B && orgId === ORG_B),
    quotaLimitByOrg: { [ORG_A]: 10, [ORG_B]: 1 }
  });

  // 1. Unauthenticated caller must receive 401
  const unauthRes = await invokeEdge(handler, null, {
    action: 'export_projects_archive',
    ve_project_ids: [projId]
  });
  assert.equal(unauthRes.status, 401);

  // 2. Cross-account user-b (even with active session) cannot export user-a's project -> 404/403
  const crossExportRes = await invokeEdge(handler, 'token-b', {
    action: 'export_projects_archive',
    ve_project_ids: [projId]
  });
  assert.ok(
    crossExportRes.status === 403 || crossExportRes.status === 404,
    `Expected 403 or 404 for cross-account export, got ${crossExportRes.status}`
  );

  // 3. User A exports project cleanly into a portable .revos-value bundle
  const exportRes = await invokeEdge(handler, 'token-a', {
    action: 'export_projects_archive',
    ve_project_ids: [projId]
  });
  assert.equal(exportRes.status, 200);
  assert.equal(exportRes.json.data.entries.length, 1);

  const bundle = await buildVeArchiveBundle(exportRes.json.data.entries);
  const serialized = serializeVeArchive(bundle);
  assert.equal(serialized.includes(ORG_A), false, 'Exported bundle must strip org_id');
  assert.equal(serialized.includes(USER_A), false, 'Exported bundle must strip created_by/user IDs');
  assert.equal(serialized.includes('opp-crm-a'), false, 'Exported bundle must strip CRM opportunity links');
  assert.equal(
    serialized.includes(evStoragePath),
    false,
    'Exported bundle must strip original bucket storage paths'
  );
  assert.ok(
    bundle.projects[0].data.evidence[0].file_base64,
    'Small PDF evidence file should be embedded cleanly as base64'
  );

  // 4. Verify & import into User B's isolated org-b workspace
  const parsed = await parseAndVerifyVeArchive(serialized);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) throw new Error('Expected parsed bundle');

  // If org-b lacks insert permission, reject cleanly with 403
  denyOrgBInsert = true;
  const noPermRes = await invokeEdge(handler, 'token-b', {
    action: 'import_projects_archive',
    entries: parsed.bundle.projects.map((p) => ({
      title_override: p.summary.projectName,
      data: p.data
    }))
  });
  assert.equal(noPermRes.status, 403);
  denyOrgBInsert = false;

  const importRes = await invokeEdge(handler, 'token-b', {
    action: 'import_projects_archive',
    entries: parsed.bundle.projects.map((p) => ({
      title_override: p.summary.projectName,
      data: p.data
    }))
  });
  assert.equal(importRes.status, 201);
  assert.equal(importRes.json.data.imported_count, 1);
  assert.equal(importRes.json.data.imported_business_cases_count, 1);

  const newProj = importRes.json.data.projects[0];
  assert.notEqual(newProj.id, projId);
  assert.equal(newProj.org_id, ORG_B);
  assert.equal(newProj.created_by, USER_B);
  assert.equal(newProj.primary_opportunity_id, null);
  assert.equal(newProj.project_name, 'Cloud Telemetry Transformation');

  // Verify User B can open full restored project detail and all relational remappings hold
  const newProjId = newProj.id;
  const bSnaps = db.ve_project_context_snapshots.filter((r) => r.ve_project_id === newProjId);
  assert.equal(bSnaps.length, 1);
  assert.equal(newProj.current_context_version_id, bSnaps[0].id);

  const bDrivers = db.ve_value_drivers.filter((r) => r.ve_project_id === newProjId);
  assert.equal(bDrivers.length, 2);
  const bParentDrv = bDrivers.find((d) => d.value_driver_code === 'VD-PARENT')!;
  const bChildDrv = bDrivers.find((d) => d.value_driver_code === 'VD-CHILD')!;
  assert.equal(bChildDrv.parent_value_driver_id, bParentDrv.id);
  assert.notEqual(bParentDrv.id, drvParentId);

  const bWorkshops = db.ve_workshops.filter((r) => r.ve_project_id === newProjId);
  const ws01 = bWorkshops.find((w) => w.workshop_type === 'WS-01')!;
  assert.notEqual(ws01.id, wsId);

  const bAiRuns = db.ve_ai_reasoning_runs.filter((r) => r.ve_project_id === newProjId);
  assert.equal(bAiRuns.length, 1);
  assert.equal(bAiRuns[0].input_snapshot.task_payload.workshop_id, ws01.id);

  const bEvidence = db.ve_evidence.filter((r) => r.ve_project_id === newProjId);
  assert.equal(bEvidence.length, 1);
  assert.ok(bEvidence[0].storage_path.startsWith(`${ORG_B}/${newProjId}/${bEvidence[0].id}/`));
  assert.ok(storageBucket.has(bEvidence[0].storage_path));
  assert.equal(bAiRuns[0].evidence_reference_ids[0], bEvidence[0].id);

  const bFinModels = db.ve_financial_models.filter((r) => r.ve_project_id === newProjId);
  const bRuns = db.ve_financial_calculation_runs.filter((r) => r.ve_project_id === newProjId);
  assert.equal(bFinModels[0].latest_calculation_run_id, bRuns[0].id);

  const bStreams = db.ve_benefit_streams.filter((r) => r.ve_project_id === newProjId);
  const bs1 = bStreams.find((s) => s.benefit_name === 'Core Uptime Savings')!;
  const bs2 = bStreams.find((s) => s.benefit_name === 'Secondary SLA Avoidance')!;
  assert.equal(bs2.dependency_ids[0], bs1.id);
  assert.equal(bs2.evidence_ids[0], bEvidence[0].id);

  const bActs = db.ve_realization_activities.filter((r) => r.ve_project_id === newProjId);
  const bAct1 = bActs.find((a) => a.activity_title === 'Connect Telemetry')!;
  const bAct2 = bActs.find((a) => a.activity_title === 'Roll Out Dashboards')!;
  assert.equal(bAct2.dependencies[0], bAct1.id);
  assert.equal(bAct2.owner_user_id, null);

  // 5. ENT-005 Quota gate: org-b limit is 1 business case (already used by first import)
  const quotaBlockedRes = await invokeEdge(handler, 'token-b', {
    action: 'import_projects_archive',
    entries: parsed.bundle.projects.map((p) => ({
      title_override: p.summary.projectName,
      data: p.data
    }))
  });
  assert.equal(quotaBlockedRes.status, 429);
  assert.equal(quotaBlockedRes.json.error.code, 'VE_QUOTA_EXCEEDED');
  // Still only 1 project in org-b (zero partial inserts)
  assert.equal(db.ve_projects.filter((p) => p.org_id === ORG_B).length, 1);

  // 6. Importing a zero-business-case project succeeds even at ENT-005 limit and auto-resolves colliding name
  const zeroCaseData = {
    ...parsed.bundle.projects[0].data,
    business_cases: [],
    business_case_versions: [],
    executive_communications: [],
    realization_plans: [],
    realization_activities: [],
    impact_flags: []
  };
  const zeroCaseImport = await invokeEdge(handler, 'token-b', {
    action: 'import_projects_archive',
    entries: [
      {
        title_override: 'Cloud Telemetry Transformation',
        data: zeroCaseData
      }
    ]
  });
  assert.equal(zeroCaseImport.status, 201);
  assert.equal(
    zeroCaseImport.json.data.projects[0].project_name,
    'Cloud Telemetry Transformation (Imported)'
  );
});

test('veArchiveService falls back cleanly to RLS-authenticated export/import when Edge Function returns Unsupported Value Engineering action', async () => {
  assert.equal(
    isUnsupportedVeArchiveActionError(
      new VEClientError('VE_VALIDATION_ERROR', "Unsupported Value Engineering action: 'export_projects_archive'.")
    ),
    true
  );
  assert.equal(
    isUnsupportedVeArchiveActionError("Unsupported Value Engineering action: 'import_projects_archive'."),
    true
  );
  assert.equal(
    isUnsupportedVeArchiveActionError(new VEClientError('VE_PROJECT_NOT_FOUND', 'Project not found')),
    false
  );

  const ORG_A = 'a0000000-0000-4000-8000-000000000011';
  const ORG_B = 'b0000000-0000-4000-8000-000000000012';
  const USER_A = 'a1000000-0000-4000-8000-000000000011';
  const USER_B = 'b1000000-0000-4000-8000-000000000012';
  const MEM_A = 'a2000000-0000-4000-8000-000000000011';
  const MEM_B = 'b2000000-0000-4000-8000-000000000012';
  const OU_A = 'a3000000-0000-4000-8000-000000000011';
  const OU_B = 'b3000000-0000-4000-8000-000000000012';

  const projId = '11111111-1111-4111-8111-111111111119';
  const snapId = '22222222-2222-4222-8222-222222222229';
  const evId = '99999999-9999-4999-8999-999999999998';
  const bcId = '21212121-2121-4212-8212-212121212129';
  const runId = '20202020-2020-4202-8202-202020202029';
  const fmId = '16161616-1616-4166-8166-161616161619';
  const drvId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee9';
  const kpiId = '14141414-1414-4144-8144-141414141419';

  const evStoragePath = `${ORG_A}/${projId}/${evId}/baseline.pdf`;
  const pdfBytes = new TextEncoder().encode('%PDF-1.4\n%Fallback evidence\n');

  const storageBucket = new Map<string, { bytes: Uint8Array; contentType: string }>([
    [evStoragePath, { bytes: pdfBytes, contentType: 'application/pdf' }]
  ]);

  const db: Record<string, Row[]> = {
    revos_profiles: [
      { id: USER_A, org_id: ORG_A },
      { id: USER_B, org_id: ORG_B }
    ],
    organization_memberships: [
      { id: MEM_A, organization_id: ORG_A, organizational_unit_id: OU_A, user_id: USER_A, status: 'active' },
      { id: MEM_B, organization_id: ORG_B, organizational_unit_id: OU_B, user_id: USER_B, status: 'active' }
    ],
    ve_projects: [
      {
        id: projId,
        org_id: ORG_A,
        owner_membership_id: MEM_A,
        organizational_unit_id: OU_A,
        created_by: USER_A,
        updated_by: USER_A,
        project_name: 'Fallback Portability Case',
        customer_organization_name: 'Summit Health',
        customer_business_segment_id: 'not_yet_determined',
        solution_engagement_motion_id: 'not_yet_determined',
        customer_growth_motion_id: 'not_yet_determined',
        primary_solution_category_id: 'not_yet_determined',
        classification_status: 'incomplete',
        current_context_version_id: snapId,
        current_phase: 'PHASE_4',
        workflow_status: 'in_progress',
        project_health: 'on_track',
        opportunity_context: { opportunity_name: 'Summit Opp', __ve_trash: null }
      }
    ],
    ve_project_context_snapshots: [
      {
        id: snapId,
        org_id: ORG_A,
        ve_project_id: projId,
        version_number: 1,
        context_profile: { project_id: projId, project_name: 'Fallback Portability Case' },
        completeness_status: 'incomplete',
        created_by: USER_A
      }
    ],
    ve_evidence: [
      {
        id: evId,
        org_id: ORG_A,
        ve_project_id: projId,
        evidence_name: 'Baseline PDF',
        evidence_type: 'verified_evidence',
        source_type: 'customer_document',
        storage_path: evStoragePath,
        original_file_name: 'baseline.pdf',
        mime_type: 'application/pdf',
        file_size_bytes: pdfBytes.byteLength,
        validation_status: 'validated',
        confidence_level: 'high',
        created_by: USER_A
      }
    ],
    ve_value_drivers: [
      {
        id: drvId,
        org_id: ORG_A,
        ve_project_id: projId,
        value_driver_code: 'VD-FALLBACK',
        driver_family_id: 'op_cost',
        value_driver_name: 'Cycle Time Reduction',
        created_by: USER_A
      }
    ],
    ve_baselines_kpis: [
      {
        id: kpiId,
        org_id: ORG_A,
        ve_project_id: projId,
        kpi_name: 'Cycle Hours',
        baseline_value: 10,
        target_value: 6,
        directionality: 'decrease_is_better',
        evidence_record_id: evId,
        created_by: USER_A
      }
    ],
    ve_financial_models: [
      {
        id: fmId,
        org_id: ORG_A,
        ve_project_id: projId,
        model_name: 'Summit 3Y Model',
        reporting_currency: 'USD',
        analysis_horizon_years: 3,
        latest_calculation_run_id: runId,
        created_by: USER_A
      }
    ],
    ve_financial_calculation_runs: [
      {
        id: runId,
        org_id: ORG_A,
        ve_project_id: projId,
        financial_model_id: fmId,
        run_number: 1,
        metric_results: { roi_pct: 175.0, npv: 640000 },
        created_by: USER_A
      }
    ],
    ve_business_cases: [
      {
        id: bcId,
        org_id: ORG_A,
        ve_project_id: projId,
        case_title: 'Summit Executive Case',
        selected_calculation_run_id: runId,
        current_version: 1,
        created_by: USER_A
      }
    ]
  };

  const makeScopedClient = (callerUserId: string, opts?: { failInsertOnTable?: string | null; canInsert?: boolean }) =>
    createMockSupabaseClient(db, storageBucket, {
      authUsers: {
        'token-a': { id: USER_A, email: 'a@example.com' },
        'token-b': { id: USER_B, email: 'b@example.com' }
      },
      callerUserId,
      canViewProject: (uid, pId) => {
        const p = db.ve_projects.find((r) => r.id === pId);
        if (!p) return false;
        return p.created_by === uid;
      },
      canInsertInOrg: () => opts?.canInsert ?? true,
      failInsertOnTable: opts?.failInsertOnTable ?? null
    });

  // 1. Cross-user export via fallback client must fail
  await assert.rejects(
    () =>
      exportVeProjectsViaAuthenticatedClient([projId], {
        expectedUserId: USER_B,
        organizationId: ORG_B,
        supabaseClient: makeScopedClient(USER_B)
      }),
    (err: any) => err instanceof VEClientError && err.code === 'VE_PROJECT_NOT_FOUND'
  );

  // 2. Backend export wrapper automatically falls back when remote Edge Function returns Unsupported action
  const origExport = valueEngineeringService.exportProjectsArchive;
  const origImport = valueEngineeringService.importProjectsArchive;
  try {
    valueEngineeringService.exportProjectsArchive = async () => {
      throw new VEClientError('VE_VALIDATION_ERROR', "Unsupported Value Engineering action: 'export_projects_archive'.");
    };
    valueEngineeringService.importProjectsArchive = async () => {
      throw new VEClientError('VE_VALIDATION_ERROR', "Unsupported Value Engineering action: 'import_projects_archive'.");
    };

    const exportedEntries = await exportVeProjectsViaBackend([projId], {
      expectedUserId: USER_A,
      organizationId: ORG_A,
      supabaseClient: makeScopedClient(USER_A)
    });
    assert.equal(exportedEntries.length, 1);

    const bundle = await buildVeArchiveBundle(exportedEntries);
    const serialized = serializeVeArchive(bundle);
    assert.equal(serialized.includes(ORG_A), false);
    assert.equal(serialized.includes(USER_A), false);

    const parsed = await parseAndVerifyVeArchive(serialized);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) throw new Error('Expected valid bundle');

    // 3. ENT-005 quota enforcement blocks fallback import cleanly
    await assert.rejects(
      () =>
        importVeProjectsViaBackend({
          entries: [{ entry: parsed.bundle.projects[0] }],
          expectedUserId: USER_B,
          organizationId: ORG_B,
          membershipId: MEM_B,
          organizationalUnitId: OU_B,
          supabaseClient: makeScopedClient(USER_B),
          quotaChecker: async () => ({
            allowed: false,
            used: 5,
            limit: 5,
            remaining: 0,
            message: 'ENT-005 limit reached'
          }) as any
        }),
      (err: any) => err instanceof VEClientError && err.code === 'VE_QUOTA_EXCEEDED'
    );

    // 4. Rollback removes partially created project & uploaded files if a child insert fails
    await assert.rejects(
      () =>
        importVeProjectsViaAuthenticatedClient({
          entries: [{ entry: parsed.bundle.projects[0] }],
          expectedUserId: USER_B,
          organizationId: ORG_B,
          membershipId: MEM_B,
          organizationalUnitId: OU_B,
          supabaseClient: makeScopedClient(USER_B, { failInsertOnTable: 've_business_cases' }),
          quotaChecker: async () => ({ allowed: true, used: 0, limit: 10, remaining: 10 }) as any
        }),
      (err: any) => err instanceof VEClientError
    );
    assert.equal(db.ve_projects.filter((p) => p.org_id === ORG_B).length, 0);
    assert.equal([...storageBucket.keys()].filter((k) => k.startsWith(`${ORG_B}/`)).length, 0);

    // 5. Full import fallback succeeds for User B into isolated ORG_B
    const imported = await importVeProjectsViaBackend({
      entries: [{ entry: parsed.bundle.projects[0], titleOverride: 'Summit Health Portable Copy' }],
      expectedUserId: USER_B,
      organizationId: ORG_B,
      membershipId: MEM_B,
      organizationalUnitId: OU_B,
      supabaseClient: makeScopedClient(USER_B),
      quotaChecker: async () => ({ allowed: true, used: 0, limit: 10, remaining: 10 }) as any
    });

    assert.equal(imported.importedCount, 1);
    assert.equal(imported.importedBusinessCasesCount, 1);
    const bProj = imported.projects[0];
    assert.equal(bProj.org_id, ORG_B);
    assert.equal(bProj.created_by, USER_B);
    assert.equal(bProj.project_name, 'Summit Health Portable Copy');
    assert.notEqual(bProj.id, projId);

    const bEvidence = db.ve_evidence.filter((e) => e.ve_project_id === bProj.id);
    assert.equal(bEvidence.length, 1);
    assert.ok(bEvidence[0].storage_path.startsWith(`${ORG_B}/${bProj.id}/${bEvidence[0].id}/`));
    assert.ok(storageBucket.has(bEvidence[0].storage_path));

    const bModels = db.ve_financial_models.filter((m) => m.ve_project_id === bProj.id);
    const bRuns = db.ve_financial_calculation_runs.filter((r) => r.ve_project_id === bProj.id);
    assert.equal(bModels[0].latest_calculation_run_id, bRuns[0].id);
  } finally {
    valueEngineeringService.exportProjectsArchive = origExport;
    valueEngineeringService.importProjectsArchive = origImport;
  }
});
