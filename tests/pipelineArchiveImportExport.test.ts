import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPipelineArchiveBundle,
  buildPipelineArchiveFilename,
  canArchiveRemovePipelineCard,
  countActivePipelineSlotsRequired,
  isPipelineArchiveClosed,
  parseAndVerifyPipelineArchive,
  PIPELINE_ARCHIVE_FORMAT,
  PIPELINE_ARCHIVE_SCHEMA_VERSION,
  PIPELINE_ARCHIVE_SOURCE_SYSTEM,
  remapPipelineOpportunityGraphForImport,
  resolveImportedOpportunityTitle,
  scrubPipelineOpportunityGraph,
  serializePipelineArchive,
  type PipelineArchiveGraph
} from '../src/apps/revos/pipeline/services/pipelineArchiveService';
import type { PipelineCardItem } from '../src/apps/revos/pipeline/components/PipelineCard';

function makeRichGraph(
  source: 'Created' | 'Inherited' = 'Created',
  overrides: Partial<PipelineArchiveGraph> = {}
): PipelineArchiveGraph {
  return {
    opportunity: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      pipeline_id: 'PIPE_SRC_1001',
      lead_id: source === 'Inherited' ? 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' : null,
      opportunity_id: source === 'Inherited' ? 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' : null,
      tenant_id: 'tenant-alice-1',
      created_by: 'user-source-alice',
      owner_email: 'alice@sourcecorp.com',
      org_id: 'org-source-999',
      owner_membership_id: 'mem-source-alice',
      organizational_unit_id: 'unit-source-na',
      customer_name: 'Global FinTech Holdings',
      opportunity_name: 'Core AI Revenue Expansion',
      industry_id: 'IND_01',
      industry_name: 'Enterprise Software & Cloud Platforms',
      revenue_motion_id: 'RM01_Digital_Solution_Selling',
      revenue_motion_name: 'Enterprise Direct Sales',
      business_segment: 'Enterprise',
      deal_value: 1450000,
      currency: 'USD',
      sales_stage: 'Value Proposition & Proof',
      pipeline_stage: 'Proposal/Evaluation',
      lifecycle_status: 'ACTIVE',
      source,
      source_system:
        source === 'Created'
          ? 'RevOS_Pipeline_Direct_Creation'
          : 'RevOS_Opportunity_Qualification',
      metadata: { custom_note: 'executive priority' }
    },
    form_record: {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      pipeline_id: 'PIPE_SRC_1001',
      lead_id: source === 'Inherited' ? 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' : null,
      opportunity_id: source === 'Inherited' ? 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' : null,
      created_by: 'user-source-alice',
      org_id: 'org-source-999',
      owner_membership_id: 'mem-source-alice',
      organizational_unit_id: 'unit-source-na',
      company_name: 'Global FinTech Holdings',
      opportunity_name: 'Core AI Revenue Expansion',
      deal_value: 1450000,
      pipeline_stage: 'Proposal/Evaluation',
      opportunity_stage: 'Value Proposition & Proof',
      source
    },
    handover_detail: {
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      pipeline_id: 'PIPE_SRC_1001',
      lead_id: source === 'Inherited' ? 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' : null,
      opportunity_id: source === 'Inherited' ? 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' : null,
      source_session_id: 'sess-upstream-123',
      source_result_id: 'res-upstream-456',
      created_by: 'user-source-alice',
      org_id: 'org-source-999',
      owner_membership_id: 'mem-source-alice',
      organizational_unit_id: 'unit-source-na',
      source,
      qualification_continuity: {
        qualification_decision: 'QUALIFIED',
        qualification_score: 88
      }
    },
    inheritance: [
      {
        id: '11111111-0000-4000-8000-000000000001',
        inheritance_id: 'INH_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        lead_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        opportunity_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        source_qualification_id: 'qual-orig-1',
        inherited_summary: 'Qualified executive sponsor aligned'
      }
    ],
    evidence: [
      {
        id: '22222222-0000-4000-8000-000000000001',
        evidence_instance_id: 'EV_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        evidence_title: 'CFO Budget Confirmation',
        pillar: 'FIT',
        evidence_strength: 'Strong'
      }
    ],
    evidence_relationships: [
      {
        id: '33333333-0000-4000-8000-000000000001',
        relationship_id: 'REL_ORIG_1',
        evidence_instance_id: 'EV_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        target_pillar: 'TIMING'
      }
    ],
    assessments: [
      {
        id: '44444444-0000-4000-8000-000000000001',
        assessment_id: 'ASMT_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        created_by: 'alice@sourcecorp.com',
        initial_intelligence_source_id: 'intel-orig-1',
        assessment_sequence: 1,
        risk_adjusted_winability: 78,
        pipeline_health: 'HEALTHY',
        raw_reasoning_output: {
          evidence_assessments: [
            { evidence_instance_id: 'EV_ORIG_1', verdict: 'Verified' },
            'EV_ORIG_1'
          ]
        }
      }
    ],
    padf_results: [
      {
        id: '55555555-0000-4000-8000-000000000001',
        assessment_id: 'ASMT_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        dimension_name: 'Problem Fit',
        evidence_references: ['EV_ORIG_1']
      }
    ],
    swot_results: [
      {
        id: '66666666-0000-4000-8000-000000000001',
        assessment_id: 'ASMT_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        quadrant: 'STRENGTH',
        supporting_evidence_ids: ['EV_ORIG_1'],
        contradicting_evidence_ids: []
      }
    ],
    risks: [
      {
        id: '77777777-0000-4000-8000-000000000001',
        risk_instance_id: 'RSK_ORIG_1',
        assessment_id: 'ASMT_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        risk_title: 'InfoSec Review Bottleneck',
        triggering_evidence: ['EV_ORIG_1']
      }
    ],
    strategies: [
      {
        id: '88888888-0000-4000-8000-000000000001',
        strategy_instance_id: 'STRAT_ORIG_1',
        assessment_id: 'ASMT_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        strategy_title: 'Early CISO Security Briefing',
        supporting_evidence_ids: ['EV_ORIG_1'],
        related_risk_ids: ['RSK_ORIG_1']
      }
    ],
    actions: [
      {
        id: '99999999-0000-4000-8000-000000000001',
        action_id: 'ACT_ORIG_1',
        strategy_instance_id: 'STRAT_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        action_title: 'Deliver SOC2 Type II packet'
      }
    ],
    snapshots: [
      {
        id: 'abababab-0000-4000-8000-000000000001',
        snapshot_id: 'SNAP_ORIG_1',
        assessment_id: 'ASMT_ORIG_1',
        pipeline_id: 'PIPE_SRC_1001',
        snapshot_sequence: 1,
        full_snapshot_payload: {
          assessment: {
            assessment_id: 'ASMT_ORIG_1',
            pipeline_id: 'PIPE_SRC_1001',
            initial_intelligence_source_id: 'intel-orig-1'
          },
          padf_results: [
            {
              assessment_id: 'ASMT_ORIG_1',
              pipeline_id: 'PIPE_SRC_1001',
              evidence_references: ['EV_ORIG_1']
            }
          ]
        }
      }
    ],
    ...overrides
  };
}

test('Multi-opportunity .revos-pipeline export covers both Created & Inherited deals and strips identity/tenant/upstream link keys', async () => {
  const createdGraph = makeRichGraph('Created');
  const unmaterializedInheritedGraph = makeRichGraph('Inherited', {
    opportunity: {
      ...makeRichGraph('Inherited').opportunity,
      pipeline_id: 'PIPE_EXPORT_TEMP',
      opportunity_name: 'Inherited Unmaterialized Enterprise Deal',
      customer_name: 'Northstar Logistics',
      pipeline_stage: 'Qualification',
      deal_value: 820000,
      source: 'Inherited'
    },
    evidence: [],
    evidence_relationships: [],
    assessments: [],
    padf_results: [],
    swot_results: [],
    risks: [],
    strategies: [],
    actions: [],
    snapshots: []
  });

  const bundle = await buildPipelineArchiveBundle(
    [
      { summary: { materializedInPipelineDb: true }, data: createdGraph },
      { summary: { materializedInPipelineDb: false }, data: unmaterializedInheritedGraph }
    ],
    new Date('2026-12-13T10:00:00Z')
  );

  assert.equal(bundle.format, PIPELINE_ARCHIVE_FORMAT);
  assert.equal(bundle.schemaVersion, PIPELINE_ARCHIVE_SCHEMA_VERSION);
  assert.equal(bundle.opportunities.length, 2);
  assert.match(bundle.checksumSha256, /^[a-f0-9]{64}$/);

  const rawJson = serializePipelineArchive(bundle);
  assert.equal(rawJson.includes('user-source-alice'), false);
  assert.equal(rawJson.includes('alice@sourcecorp.com'), false);
  assert.equal(rawJson.includes('org-source-999'), false);
  assert.equal(rawJson.includes('mem-source-alice'), false);
  assert.equal(rawJson.includes('unit-source-na'), false);
  assert.equal(rawJson.includes('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), false);
  assert.equal(rawJson.includes('cccccccc-cccc-4ccc-8ccc-cccccccccccc'), false);
  assert.equal(rawJson.includes('tenant-alice-1'), false);
  assert.equal(rawJson.includes('sess-upstream-123'), false);
  assert.equal(rawJson.includes('res-upstream-456'), false);
  assert.equal(rawJson.includes('qual-orig-1'), false);
  assert.equal(rawJson.includes('intel-orig-1'), false);
  assert.equal(rawJson.includes('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), false);

  const parsed = await parseAndVerifyPipelineArchive(rawJson);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.bundle.opportunities[0].summary.source, 'Created');
  assert.equal(parsed.bundle.opportunities[0].data.opportunity.source_system, PIPELINE_ARCHIVE_SOURCE_SYSTEM);
  assert.equal(parsed.bundle.opportunities[1].summary.source, 'Inherited');
  assert.equal(parsed.bundle.opportunities[1].summary.materializedInPipelineDb, false);
  assert.equal(parsed.bundle.opportunities[0].data.snapshots.length, 1);
  assert.equal(parsed.bundle.opportunities[0].data.actions.length, 1);
});

test('Tampered .revos-pipeline archive fails SHA-256 verification', async () => {
  const bundle = await buildPipelineArchiveBundle(
    [{ data: makeRichGraph('Created') }],
    new Date('2026-12-13T10:00:00Z')
  );

  const tampered = {
    ...bundle,
    opportunities: [
      {
        ...bundle.opportunities[0],
        data: {
          ...bundle.opportunities[0].data,
          opportunity: {
            ...bundle.opportunities[0].data.opportunity,
            deal_value: 99999999
          }
        }
      }
    ]
  };

  const parsed = await parseAndVerifyPipelineArchive(JSON.stringify(tampered));
  assert.equal(parsed.ok, false);
  if (!parsed.ok) {
    assert.match(parsed.error, /checksum mismatch/i);
  }
});

test('Cross-user import remaps all 13 tables, preserves internal FK links, nulls upstream links, and avoids title collisions', async () => {
  const srcGraph = makeRichGraph('Inherited');
  const scrubbed = scrubPipelineOpportunityGraph(srcGraph);

  const remapped = remapPipelineOpportunityGraphForImport({
    graph: scrubbed,
    existingTitles: ['Core AI Revenue Expansion', 'Core AI Revenue Expansion (Imported)'],
    importerUserId: 'user-bob-777',
    importerEmail: 'bob@recipient.io',
    activeOrgId: 'org-recipient-222',
    ownerMembershipId: 'mem-recipient-bob',
    organizationalUnitId: 'unit-recipient-emea',
    idSeed: 'DEAD1234BEEF'
  });

  assert.equal(remapped.newPipelineId, 'PIPE_ARCHIVE_DEAD1234BEEF');
  assert.equal(remapped.resolvedOpportunityName, 'Core AI Revenue Expansion (Imported 2)');
  assert.equal(
    resolveImportedOpportunityTitle('Unique New Pipeline', ['Core AI Revenue Expansion']),
    'Unique New Pipeline'
  );

  assert.equal(remapped.opportunity.lead_id, null);
  assert.equal(remapped.opportunity.opportunity_id, null);
  assert.equal(remapped.opportunity.tenant_id, null);
  assert.equal(remapped.opportunity.source, 'Inherited');
  assert.equal(remapped.opportunity.source_system, PIPELINE_ARCHIVE_SOURCE_SYSTEM);
  assert.equal(remapped.opportunity.created_by, 'user-bob-777');
  assert.equal(remapped.opportunity.owner_email, 'bob@recipient.io');
  assert.equal(remapped.opportunity.org_id, 'org-recipient-222');
  assert.equal(remapped.opportunity.owner_membership_id, 'mem-recipient-bob');
  assert.equal(remapped.opportunity.organizational_unit_id, 'unit-recipient-emea');

  assert.equal(remapped.form_record?.lead_id, null);
  assert.equal(remapped.form_record?.opportunity_id, null);
  assert.equal(remapped.form_record?.pipeline_id, remapped.newPipelineId);

  assert.equal(remapped.handover_detail?.source_session_id, null);
  assert.equal(remapped.handover_detail?.source_result_id, null);
  assert.equal(remapped.inheritance[0]?.source_qualification_id, null);

  const newEvId = remapped.evidence[0].evidence_instance_id;
  const newAsmtId = remapped.assessments[0].assessment_id;
  const newRiskId = remapped.risks[0].risk_instance_id;
  const newStratId = remapped.strategies[0].strategy_instance_id;

  assert.notEqual(newEvId, 'EV_ORIG_1');
  assert.notEqual(newAsmtId, 'ASMT_ORIG_1');
  assert.notEqual(newRiskId, 'RSK_ORIG_1');
  assert.notEqual(newStratId, 'STRAT_ORIG_1');

  assert.equal(remapped.evidence_relationships[0].evidence_instance_id, newEvId);
  assert.equal(remapped.assessments[0].created_by, 'user-bob-777');
  assert.equal(remapped.assessments[0].initial_intelligence_source_id, null);
  assert.equal(
    remapped.assessments[0].raw_reasoning_output.evidence_assessments[0].evidence_instance_id,
    newEvId
  );
  assert.equal(remapped.assessments[0].raw_reasoning_output.evidence_assessments[1], newEvId);
  assert.equal(remapped.padf_results[0].assessment_id, newAsmtId);
  assert.deepEqual(remapped.padf_results[0].evidence_references, [newEvId]);
  assert.equal(remapped.swot_results[0].assessment_id, newAsmtId);
  assert.deepEqual(remapped.swot_results[0].supporting_evidence_ids, [newEvId]);
  assert.equal(remapped.risks[0].assessment_id, newAsmtId);
  assert.deepEqual(remapped.risks[0].triggering_evidence, [newEvId]);
  assert.equal(remapped.strategies[0].assessment_id, newAsmtId);
  assert.deepEqual(remapped.strategies[0].related_risk_ids, [newRiskId]);
  assert.equal(remapped.actions[0].strategy_instance_id, newStratId);
  assert.equal(remapped.snapshots[0].assessment_id, newAsmtId);
  assert.equal(
    remapped.snapshots[0].full_snapshot_payload.assessment.assessment_id,
    newAsmtId
  );
  assert.equal(
    remapped.snapshots[0].full_snapshot_payload.assessment.initial_intelligence_source_id,
    null
  );
  assert.deepEqual(
    remapped.snapshots[0].full_snapshot_payload.padf_results[0].evidence_references,
    [newEvId]
  );
});

test('Closed deals (Closed Won / Closed Lost) consume 0 active pipeline slots on import', async () => {
  assert.equal(isPipelineArchiveClosed({ lifecycle_status: 'CLOSED_WON' }), true);
  assert.equal(isPipelineArchiveClosed({ lifecycle_status: 'CLOSED_LOST' }), true);
  assert.equal(isPipelineArchiveClosed({ pipeline_stage: 'Closed Won' }), true);
  assert.equal(isPipelineArchiveClosed({ pipeline_stage: 'Closed Lost' }), true);
  assert.equal(
    isPipelineArchiveClosed({ lifecycle_status: 'ACTIVE', pipeline_stage: 'Negotiation/Commit' }),
    false
  );

  const activeDeal = makeRichGraph('Created');
  const closedWonDeal = makeRichGraph('Inherited', {
    opportunity: {
      ...makeRichGraph('Inherited').opportunity,
      pipeline_stage: 'Closed Won',
      lifecycle_status: 'CLOSED_WON',
      opportunity_name: 'Won Deal 2026'
    }
  });
  const closedLostDeal = makeRichGraph('Created', {
    opportunity: {
      ...makeRichGraph('Created').opportunity,
      pipeline_stage: 'Closed Lost',
      lifecycle_status: 'CLOSED_LOST',
      opportunity_name: 'Lost Deal 2026'
    }
  });

  const bundle = await buildPipelineArchiveBundle([
    { data: activeDeal },
    { data: closedWonDeal },
    { data: closedLostDeal }
  ]);

  assert.equal(bundle.opportunities[0].summary.consumesActiveSlot, true);
  assert.equal(bundle.opportunities[1].summary.consumesActiveSlot, false);
  assert.equal(bundle.opportunities[2].summary.consumesActiveSlot, false);

  assert.equal(
    countActivePipelineSlotsRequired([bundle.opportunities[1], bundle.opportunities[2]]),
    0
  );
  assert.equal(countActivePipelineSlotsRequired(bundle.opportunities), 1);
});

test('Strict engine boundary: Archive & Free Slot blocks Lead-linked Inherited deals and allows only standalone Pipeline Engine deals', () => {
  const baseCard = (overrides: Partial<PipelineCardItem>): PipelineCardItem => ({
    id: 'card-1',
    company_name: 'Acme',
    opportunity_name: 'Deal',
    industry: 'Software',
    revenue_motion: 'Direct',
    estimated_value: 100000,
    opportunity_stage: 'Qualification',
    pipeline_stage: 'Qualification',
    ...overrides
  });

  const unmaterializedInherited = baseCard({
    source: 'Inherited',
    pipeline_opp: undefined
  });
  assert.equal(canArchiveRemovePipelineCard(unmaterializedInherited, true), false);

  const leadLinkedMaterialized = baseCard({
    source: 'Inherited',
    pipeline_opp: {
      id: 'row-1',
      pipeline_id: 'PIPE_INH_1',
      lead_id: 'lead-123',
      opportunity_id: 'opp-123',
      customer_name: 'Acme',
      opportunity_name: 'Deal',
      industry_id: 'IND_01',
      industry_name: 'Software',
      revenue_motion_id: 'RM01',
      revenue_motion_name: 'Direct',
      deal_value: 100000,
      currency: 'USD',
      sales_stage: 'Qualification',
      pipeline_stage: 'Qualification',
      forecast_category: 'Pipeline',
      lifecycle_status: 'ACTIVE',
      source: 'Inherited',
      created_at: '',
      updated_at: ''
    }
  });
  assert.equal(canArchiveRemovePipelineCard(leadLinkedMaterialized, true), false);

  const standaloneCreated = baseCard({
    source: 'Created',
    pipeline_opp: {
      id: 'row-2',
      pipeline_id: 'PIPE_DIRECT_1',
      lead_id: null,
      opportunity_id: null,
      customer_name: 'Acme',
      opportunity_name: 'Standalone Created Deal',
      industry_id: 'IND_01',
      industry_name: 'Software',
      revenue_motion_id: 'RM01',
      revenue_motion_name: 'Direct',
      deal_value: 200000,
      currency: 'USD',
      sales_stage: 'Qualification',
      pipeline_stage: 'Qualification',
      forecast_category: 'Pipeline',
      lifecycle_status: 'ACTIVE',
      source: 'Created',
      source_system: 'RevOS_Pipeline_Direct_Creation',
      created_at: '',
      updated_at: ''
    }
  });
  assert.equal(canArchiveRemovePipelineCard(standaloneCreated, true), true);
  assert.equal(canArchiveRemovePipelineCard(standaloneCreated, false), false);

  const importedInheritedArchive = baseCard({
    source: 'Inherited',
    pipeline_opp: {
      id: 'row-3',
      pipeline_id: 'PIPE_ARCHIVE_1',
      lead_id: null,
      opportunity_id: null,
      customer_name: 'Acme',
      opportunity_name: 'Imported Inherited Deal',
      industry_id: 'IND_01',
      industry_name: 'Software',
      revenue_motion_id: 'RM01',
      revenue_motion_name: 'Direct',
      deal_value: 250000,
      currency: 'USD',
      sales_stage: 'Proposal',
      pipeline_stage: 'Proposal/Evaluation',
      forecast_category: 'Pipeline',
      lifecycle_status: 'ACTIVE',
      source: 'Inherited',
      source_system: PIPELINE_ARCHIVE_SOURCE_SYSTEM,
      metadata: { imported_archive: true },
      created_at: '',
      updated_at: ''
    }
  });
  assert.equal(canArchiveRemovePipelineCard(importedInheritedArchive, true), true);
});

test('Archive filename generation handles single and multi-opportunity exports cleanly', () => {
  const date = new Date('2026-12-13T10:00:00Z');
  assert.equal(
    buildPipelineArchiveFilename([{ opportunityName: 'Global FinTech Q4 Deal' }], date),
    'revos-pipeline-global-fintech-q4-deal-2026-12-13.revos-pipeline'
  );
  assert.equal(
    buildPipelineArchiveFilename(
      [{ opportunityName: 'Deal A' }, { opportunityName: 'Deal B' }],
      date
    ),
    'revos-pipeline-2-opportunities-2026-12-13.revos-pipeline'
  );
});

test('Canvas exposes toolbar & empty-state archive controls while keeping individual cards & directory unchanged', () => {
  const canvasSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/components/PipelineOverviewCanvas.tsx'),
    'utf8'
  );
  assert.match(canvasSrc, /aria-label="Import pipeline opportunity archive"/);
  assert.match(canvasSrc, /aria-label="Archive and export pipeline opportunities"/);
  assert.match(canvasSrc, /aria-label="Import Opportunity \(\.revos-pipeline\)"/);
  assert.match(canvasSrc, /<PipelineExportArchiveModal/);
  assert.match(canvasSrc, /<PipelineImportArchiveModal/);

  const cardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/components/PipelineCard.tsx'),
    'utf8'
  );
  assert.equal(/PipelineExportArchiveModal|Archive \/ Export|revos-pipeline/i.test(cardSrc), false);

  const dirSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/components/PipelineDirectoryTable.tsx'),
    'utf8'
  );
  assert.equal(/PipelineExportArchiveModal|revos-pipeline/i.test(dirSrc), false);
});

test('Backend Edge Function & SQL migration enforce 0-slot closed exemption, transactional rollback, and Lead-linked delete guard', () => {
  const edgeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/pipeline-assessment/index.ts'),
    'utf8'
  );
  assert.match(edgeSrc, /action === 'export-pipeline-archive'/);
  assert.match(edgeSrc, /action === 'import-pipeline-archive'/);
  assert.match(edgeSrc, /action === 'archive-remove-pipeline-opportunities'/);
  assert.match(edgeSrc, /uoam_can_insert_in_org/);
  assert.match(edgeSrc, /activeSlotsNeeded > 0/);
  assert.match(edgeSrc, /rollbackAllCreated/);
  assert.match(edgeSrc, /LEAD_LINKED_DELETE_FORBIDDEN/);
  assert.match(edgeSrc, /refresh_revos_engine_quantities_used/);
  assert.doesNotMatch(edgeSrc, /created_by:\s*caller\.email/);
  assert.match(edgeSrc, /created_by:\s*caller\.userId\s*\|\|\s*'System'/);

  const migrationSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261222_pipeline_archive_import_quota_sync.sql'),
    'utf8'
  );
  assert.match(migrationSrc, /compute_revos_pipeline_active_deals_count/);
  assert.match(migrationSrc, /RevOS_Pipeline_Archive_Import/);
  assert.match(migrationSrc, /'Closed Won', 'Closed Lost'/);
  assert.match(migrationSrc, /WHERE NOT is_closed/);

  const hardenMigrationSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261224_harden_trigger_uuid_casts.sql'),
    'utf8'
  );
  assert.match(hardenMigrationSrc, /CREATE OR REPLACE FUNCTION public\.trg_sync_revos_engine_quantities_used/);
  assert.match(hardenMigrationSrc, /v_raw_user ~\* '\^\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{12\}\$'/);
});
