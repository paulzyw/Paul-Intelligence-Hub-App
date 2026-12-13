import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildGTMOSArchiveBundle,
  buildGTMOSArchiveFilename,
  buildGTMOSStrategyDbPayload,
  GTMOS_ARCHIVE_FORMAT,
  GTMOS_ARCHIVE_SCHEMA_VERSION,
  hydrateGTMOSProjectFromDbRow,
  materializeImportedGTMOSProjects,
  parseAndVerifyGTMOSArchive,
  resolveImportedCampaignTitle,
  serializeGTMOSArchive
} from '../src/apps/revos/gtmos/services/gtmosArchiveService';
import { EMPTY_ONBOARDING_FIELDS } from '../src/apps/revos/gtmos/initialState';
import type { GTMOSProject } from '../src/apps/revos/gtmos/types';

function makeRichProject(overrides: Partial<GTMOSProject> = {}): GTMOSProject {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    org_id: 'org-source-999',
    creator_id: 'user-source-alice',
    owner_membership_id: 'mem-source-alice',
    organizational_unit_id: 'unit-source-north-america',
    title: 'Global Enterprise Expansion Q4',
    market_segment: 'Enterprise FinTech',
    strategic_objective: 'Reach $25M net new ARR',
    currentStep: 22,
    onboarding: {
      ...EMPTY_ONBOARDING_FIELDS,
      companyName: 'Acme FinTech',
      industry: 'FinTech',
      ARR: '$12M',
      revenueTarget: '$25M'
    },
    aiReasoning: 'Multi-threaded outbound combined with partner co-sell.',
    aiVulnerabilities: ['Long enterprise procurement cycle'],
    readinessScore: 86,
    pillars: {
      pillar_1_market_segmentation: {
        title: 'Market Segmentation',
        subtitle: 'Tier 1 Enterprise',
        percentageComplete: 100,
        summary: 'Focus on Tier-1 regulated banks.',
        keyMetrics: [{ label: 'TAM', value: '$4.2B' }],
        strategicPoints: ['Target EMEA and North America payment processors']
      }
    },
    tasks: [
      {
        id: 'task-1',
        program: 'Outbound',
        title: 'Build executive account list',
        description: 'Identify top 100 CFO buyers',
        owner: 'VP Growth',
        dueDate: '2026-12-30',
        status: 'in_progress',
        priority: 'high'
      }
    ],
    simulationData: [{ quarter: 'Q1', baseline: 1200000, projected: 1850000 }],
    simulationConfig: {
      marketingBudget: 45000,
      pricingMultiplier: 1.15,
      salesCycleSpeed: 0.9,
      conversionRate: 3.1,
      primaryGTMPath: 'hybrid',
      acv: 85000
    },
    risks: [
      {
        id: 'risk-1',
        title: 'SOC2 Review Delay',
        level: 'Orange',
        probability: 'Medium',
        impact: 'High',
        description: 'Security reviews elongate Q1 closes',
        mitigation: 'Pre-bundle trust portal package'
      }
    ],
    recommendations: [
      {
        id: 'rec-1',
        category: 'Enablement',
        title: 'Launch CFO ROI Calculator',
        impact: 'High',
        effort: 'Low',
        actionableSteps: 'Embed benchmark payback calculator in outreach.'
      }
    ],
    riskReasoningLog: '## Defense Audit Log\nAll critical dependencies verified.',
    gtmStrategyDraft: {
      pillar_1_market_segmentation: ['Focus on Tier-1 FinTech accounts']
    },
    gtmCanvas: {
      icp: 'Regulated FinTech $50M+ ARR'
    },
    gtmExecutionPlan: {
      programName: 'Q4 Expansion Program',
      description: 'Enterprise revenue rollout',
      strategicObjective: 'Scale $25M ARR',
      revenueGoal: '$25,000,000',
      businessGoal: 'Capture 60 net new enterprise logos',
      launchPeriod: 'Q4 2026',
      status: 'Active',
      executiveSponsor: 'CRO',
      workstreams: [],
      governance: {
        raciAssignment: 'CRO Accountable',
        reviewCadence: 'Weekly',
        escalationPath: 'VP Sales -> CRO'
      },
      executiveSummary: 'Focused enterprise motion.'
    },
    archivedExecutionPlan: {
      programName: 'Locked Execution Baseline',
      description: 'Locked plan',
      strategicObjective: 'Scale $25M ARR',
      revenueGoal: '$25,000,000',
      businessGoal: 'Capture 60 logos',
      launchPeriod: 'Q4 2026',
      status: 'Locked',
      executiveSponsor: 'CRO',
      workstreams: [],
      governance: {
        raciAssignment: 'CRO Accountable',
        reviewCadence: 'Weekly',
        escalationPath: 'CRO'
      },
      executiveSummary: 'Locked baseline.'
    },
    revenueDecomposition: {
      config: {
        revenueTarget: '25000000',
        timeHorizon: '12',
        acv: '85000',
        winRate: '24',
        pipelineCoverageRatio: '3.5',
        sqlConversionRate: '40',
        mqlConversionRate: '30',
        marketingCapacity: '4',
        salesCapacity: '10',
        partnerCapacity: '2',
        customerSuccessCapacity: '4'
      },
      result: {
        customersRequired: '295',
        dealsRequired: '295',
        pipelineRequired: '87500000',
        opportunitiesRequired: '1230',
        sqlRequired: '3075',
        mqlRequired: '10250',
        marketingCapacityRequired: '5',
        salesCapacityRequired: '11',
        partnerCapacityRequired: '2',
        customerSuccessCapacityRequired: '4'
      }
    },
    simulationStrategicOptions: {
      segments: ['Enterprise', 'Upper Mid-Market', 'Regulated Banking']
    },
    simulationHeuristics: {
      segments: [{ opportunities: 1.2, winRate: 1.05, acv: 1.15, cycleLength: 0.9 }]
    },
    executiveDashboardRollup: {
      section_a_attainment: {
        health_score: 88,
        narrative_brief: 'Execution pace tracking ahead of baseline.'
      },
      section_b_strategic_deltas: [],
      section_c_risk_radar: [],
      section_d_predictive_forecast: {
        predicted_attainment_percentage: 94,
        trajectory_narrative: 'On trajectory for target attainment.',
        scenario_levers: []
      },
      section_f_friction_analysis: {
        primary_bottleneck_node: 'Security Review',
        average_delay_days: 9,
        unblocking_recommendation: 'Automate security packet sharing'
      },
      section_g_market_signals: {
        competitor_dynamic: 'Legacy vendors discounting 15%',
        execution_pacing_gap: '+4%',
        strategic_pivot_recommendation: 'Lead with TCO payback'
      }
    },
    ...overrides
  };
}

test('Multi-campaign .gtmos export preserves all 22-step fields and strips source identity/tenant metadata', async () => {
  const projA = makeRichProject();
  const projB = makeRichProject({
    id: '22222222-2222-4222-8222-222222222222',
    title: 'APAC Partner Co-Sell Motion',
    market_segment: 'Cloud Infrastructure',
    readinessScore: 74,
    currentStep: 14
  });

  const bundle = await buildGTMOSArchiveBundle([projA, projB], new Date('2026-12-13T08:00:00Z'));
  assert.equal(bundle.format, GTMOS_ARCHIVE_FORMAT);
  assert.equal(bundle.schemaVersion, GTMOS_ARCHIVE_SCHEMA_VERSION);
  assert.equal(bundle.campaigns.length, 2);
  assert.match(bundle.checksumSha256, /^[a-f0-9]{64}$/);

  const rawJson = serializeGTMOSArchive(bundle);
  assert.equal(rawJson.includes('user-source-alice'), false);
  assert.equal(rawJson.includes('org-source-999'), false);
  assert.equal(rawJson.includes('mem-source-alice'), false);
  assert.equal(rawJson.includes('unit-source-north-america'), false);
  assert.equal(rawJson.includes('11111111-1111-4111-8111-111111111111'), false);

  const verified = await parseAndVerifyGTMOSArchive(rawJson);
  assert.equal(verified.ok, true);
  if (!verified.ok) return;

  assert.equal(verified.bundle.campaigns.length, 2);
  const first = verified.bundle.campaigns[0];
  assert.equal(first.summary.title, 'Global Enterprise Expansion Q4');
  assert.ok(first.summary.completedModules.includes('executiveDashboard'));
  assert.ok(first.summary.completedModules.includes('simulation'));
  assert.deepEqual(first.data.simulationStrategicOptions, projA.simulationStrategicOptions);
  assert.deepEqual(first.data.simulationHeuristics, projA.simulationHeuristics);
  assert.deepEqual(first.data.simulationData, projA.simulationData);
  assert.equal(first.data.riskReasoningLog, projA.riskReasoningLog);
  assert.deepEqual(first.data.executiveDashboardRollup, projA.executiveDashboardRollup);
});

test('Tampered .gtmos archive fails SHA-256 integrity verification', async () => {
  const proj = makeRichProject();
  const bundle = await buildGTMOSArchiveBundle([proj], new Date('2026-12-13T08:00:00Z'));
  const tampered = {
    ...bundle,
    campaigns: [
      {
        ...bundle.campaigns[0],
        data: {
          ...bundle.campaigns[0].data,
          title: 'Tampered Campaign Title'
        }
      }
    ]
  };

  const parsed = await parseAndVerifyGTMOSArchive(JSON.stringify(tampered));
  assert.equal(parsed.ok, false);
  if (!parsed.ok) {
    assert.match(parsed.error, /checksum mismatch/i);
  }
});

test('Cross-user import assigns brand-new UUIDs, recipient ownership, and collision-safe titles', async () => {
  const proj = makeRichProject();
  const bundle = await buildGTMOSArchiveBundle([proj], new Date('2026-12-13T08:00:00Z'));
  const parsed = await parseAndVerifyGTMOSArchive(serializeGTMOSArchive(bundle));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const imported = materializeImportedGTMOSProjects({
    entries: [{ entry: parsed.bundle.campaigns[0] }],
    existingTitles: ['Global Enterprise Expansion Q4'],
    importerUserId: 'user-recipient-bob',
    activeOrgId: 'org-recipient-456',
    ownerMembershipId: 'mem-recipient-bob',
    organizationalUnitId: 'unit-recipient-emea'
  });

  assert.equal(imported.length, 1);
  const bobProj = imported[0];
  assert.notEqual(bobProj.id, proj.id);
  assert.match(
    bobProj.id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  );
  assert.equal(bobProj.creator_id, 'user-recipient-bob');
  assert.equal(bobProj.org_id, 'org-recipient-456');
  assert.equal(bobProj.owner_membership_id, 'mem-recipient-bob');
  assert.equal(bobProj.organizational_unit_id, 'unit-recipient-emea');
  assert.equal(bobProj.title, 'Global Enterprise Expansion Q4 (Imported)');
  assert.equal(
    resolveImportedCampaignTitle('Unique Title', ['Global Enterprise Expansion Q4']),
    'Unique Title'
  );
  assert.deepEqual(bobProj.executiveDashboardRollup, proj.executiveDashboardRollup);
  assert.deepEqual(bobProj.archivedExecutionPlan, proj.archivedExecutionPlan);
});

test('DB serialization & hydration round-trips all 22-step fields without dropping simulation or audit data', () => {
  const proj = makeRichProject();
  const payload = buildGTMOSStrategyDbPayload(proj, {
    org_id: 'org-1',
    creator_id: 'user-1',
    owner_membership_id: 'mem-1',
    organizational_unit_id: 'unit-1'
  });

  const hydrated = hydrateGTMOSProjectFromDbRow(payload);
  assert.deepEqual(hydrated.simulationData, proj.simulationData);
  assert.deepEqual(hydrated.simulationStrategicOptions, proj.simulationStrategicOptions);
  assert.deepEqual(hydrated.simulationHeuristics, proj.simulationHeuristics);
  assert.equal(hydrated.riskReasoningLog, proj.riskReasoningLog);
  assert.deepEqual(hydrated.executiveDashboardRollup, proj.executiveDashboardRollup);
  assert.deepEqual(hydrated.archivedExecutionPlan, proj.archivedExecutionPlan);
});

test('Archive filename generation handles single and multi-campaign exports cleanly', () => {
  const proj = makeRichProject();
  const date = new Date('2026-12-13T08:00:00Z');
  assert.equal(
    buildGTMOSArchiveFilename([proj], date),
    'gtmos-archive-global-enterprise-expansion-q4-2026-12-13.gtmos'
  );
  assert.equal(
    buildGTMOSArchiveFilename([proj, makeRichProject({ id: '2' })], date),
    'gtmos-archive-2-campaigns-2026-12-13.gtmos'
  );
});

test('GTMOSModule exposes Export/Import in GTM Strategy List header only and keeps strategy cards clean', () => {
  const gtmosSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/gtmos/GTMOSModule.tsx'),
    'utf8'
  );
  assert.match(gtmosSrc, /aria-label="Import GTMOS campaign archive"/);
  assert.match(gtmosSrc, /aria-label="Archive and export GTMOS campaigns"/);
  assert.match(gtmosSrc, /<GTMOSExportArchiveModal/);
  assert.match(gtmosSrc, /<GTMOSImportArchiveModal/);

  const cardBlockMatch = gtmosSrc.match(
    /\{visibleProjects\.map\(p => \{[\s\S]*?aria-label=\{`Delete \$\{p\.title\}`\}/
  );
  assert.ok(cardBlockMatch, 'Strategy card render block should exist');
  assert.equal(
    /isExportArchiveModalOpen|Archive & export/i.test(cardBlockMatch[0]),
    false,
    'Individual strategy cards must not include Export/Archive buttons'
  );
});
