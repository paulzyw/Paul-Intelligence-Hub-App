import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  VE_PHASES,
  VE_STEP_UNLOCK_INFO,
  type VEProjectDetailPayload
} from '../src/apps/revos/value-engineering/types';
import {
  VEClientError,
  buildCreateProjectPayload,
  computeRecommendedNextAction,
  extractVEEdgeError,
  formatVEPhaseLabel
} from '../src/apps/revos/value-engineering/services/valueEngineeringService';
import { getVEConfigurationService } from '../src/apps/revos/value-engineering/config';

const makeMockDetail = (overrides?: Partial<VEProjectDetailPayload>): VEProjectDetailPayload => ({
  project: {
    id: '00000000-0000-0000-0000-000000000101',
    org_id: '00000000-0000-0000-0000-000000000201',
    owner_membership_id: null,
    organizational_unit_id: null,
    created_by: '00000000-0000-0000-0000-000000000301',
    updated_by: null,
    project_name: 'Acme Industrial – Telemetry Optimization',
    customer_organization_name: 'Acme Industrial',
    customer_organization_reference: null,
    project_description: 'Value assessment for predictive maintenance telemetry.',
    project_objective: 'Reduce unplanned compressor downtime across two plants.',
    customer_background: 'Multi-site manufacturing operations.',
    primary_opportunity_id: null,
    primary_opportunity_source: null,
    opportunity_context: {},
    customer_business_segment_id: 'cbs_manufacturing_process',
    secondary_segment_ids: [],
    solution_engagement_motion_id: 'sem_digital_solution_selling',
    customer_growth_motion_id: 'cgm_existing_customer_expansion',
    primary_solution_category_id: 'sc_industrial_ai_operational_intelligence',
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
    created_at: '2026-12-17T00:00:00.000Z',
    updated_at: '2026-12-17T00:00:00.000Z'
  },
  latest_snapshot: null,
  snapshots: [],
  solution_profile: null,
  solution_capabilities: [],
  workflow_steps: [],
  workshops: [],
  open_impact_flags: [],
  latest_ai_context_runs: [],
  resolved_classification: {
    customer_business_segment: {
      status: 'determined',
      secondary_segments: []
    },
    revenue_motion: {
      solution_engagement_motion_status: 'determined',
      customer_growth_motion_status: 'determined'
    },
    solution_category: {
      status: 'determined',
      secondary_categories: []
    },
    missing_classifications: [],
    ready_for_discovery: true
  },
  counts: {
    evidence: 0,
    business_cases: 0
  },
  ...overrides
});

test('buildCreateProjectPayload trims fields, preserves NYD defaults, and keeps solution profile optional', () => {
  const minimal = buildCreateProjectPayload({
    project_name: '  Northstar Energy – Grid Efficiency  ',
    customer_organization_name: '  Northstar Energy  ',
    initial_solution_profile: {
      solution_name: '   ',
      vendor_name: 'Vendor X'
    }
  });

  assert.equal(minimal.project_name, 'Northstar Energy – Grid Efficiency');
  assert.equal(minimal.customer_organization_name, 'Northstar Energy');
  assert.equal(minimal.customer_business_segment_id, 'not_yet_determined');
  assert.equal(minimal.solution_engagement_motion_id, 'not_yet_determined');
  assert.equal(minimal.customer_growth_motion_id, 'not_yet_determined');
  assert.equal(minimal.primary_solution_category_id, 'not_yet_determined');
  assert.equal('initial_solution_profile' in minimal, false);
  assert.equal('primary_opportunity_id' in minimal, false);

  const withOpportunityAndSolution = buildCreateProjectPayload({
    project_name: 'Northstar Grid Telemetry',
    customer_organization_name: 'Northstar Energy',
    primary_opportunity_id: '00000000-0000-0000-0000-000000000999',
    primary_opportunity_source: 'pipeline_opportunities',
    classification_source: 'opportunity_prefill',
    initial_solution_profile: {
      solution_name: 'GridPulse APM',
      vendor_name: 'Apex Tech',
      deployment_model: 'Hybrid'
    }
  });

  assert.equal(withOpportunityAndSolution.primary_opportunity_source, 'pipeline_opportunities');
  assert.equal(withOpportunityAndSolution.classification_source, 'opportunity_prefill');
  assert.deepEqual(withOpportunityAndSolution.initial_solution_profile, {
    solution_name: 'GridPulse APM',
    vendor_name: 'Apex Tech',
    solution_description: '',
    solution_form: '',
    deployment_model: 'Hybrid'
  });
  assert.equal('analysis_horizon_years' in minimal, false);

  const withCustomHorizon = buildCreateProjectPayload({
    project_name: 'Meridian Five-Year Assessment',
    customer_organization_name: 'Meridian Corp',
    analysis_horizon_years: 5
  });
  assert.equal(withCustomHorizon.analysis_horizon_years, 5);

  const withOutOfBoundsHigh = buildCreateProjectPayload({
    project_name: 'Meridian Clamped High',
    customer_organization_name: 'Meridian Corp',
    analysis_horizon_years: 28
  });
  assert.equal(withOutOfBoundsHigh.analysis_horizon_years, 20);

  const withOutOfBoundsLow = buildCreateProjectPayload({
    project_name: 'Meridian Clamped Low',
    customer_organization_name: 'Meridian Corp',
    analysis_horizon_years: 0
  });
  assert.equal(withOutOfBoundsLow.analysis_horizon_years, 1);
});

test('extractVEEdgeError unwraps structured VE envelope and HTTP Response context cleanly', async () => {
  const fromEnvelope = await extractVEEdgeError(null, {
    success: false,
    error: {
      code: 'VE_QUOTA_EXCEEDED',
      message: 'Quota limit reached for VE business cases.',
      details: { limit: 5, used: 5 }
    }
  });
  assert.ok(fromEnvelope instanceof VEClientError);
  assert.equal(fromEnvelope.code, 'VE_QUOTA_EXCEEDED');
  assert.equal(fromEnvelope.message, 'Quota limit reached for VE business cases.');
  assert.deepEqual(fromEnvelope.details, { limit: 5, used: 5 });

  const mockResponse = new Response(
    JSON.stringify({
      success: false,
      error: {
        code: 'VE_FEATURE_NOT_ENTITLED',
        message: 'Value Engineering is disabled on this workspace tier.'
      }
    }),
    { status: 403, headers: { 'Content-Type': 'application/json' } }
  );
  const fromHttp = await extractVEEdgeError(
    { message: 'Edge Function returned a non-2xx status code', context: mockResponse },
    null
  );
  assert.equal(fromHttp.code, 'VE_FEATURE_NOT_ENTITLED');
  assert.equal(fromHttp.message, 'Value Engineering is disabled on this workspace tier.');
});

test('computeRecommendedNextAction guides progression across flags, classifications, objective, AI, and Step 2', () => {
  const withFlags = makeMockDetail({
    open_impact_flags: [
      {
        id: 'flag-1',
        org_id: 'org-1',
        ve_project_id: 'proj-1',
        source_object_type: 've_project_context_snapshot',
        source_object_id: 'snap-2',
        change_type: 'classification_or_context_changed',
        change_summary: 'Segment changed',
        affected_object_type: 'workflow',
        severity: 'review_required',
        flag_status: 'open',
        created_at: '2026-12-17T00:00:00.000Z'
      }
    ]
  });
  assert.equal(computeRecommendedNextAction(withFlags).targetSection, 'step_1');
  assert.match(computeRecommendedNextAction(withFlags).title, /Impact Review/i);

  const partialCls = makeMockDetail();
  partialCls.project.classification_status = 'partial';
  assert.match(computeRecommendedNextAction(partialCls).title, /3D Project Classification/i);

  const missingObj = makeMockDetail();
  missingObj.project.project_objective = '   ';
  assert.match(computeRecommendedNextAction(missingObj).title, /Engagement Objective/i);

  const noAi = makeMockDetail();
  assert.match(computeRecommendedNextAction(noAi).title, /VE-AI-01/i);

  const readyStep2 = makeMockDetail({
    latest_ai_context_runs: [
      {
        id: 'run-1',
        org_id: 'org-1',
        ve_project_id: 'proj-1',
        reasoning_component_id: 'VE-AI-01',
        model_provider: 'google_gemini',
        model_identifier: 'gemini-3.1-flash-lite',
        prompt_version: '1.0',
        output_schema_version: '1.0',
        context_version_id: null,
        output_payload: null,
        output_status: 'completed',
        review_status: 'pending_review',
        started_at: '2026-12-17T00:00:00.000Z',
        completed_at: '2026-12-17T00:01:00.000Z'
      }
    ]
  });
  assert.equal(computeRecommendedNextAction(readyStep2).targetSection, 'step_2');
});

test('VE workflow metadata covers all 4 phases and 14 canonical steps backed by frozen taxonomy counts', () => {
  assert.equal(VE_PHASES.length, 4);
  assert.equal(formatVEPhaseLabel('PHASE_1'), 'Phase 1 · Context & Solution');
  assert.equal(formatVEPhaseLabel('PHASE_4'), 'Phase 4 · Business Case');

  for (let step = 1; step <= 14; step += 1) {
    assert.ok(VE_STEP_UNLOCK_INFO[step], `Missing VE_STEP_UNLOCK_INFO for step ${step}`);
    assert.ok(VE_STEP_UNLOCK_INFO[step].capabilities.length > 0);
  }

  const veConfig = getVEConfigurationService();
  const sectors = veConfig.listBusinessSectors();
  const totalSegments = sectors.reduce((sum, s) => sum + s.segments.length, 0);
  const motions = veConfig.listRevenueMotions();
  const domains = veConfig.listSolutionDomains();
  const totalCategories = domains.reduce((sum, d) => sum + d.categories.length, 0);

  assert.equal(sectors.length, 12);
  assert.equal(totalSegments, 80);
  assert.equal(motions.solution_engagement_motions.length, 6);
  assert.equal(motions.customer_growth_motions.length, 4);
  assert.equal(domains.length, 15);
  assert.equal(totalCategories, 66);
});

test('Value Engineering UI files enforce tenant isolation, UOAMS sharing, and zero hardcoded PDF fixtures', () => {
  const veRoot = path.resolve(process.cwd(), 'src/apps/revos/value-engineering');
  const collectTsFiles = (dir: string): string[] => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.flatMap((entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return collectTsFiles(fullPath);
      return entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') ? [fullPath] : [];
    });
  };

  const files = collectTsFiles(veRoot);
  assert.ok(files.length >= 9, 'Expected modular Phase 3 VE files');

  for (const filePath of files) {
    const source = fs.readFileSync(filePath, 'utf8');
    assert.equal(
      /ABC Pharmaceutical/i.test(source),
      false,
      `Hardcoded reference fixture text detected in ${filePath}`
    );
  }

  const moduleSource = fs.readFileSync(path.join(veRoot, 'ValueEngineeringModule.tsx'), 'utf8');
  assert.match(moduleSource, /subscribeRevOSUserChange/);
  assert.match(moduleSource, /subscribeRevOSOrgChange/);
  assert.match(moduleSource, /resolveAuthenticatedRevOSUser/);
  assert.match(moduleSource, /RecordAccessModal/);
  assert.match(moduleSource, /resourceType="ve_project"/);
  assert.match(moduleSource, /valueEngineeringService/);

  const serviceSource = fs.readFileSync(
    path.join(veRoot, 'services/valueEngineeringService.ts'),
    'utf8'
  );
  assert.match(serviceSource, /supabase\.functions\.invoke\('value-engineering'/);
  assert.match(serviceSource, /Authorization: `Bearer \$\{accessToken\}`/);
});
