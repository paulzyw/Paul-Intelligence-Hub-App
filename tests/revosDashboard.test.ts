import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGtmosDashboardData,
  buildLeadsDashboardData,
  buildPipelineDashboardData,
  buildPipelineDashboardDataFromCanvasItems,
  buildRecentActivities,
  classifyDashboardError,
  fetchRevOSDashboardSnapshot,
  formatCompactCurrency,
  resolveDashboardAdoptionState,
  type EngineBranchResult,
  type GtmosDashboardData,
  type LeadsDashboardData,
  type PipelineDashboardData
} from '../src/apps/revos/dashboard/services/revosDashboardService';

const ready = <T,>(data: T): EngineBranchResult<T> => ({ status: 'ready', data });
const errBranch = <T,>(
  status: 'error' | 'permission_denied',
  errorMessage: string
): EngineBranchResult<T> => ({
  status,
  errorMessage,
  data: null
});

test('Case 1: New User (zero records across all engines) resolves first_time state cleanly', () => {
  const gtmos = buildGtmosDashboardData([]);
  const leads = buildLeadsDashboardData({
    leads: [],
    qualResults: [],
    mqlSqlPromos: [],
    sqlOppPromos: []
  });
  const pipeline = buildPipelineDashboardData({
    opportunities: [],
    assessments: []
  });

  assert.equal(gtmos.totalStrategies, 0);
  assert.equal(leads.totalLeads, 0);
  assert.equal(leads.mqlToSqlRate, null);
  assert.equal(pipeline.totalOpportunities, 0);
  assert.equal(pipeline.averageWinability, null);
  assert.equal(pipeline.totalPipelineValue, 0);

  const branches = {
    gtmos: ready(gtmos),
    leads: ready(leads),
    pipeline: ready(pipeline)
  };
  assert.equal(resolveDashboardAdoptionState(branches), 'first_time');
  assert.equal(buildRecentActivities(branches).length, 0);
});

test('Case 2: Single-Engine GTMOS User keeps 1:1 parity with GTM Strategy List and prioritizes attention items', () => {
  const gtmos = buildGtmosDashboardData([
    {
      id: 'gtm-archived-plan',
      title: 'Execution Archived Strategy',
      market_segment: 'Cloud Security',
      raw_input: {
        currentStep: 16,
        archivedExecutionPlan: { status: 'Archived for Execution' }
      },
      structured_intelligence: { readinessScore: 80 },
      updated_at: '2026-11-28T10:00:00Z'
    },
    {
      id: 'gtm-healthy',
      title: 'Enterprise North America Expansion',
      market_segment: 'B2B SaaS',
      raw_input: { currentStep: 12 },
      structured_intelligence: { readinessScore: 84, aiVulnerabilities: [] },
      created_at: '2026-11-20T10:00:00Z',
      updated_at: '2026-11-29T12:00:00Z'
    },
    {
      id: 'gtm-risk',
      title: 'APAC Mid-Market Launch',
      market_segment: 'FinTech',
      raw_input: { currentStep: 6 },
      structured_intelligence: { readinessScore: 52, aiVulnerabilities: ['Pricing mismatch'] },
      created_at: '2026-11-21T10:00:00Z',
      updated_at: '2026-11-25T10:00:00Z'
    }
  ]);

  assert.equal(gtmos.totalStrategies, 3);
  assert.equal(gtmos.activeStrategies, 3);
  assert.equal(gtmos.completedStrategies, 0);
  assert.equal(gtmos.needsAttentionCount, 1);
  assert.equal(gtmos.averageReadinessScore, 72);
  assert.equal(gtmos.ongoingStrategies.length, 3);
  assert.equal(gtmos.ongoingStrategies[0].id, 'gtm-risk');
  assert.equal(gtmos.ongoingStrategies[0].attentionNeeded, true);
  assert.equal(
    gtmos.ongoingStrategies[0].targetUrl,
    '/product/revos/gtmos?projectId=gtm-risk&resume=true'
  );

  const branches = {
    gtmos: ready(gtmos),
    leads: ready(
      buildLeadsDashboardData({ leads: [], qualResults: [], mqlSqlPromos: [], sqlOppPromos: [] })
    ),
    pipeline: ready(buildPipelineDashboardData({ opportunities: [], assessments: [] }))
  };
  assert.equal(resolveDashboardAdoptionState(branches), 'progressive');
  assert.ok(buildRecentActivities(branches).length >= 2);
});

test('Case 3: Single-Engine Leads User computes MQL/SQL/Converted counts, eligible SQLs, and MQL->SQL rate', () => {
  const leads = buildLeadsDashboardData({
    leads: [
      {
        id: 'l-deleted',
        first_name: 'Ghost',
        last_name: 'Lead',
        company_name: 'Deleted Co',
        status: 'SQL',
        created_at: '2026-11-01T10:00:00Z'
      },
      {
        id: 'l-new',
        first_name: 'Ava',
        last_name: 'Patel',
        company_name: 'Acme Cloud',
        status: 'New',
        created_at: '2026-11-28T08:00:00Z',
        updated_at: '2026-11-28T08:00:00Z'
      },
      {
        id: 'l-mql',
        first_name: 'Liam',
        last_name: 'Chen',
        company_name: 'Vertex AI',
        status: 'Qualified',
        created_at: '2026-11-24T08:00:00Z',
        updated_at: '2026-11-26T09:00:00Z'
      },
      {
        id: 'l-sql',
        first_name: 'Maya',
        last_name: 'Ross',
        company_name: 'Orbit Systems',
        job_title: 'VP RevOps',
        status: 'SQL',
        created_at: '2026-11-22T08:00:00Z',
        updated_at: '2026-11-29T09:00:00Z'
      },
      {
        id: 'l-opp',
        first_name: 'Noah',
        last_name: 'Kim',
        company_name: 'Helios Bio',
        status: 'Opportunity',
        created_at: '2026-11-15T08:00:00Z',
        updated_at: '2026-11-27T09:00:00Z'
      }
    ],
    qualResults: [
      {
        lead_id: 'l-mql',
        qualification_status: 'Highly Qualified MQL',
        qualification_score: 86,
        recommendations: { handover_ticket: { is_handed_over: true } },
        evaluated_at: '2026-11-25T12:00:00Z'
      },
      {
        lead_id: 'l-sql',
        qualification_status: 'Qualified MQL',
        qualification_score: 79,
        recommendations: { handover_ticket: { is_handed_over: true } },
        evaluated_at: '2026-11-23T12:00:00Z'
      }
    ],
    mqlSqlPromos: [{ lead_id: 'l-sql', promoted_at: '2026-11-26T12:00:00Z' }],
    sqlOppPromos: [{ lead_id: 'l-opp', opportunity_id: 'opp-1', promoted_at: '2026-11-27T12:00:00Z' }],
    deletedLeadIds: new Set(['l-deleted'])
  });

  assert.equal(leads.totalLeads, 4);
  assert.equal(leads.activeLeadsCount, 3); // totalLeads (4) - unprocessed "Lead" (l-new = 1)
  assert.equal(leads.mqlCount, 2); // Lead Canvas MQL Column: l-mql + l-sql (handed over)
  assert.equal(leads.sqlCount, 1); // Lead Canvas SQL Column: l-sql
  assert.equal(leads.convertedOpportunitiesCount, 1); // Lead Canvas Opportunity Column: l-opp
  // Matches LeadCanvas MQL -> SQL ratio: sqlLeads (1) / mqlLeads (2) => 50%
  assert.equal(leads.mqlToSqlRate, 50);
  assert.equal(leads.eligibleSqlLeads.length, 1);
  assert.equal(leads.eligibleSqlLeads[0].id, 'l-sql');
  assert.equal(
    leads.eligibleSqlLeads[0].targetUrl,
    '/product/revos/leads?action=qualify_sql&leadId=l-sql'
  );
  // Active leads under qualification exclude unprocessed "Lead" label (l-new)
  assert.equal(leads.ongoingLeads.length, 3);
  assert.equal(leads.ongoingLeads.some((item) => item.id === 'l-new'), false);
  assert.equal(leads.ongoingLeads[0].id, 'l-sql');
});

test('Case 4: Pipeline User deduplicates assessment_sequence strictly and flags high risk', () => {
  const pipeline = buildPipelineDashboardData({
    opportunities: [
      {
        pipeline_id: 'pipe-1',
        opportunity_id: 'opp-1',
        customer_name: 'Orbit Systems',
        opportunity_name: 'Orbit Platform Rollout',
        deal_value: 250000,
        currency: 'USD',
        pipeline_stage: 'Proposal',
        sales_stage: 'Validating Value',
        lifecycle_status: 'ACTIVE',
        created_at: '2026-11-10T10:00:00Z',
        updated_at: '2026-11-28T10:00:00Z'
      },
      {
        pipeline_id: 'pipe-2',
        opportunity_id: 'opp-2',
        customer_name: 'Zenith Corp',
        opportunity_name: 'Zenith Renewal + Expansion',
        deal_value: 150000,
        currency: 'USD',
        pipeline_stage: 'Negotiation',
        sales_stage: 'Negotiation/Commit',
        lifecycle_status: 'ACTIVE',
        created_at: '2026-11-12T10:00:00Z',
        updated_at: '2026-11-29T10:00:00Z'
      },
      {
        pipeline_id: 'pipe-closed',
        opportunity_id: 'opp-3',
        customer_name: 'Delta Logistics',
        opportunity_name: 'Delta Closed Deal',
        deal_value: 500000,
        currency: 'USD',
        pipeline_stage: 'Closed Won',
        lifecycle_status: 'CLOSED_WON',
        created_at: '2026-11-01T10:00:00Z',
        updated_at: '2026-11-18T10:00:00Z'
      }
    ],
    assessments: [
      // Older sequence on pipe-1 must NOT overwrite latest sequence 2
      {
        assessment_id: 'a-1-old',
        pipeline_id: 'pipe-1',
        assessment_sequence: 1,
        assessment_status: 'COMPLETED',
        risk_adjusted_winability: 82,
        pipeline_health: 'STRONG',
        completed_at: '2026-11-20T10:00:00Z'
      },
      {
        assessment_id: 'a-1-new',
        pipeline_id: 'pipe-1',
        assessment_sequence: 2,
        assessment_status: 'COMPLETED',
        risk_adjusted_winability: 42,
        pipeline_health: 'CRITICAL',
        completed_at: '2026-11-28T15:00:00Z'
      },
      // Failed higher sequence ignored
      {
        assessment_id: 'a-1-failed',
        pipeline_id: 'pipe-1',
        assessment_sequence: 3,
        assessment_status: 'FAILED',
        risk_adjusted_winability: 10,
        pipeline_health: 'CRITICAL'
      },
      {
        assessment_id: 'a-2',
        pipeline_id: 'pipe-2',
        assessment_sequence: 1,
        assessment_status: 'COMPLETED',
        risk_adjusted_winability: 78,
        pipeline_health: 'STRONG',
        completed_at: '2026-11-29T11:00:00Z'
      },
      // Closed deal assessment must not distort active winability average
      {
        assessment_id: 'a-closed',
        pipeline_id: 'pipe-closed',
        assessment_sequence: 1,
        assessment_status: 'COMPLETED',
        risk_adjusted_winability: 100,
        pipeline_health: 'STRONG',
        completed_at: '2026-11-18T10:00:00Z'
      }
    ]
  });

  assert.equal(pipeline.totalOpportunities, 3);
  assert.equal(pipeline.activeOpportunitiesCount, 2);
  assert.equal(pipeline.closedWonCount, 1);
  assert.equal(pipeline.assessedActiveCount, 2);
  assert.equal(pipeline.averageWinability, 60); // (42 + 78) / 2
  assert.equal(pipeline.highRiskCount, 1); // pipe-1 CRITICAL
  assert.equal(pipeline.totalPipelineValue, 400000); // 250k + 150k active only
  assert.equal(pipeline.currency, 'USD');
  assert.equal(pipeline.hasMixedCurrencies, false);
  assert.equal(pipeline.ongoingOpportunities[0].pipelineId, 'pipe-1'); // Critical prioritized
  assert.equal(pipeline.ongoingOpportunities[0].winability, 42);
});

test('Mixed currencies in Pipeline never produce a corrupted cross-currency total', () => {
  const pipeline = buildPipelineDashboardData({
    opportunities: [
      {
        pipeline_id: 'p-usd',
        customer_name: 'US Co',
        opportunity_name: 'US Deal',
        deal_value: 100000,
        currency: 'USD',
        lifecycle_status: 'ACTIVE'
      },
      {
        pipeline_id: 'p-eur',
        customer_name: 'EU Co',
        opportunity_name: 'EU Deal',
        deal_value: 80000,
        currency: 'EUR',
        lifecycle_status: 'ACTIVE'
      }
    ],
    assessments: []
  });

  assert.equal(pipeline.hasMixedCurrencies, true);
  assert.equal(pipeline.totalPipelineValue, null);
  assert.equal(pipeline.currency, null);
  assert.equal(pipeline.currencyBreakdown.length, 2);
  assert.equal(formatCompactCurrency(pipeline.totalPipelineValue, 'USD'), '--');
});

test('Case 5 & Case 6: Progressive Multi-Engine & Full Active User chronological Recent Activities', () => {
  const gtmos = buildGtmosDashboardData([
    {
      id: 'g-1',
      title: 'Global Expansion',
      raw_input: { currentStep: 8 },
      structured_intelligence: { readinessScore: 76 },
      created_at: '2026-11-10T09:00:00Z',
      updated_at: '2026-11-29T18:00:00Z'
    }
  ]);
  const leads = buildLeadsDashboardData({
    leads: [
      {
        id: 'l-1',
        first_name: 'Elena',
        last_name: 'Vance',
        company_name: 'NovaTech',
        status: 'New',
        created_at: '2026-11-29T16:00:00Z',
        updated_at: '2026-11-29T16:00:00Z'
      }
    ],
    qualResults: [],
    mqlSqlPromos: [],
    sqlOppPromos: []
  });
  const pipeline = buildPipelineDashboardData({
    opportunities: [
      {
        pipeline_id: 'p-1',
        customer_name: 'NovaTech',
        opportunity_name: 'NovaTech Enterprise',
        deal_value: 120000,
        currency: 'USD',
        lifecycle_status: 'ACTIVE',
        created_at: '2026-11-29T17:00:00Z',
        updated_at: '2026-11-29T17:00:00Z'
      }
    ],
    assessments: []
  });

  assert.equal(
    resolveDashboardAdoptionState({
      gtmos: ready(gtmos),
      leads: ready(leads),
      pipeline: ready({ ...pipeline, totalOpportunities: 0, activeOpportunitiesCount: 0, ongoingOpportunities: [], activities: [] })
    }),
    'progressive'
  );

  const fullBranches = {
    gtmos: ready(gtmos),
    leads: ready(leads),
    pipeline: ready(pipeline)
  };
  assert.equal(resolveDashboardAdoptionState(fullBranches), 'active');

  const activities = buildRecentActivities(fullBranches, 15);
  assert.equal(activities[0].engine, 'gtmos');
  assert.equal(activities[1].engine, 'pipeline');
  assert.equal(activities[2].engine, 'leads');
});

test('Case 7: Historical-Only User keeps total counts, sets active counts to 0, and clears ongoing lists', () => {
  const gtmos = buildGtmosDashboardData([
    {
      id: 'g-done',
      title: '2026 Launch Plan',
      raw_input: { currentStep: 22 },
      structured_intelligence: { readinessScore: 91 },
      created_at: '2026-10-01T10:00:00Z',
      updated_at: '2026-11-01T10:00:00Z'
    }
  ]);
  const leads = buildLeadsDashboardData({
    leads: [
      { id: 'l-unprocessed', first_name: 'Sam', last_name: 'Lee', status: 'New', created_at: '2026-10-05T10:00:00Z' }
    ],
    qualResults: [],
    mqlSqlPromos: [],
    sqlOppPromos: []
  });
  const pipeline = buildPipelineDashboardData({
    opportunities: [
      {
        pipeline_id: 'p-lost',
        customer_name: 'Beta Co',
        opportunity_name: 'Beta Deal',
        deal_value: 90000,
        currency: 'USD',
        pipeline_stage: 'Closed Lost',
        lifecycle_status: 'CLOSED_LOST',
        updated_at: '2026-11-10T10:00:00Z'
      }
    ],
    assessments: []
  });

  assert.equal(gtmos.totalStrategies, 1);
  assert.equal(gtmos.activeStrategies, 1);
  assert.equal(gtmos.completedStrategies, 1);
  assert.equal(gtmos.ongoingStrategies.length, 1);
  assert.equal(gtmos.ongoingStrategies[0].id, 'g-done');

  assert.equal(leads.totalLeads, 1);
  assert.equal(leads.activeLeadsCount, 0);
  assert.equal(leads.eligibleSqlLeads.length, 0);
  assert.equal(leads.ongoingLeads.length, 0);

  assert.equal(pipeline.totalOpportunities, 1);
  assert.equal(pipeline.activeOpportunitiesCount, 0);
  assert.equal(pipeline.closedLostCount, 1);
  assert.equal(pipeline.ongoingOpportunities.length, 0);
});

test('Case 8: Independent engine failure & permission classification never collapse healthy siblings', () => {
  const permErr = classifyDashboardError({ code: '42501', message: 'permission denied for table mql_leads' });
  const netErr = classifyDashboardError({ message: 'Failed to fetch' });

  assert.equal(permErr.status, 'permission_denied');
  assert.equal(netErr.status, 'error');

  const partialSnapshotBranches = {
    gtmos: ready(buildGtmosDashboardData([{ id: 'g-1', title: 'Healthy GTM', raw_input: { currentStep: 4 }, updated_at: '2026-11-29T10:00:00Z' }])),
    leads: errBranch<LeadsDashboardData>('permission_denied', permErr.message),
    pipeline: errBranch<PipelineDashboardData>('error', netErr.message)
  };

  assert.equal(partialSnapshotBranches.gtmos.status, 'ready');
  assert.equal(partialSnapshotBranches.leads.status, 'permission_denied');
  assert.equal(partialSnapshotBranches.pipeline.status, 'error');
  assert.equal(resolveDashboardAdoptionState(partialSnapshotBranches), 'progressive');
  assert.equal(buildRecentActivities(partialSnapshotBranches).length, 1);
});

test('Strict Isolation: unauthenticated dashboard fetch refuses data exposure across all 3 engines', async () => {
  const snapshot = await fetchRevOSDashboardSnapshot();
  assert.equal(snapshot.userId, null);
  assert.equal(snapshot.gtmos.status, 'permission_denied');
  assert.equal(snapshot.leads.status, 'permission_denied');
  assert.equal(snapshot.pipeline.status, 'permission_denied');
  assert.equal(snapshot.recentActivities.length, 0);
});

test('Pipeline Canvas parity: buildPipelineDashboardDataFromCanvasItems matches all active/closed Pipeline Canvas cards without truncation', () => {
  const canvasItems: any[] = [
    {
      id: 'opp-lead-canvas-only',
      lead_id: 'lead-101',
      company_name: 'Horizon Cloud',
      opportunity_name: 'Horizon Core Rollout',
      industry: 'SaaS',
      revenue_motion: 'Digital Solution Selling',
      estimated_value: 120000,
      pipeline_stage: 'Qualification',
      opportunity_stage: 'Emerging Opportunity',
      source: 'Inherited'
    },
    ...Array.from({ length: 5 }, (_, idx) => ({
      id: `opp-active-${idx + 1}`,
      company_name: `Account ${idx + 1}`,
      opportunity_name: `Deal ${idx + 1}`,
      industry: 'SaaS',
      revenue_motion: 'Digital Solution Selling',
      estimated_value: 100000,
      pipeline_stage: 'Proposal',
      opportunity_stage: 'Validated Opportunity',
      pipeline_opp: {
        pipeline_id: `pipe-${idx + 1}`,
        opportunity_id: `opp-active-${idx + 1}`,
        customer_name: `Account ${idx + 1}`,
        opportunity_name: `Deal ${idx + 1}`,
        deal_value: 100000,
        currency: 'USD',
        sales_stage: 'Validated Opportunity',
        pipeline_stage: 'Proposal',
        lifecycle_status: 'ACTIVE',
        created_at: `2026-11-${10 + idx}T10:00:00Z`,
        updated_at: `2026-11-${20 + idx}T10:00:00Z`,
        latest_assessment: {
          assessment_id: `assess-${idx + 1}`,
          pipeline_id: `pipe-${idx + 1}`,
          assessment_sequence: 1,
          assessment_status: 'COMPLETED',
          risk_adjusted_winability: idx === 0 ? 38 : 80,
          pipeline_health: idx === 0 ? 'CRITICAL' : 'STRONG',
          completed_at: `2026-11-${20 + idx}T12:00:00Z`
        }
      }
    })),
    {
      id: 'opp-closed-won',
      company_name: 'Apex Health',
      opportunity_name: 'Apex Enterprise',
      industry: 'Healthcare',
      revenue_motion: 'Digital Solution Selling',
      estimated_value: 400000,
      pipeline_stage: 'Closed Won',
      opportunity_stage: 'Contract Decision',
      pipeline_opp: {
        pipeline_id: 'pipe-closed-won',
        opportunity_id: 'opp-closed-won',
        customer_name: 'Apex Health',
        opportunity_name: 'Apex Enterprise',
        deal_value: 400000,
        currency: 'USD',
        sales_stage: 'Contract Decision',
        pipeline_stage: 'Closed Won',
        lifecycle_status: 'CLOSED_WON',
        created_at: '2026-11-01T10:00:00Z',
        updated_at: '2026-11-28T10:00:00Z',
        latest_assessment: {
          assessment_id: 'assess-closed',
          pipeline_id: 'pipe-closed-won',
          assessment_sequence: 1,
          assessment_status: 'COMPLETED',
          risk_adjusted_winability: 100,
          pipeline_health: 'STRONG',
          completed_at: '2026-11-28T10:00:00Z'
        }
      }
    }
  ];

  const data = buildPipelineDashboardDataFromCanvasItems(canvasItems);

  assert.equal(data.totalOpportunities, 7);
  assert.equal(data.activeOpportunitiesCount, 6);
  assert.equal(data.closedWonCount, 1);
  assert.equal(data.closedLostCount, 0);
  assert.equal(data.totalPipelineValue, 620000);
  assert.equal(data.assessedActiveCount, 5);
  assert.equal(data.averageWinability, Math.round((38 + 80 * 4) / 5)); // 72
  assert.equal(data.highRiskCount, 1);
  assert.equal(data.ongoingOpportunities.length, 6);
  assert.equal(data.ongoingOpportunities[0].pipelineId, 'pipe-1'); // Critical prioritized first
  const unlinkedDeal = data.ongoingOpportunities.find((o) => o.opportunityId === 'opp-lead-canvas-only');
  assert.ok(unlinkedDeal);
  assert.equal(
    unlinkedDeal.targetUrl,
    '/product/revos/pipeline?opportunityId=opp-lead-canvas-only&leadId=lead-101&source=pipeline_canvas'
  );
});

test('Lead Canvas parity: activeLeadsCount and ongoingLeads exclude only unprocessed "Lead"-labeled leads without truncation', () => {
  const leads = buildLeadsDashboardData({
    leads: [
      { id: 'l-raw-new', first_name: 'Raw', last_name: 'One', company_name: 'Alpha', status: 'New', created_at: '2026-11-01T10:00:00Z' },
      { id: 'l-raw-assess', first_name: 'Raw', last_name: 'Two', company_name: 'Beta', status: 'Assessing', created_at: '2026-11-02T10:00:00Z' },
      { id: 'l-qual-no-ho', first_name: 'Qual', last_name: 'Only', company_name: 'Gamma', status: 'Qualified', created_at: '2026-11-03T10:00:00Z' },
      { id: 'l-mql-1', first_name: 'Mql', last_name: 'One', company_name: 'Delta', status: 'Qualified', created_at: '2026-11-04T10:00:00Z' },
      { id: 'l-sql-1', first_name: 'Sql', last_name: 'One', company_name: 'Epsilon', status: 'SQL', created_at: '2026-11-05T10:00:00Z' },
      { id: 'l-opp-1', first_name: 'Opp', last_name: 'One', company_name: 'Zeta', status: 'Opportunity', created_at: '2026-11-06T10:00:00Z' },
      { id: 'l-nurture-1', first_name: 'Nur', last_name: 'One', company_name: 'Eta', status: 'Nurture', created_at: '2026-11-07T10:00:00Z' },
      { id: 'l-disq-1', first_name: 'Disq', last_name: 'One', company_name: 'Theta', status: 'Disqualified', created_at: '2026-11-08T10:00:00Z' }
    ],
    qualResults: [
      { lead_id: 'l-qual-no-ho', qualification_status: 'Qualified MQL', qualification_score: 74, recommendations: {}, evaluated_at: '2026-11-03T12:00:00Z' },
      { lead_id: 'l-mql-1', qualification_status: 'Highly Qualified MQL', qualification_score: 88, recommendations: { handover_ticket: { is_handed_over: true } }, evaluated_at: '2026-11-04T12:00:00Z' },
      { lead_id: 'l-sql-1', qualification_status: 'Qualified MQL', qualification_score: 81, recommendations: { handover_ticket: { is_handed_over: true } }, evaluated_at: '2026-11-05T12:00:00Z' }
    ],
    mqlSqlPromos: [{ lead_id: 'l-sql-1', promoted_at: '2026-11-05T14:00:00Z' }],
    sqlOppPromos: [{ lead_id: 'l-opp-1', opportunity_id: 'opp-z', promoted_at: '2026-11-06T14:00:00Z' }]
  });

  assert.equal(leads.totalLeads, 8);
  assert.equal(leads.activeLeadsCount, 6); // 8 total - 2 unprocessed "Lead" labels (l-raw-new, l-raw-assess)
  assert.equal(leads.ongoingLeads.length, 6); // All 6 processed leads returned without truncation
  assert.equal(leads.mqlCount, 2); // Lead Canvas MQL column: handover only (l-mql-1 + l-sql-1)
  assert.equal(leads.sqlCount, 1); // Lead Canvas SQL column: l-sql-1
  assert.equal(leads.convertedOpportunitiesCount, 1); // Lead Canvas Opportunity column: l-opp-1
  assert.equal(leads.mqlToSqlRate, 50); // 1 / 2
  assert.equal(leads.eligibleSqlLeads.length, 1);
  assert.equal(leads.eligibleSqlLeads[0].id, 'l-sql-1');
  assert.deepEqual(
    new Set(leads.ongoingLeads.map((l) => l.stageLabel)),
    new Set(['SQL', 'MQL', 'Opportunity', 'Nurture', 'Disqualified'])
  );
});

