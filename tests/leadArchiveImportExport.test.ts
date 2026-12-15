import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildLeadArchiveBundle,
  buildLeadArchiveFilename,
  classifyLeadEntryStages,
  countLeadArchiveColumnDeltas,
  LEAD_ARCHIVE_FORMAT,
  LEAD_ARCHIVE_SCHEMA_VERSION,
  normalizeCampaignMatchKey,
  parseAndVerifyLeadArchive,
  resolveCampaignRestorePlan,
  scrubLeadArchiveGraph,
  type ExportedBackendLeadDescriptor,
  type LeadArchiveCampaignSnapshot,
  type LeadArchiveEntry,
  type LeadArchiveStage
} from '../src/apps/revos/leads/services/leadArchiveService';
import type { MQLCampaign } from '../src/apps/revos/types/mql';

function makeDescriptor(
  stage: LeadArchiveStage,
  overrides: Partial<ExportedBackendLeadDescriptor> = {}
): ExportedBackendLeadDescriptor {
  const leadId = overrides.source_ids?.lead_id || `11111111-1111-4111-8111-11111111111${stage === 'Lead' ? '1' : stage === 'MQL' ? '2' : stage === 'SQL' ? '3' : '4'}`;
  const oppId =
    stage === 'SQL' || stage === 'Opportunity'
      ? overrides.source_ids?.opportunity_id || `22222222-2222-4222-8222-22222222222${stage === 'SQL' ? '3' : '4'}`
      : null;

  const isMql = stage === 'MQL' || stage === 'SQL' || stage === 'Opportunity';
  const isSql = stage === 'SQL' || stage === 'Opportunity';
  const isOpp = stage === 'Opportunity';

  const campSnapshot: LeadArchiveCampaignSnapshot = {
    name: 'Global FinTech Enterprise ICP',
    objective: 'Expand AI revenue automation into tier-1 banks',
    target_market: 'North America & EMEA Tier-1 Banks',
    icp_definition: 'VP Revenue / CRO at $500M+ fintech institutions',
    revenue_motion: 'Digital Solution Selling',
    industry: 'Financial Services'
  };

  return {
    source_ids: {
      lead_id: leadId,
      opportunity_id: oppId
    },
    can_archive_remove: true,
    campaign_ref_key: 'camp_1',
    summary: {
      leadName: `Alice ${stage}`,
      firstName: 'Alice',
      lastName: stage,
      email: `alice.${stage.toLowerCase()}@sourcecorp.com`,
      companyName: `Acme ${stage} Corp`,
      jobTitle: 'VP Revenue Operations',
      campaignName: campSnapshot.name,
      campaignIndustry: campSnapshot.industry || '',
      campaignRevenueMotion: campSnapshot.revenue_motion || '',
      stage,
      leadStatus: isOpp ? 'Opportunity' : isSql ? 'SQL' : isMql ? 'Qualified' : 'New',
      handoverStatus: isMql ? 'Handover to Sales' : null,
      isMqlHandedOver: isMql,
      isSqlPromoted: isSql,
      isOpportunityPromoted: isOpp,
      mqlScore: isMql ? 84 : null,
      sqlScore: isSql ? 81 : null,
      oqScore: isOpp ? 88 : null,
      mqlEvidenceCount: isMql ? 3 : 0,
      sqlEvidenceCount: isSql ? 5 : 0,
      oqEvidenceCount: isOpp ? 6 : 0,
      opportunityName: isSql ? `Acme ${stage} Expansion` : null,
      estimatedRevenue: isSql ? '450000' : null
    },
    data: {
      campaign_ref_key: 'camp_1',
      campaign_snapshot: campSnapshot,
      lead: {
        id: leadId,
        campaign_id: 'old-camp-uuid-999',
        created_by: 'old-user-uuid-111',
        org_id: 'old-org-uuid-222',
        owner_membership_id: 'old-mem-uuid-333',
        organizational_unit_id: 'old-unit-uuid-444',
        tenant_id: 'old-tenant-1',
        first_name: 'Alice',
        last_name: stage,
        email: `alice.${stage.toLowerCase()}@sourcecorp.com`,
        company_name: `Acme ${stage} Corp`,
        job_title: 'VP Revenue Operations',
        status: isOpp ? 'Opportunity' : isSql ? 'SQL' : isMql ? 'Qualified' : 'New',
        handover_status: isMql ? 'Handover to Sales' : null,
        is_opportunity: isOpp,
        mql_score: isMql ? 84 : null
      },
      mql_evidence_assessments: isMql
        ? [
            {
              id: 'ev-id-1',
              lead_id: leadId,
              created_by: 'old-user-uuid-111',
              criterion_key: 'budget_signal',
              score: 90
            }
          ]
        : [],
      mql_qualification_result: isMql
        ? {
            id: 'qual-id-1',
            lead_id: leadId,
            qualification_status: 'Qualified MQL',
            qualification_score: 84,
            confidence_score: 0.9,
            recommendations: {
              items: ['Schedule executive discovery'],
              is_handed_over: true,
              handover_ticket: {
                lead_id: leadId,
                is_handed_over: true,
                handed_over_at: '2026-12-10T10:00:00Z'
              }
            }
          }
        : null,
      mql_sql_promotions: isSql
        ? [
            {
              id: 'mql-sql-1',
              lead_id: leadId,
              opportunity_id: oppId,
              promoted_by: 'old-user-uuid-111',
              created_by: 'old-user-uuid-111',
              org_id: 'old-org-uuid-222',
              status: 'Promoted',
              promotion_date: '2026-12-11'
            }
          ]
        : [],
      opportunity: oppId
        ? {
            id: oppId,
            mql_reference_id: leadId,
            created_by: 'old-user-uuid-111',
            org_id: 'old-org-uuid-222',
            organization_id: 'old-org-uuid-222',
            company_name: `Acme ${stage} Corp`,
            opportunity_name: `Acme ${stage} Expansion`,
            industry: 'Financial Services',
            revenue_motion: 'Digital Solution Selling',
            source: 'MQL Handover'
          }
        : null,
      sql_assessments: isSql
        ? [
            {
              _ref_key: 'asmt_1',
              id: 'sql-asmt-old-1',
              opportunity_id: oppId,
              overall_score: 81,
              assessment_status: 'completed'
            }
          ]
        : [],
      sql_evidence_records: isSql
        ? [
            {
              _assessment_ref: 'asmt_1',
              id: 'sql-ev-old-1',
              assessment_id: 'sql-asmt-old-1',
              dimension_code: 'PAIN',
              evidence_content: 'Core platform legacy bottleneck confirmed'
            }
          ]
        : [],
      sql_dimension_results: isSql
        ? [
            {
              _assessment_ref: 'asmt_1',
              id: 'sql-dim-old-1',
              assessment_id: 'sql-asmt-old-1',
              dimension_code: 'PAIN',
              score: 85
            }
          ]
        : [],
      sql_reasoning_sessions: [],
      sql_recommendations: [],
      opportunity_form_record: isSql
        ? {
            id: 'form-old-1',
            opportunity_id: oppId,
            company_name: `Acme ${stage} Corp`,
            opportunity_name: `Acme ${stage} Expansion`,
            estimated_revenue: '450000'
          }
        : null,
      opportunity_sql_handover_detail: isOpp
        ? {
            _session_ref: 'sess_1',
            id: 'ho-old-1',
            opportunity_id: oppId,
            session_id: 'oq-sess-old-1',
            handover_notes: 'Promoted from SQL'
          }
        : null,
      opportunity_qualification_sessions: isOpp
        ? [
            {
              _ref_key: 'sess_1',
              id: 'oq-sess-old-1',
              opportunity_id: oppId,
              qualification_status: 'QUALIFIED',
              overall_score: 88,
              is_promoted: true
            }
          ]
        : [],
      opportunity_qualification_evidence: isOpp
        ? [
            {
              _session_ref: 'sess_1',
              id: 'oq-ev-old-1',
              session_id: 'oq-sess-old-1',
              evidence_content: 'CFO signed business value charter'
            }
          ]
        : [],
      opportunity_qualification_results: isOpp
        ? [
            {
              _session_ref: 'sess_1',
              id: 'oq-res-old-1',
              session_id: 'oq-sess-old-1',
              opportunity_id: oppId,
              overall_score: 88
            }
          ]
        : [],
      opportunity_qualification_history: [],
      opportunity_promotions: isOpp
        ? [
            {
              _session_ref: 'sess_1',
              id: 'opp-promo-old-1',
              session_id: 'oq-sess-old-1',
              opportunity_id: oppId,
              promoted_by: 'old-user-uuid-111'
            }
          ]
        : [],
      sql_opportunity_promotions: isOpp
        ? [
            {
              id: 'sql-opp-promo-old-1',
              lead_id: leadId,
              opportunity_id: oppId,
              promoted_by: 'old-user-uuid-111',
              created_by: 'old-user-uuid-111',
              org_id: 'old-org-uuid-222',
              status: 'Promoted'
            }
          ]
        : [],
      client_storage: {
        mql_lead_extra: JSON.stringify({ lead_industry: 'Financial Services' })
      }
    },
    ...overrides
  };
}

test('buildLeadArchiveBundle & parseAndVerifyLeadArchive build valid SHA-256 verified .revos-lead bundles and scrub identity columns', async () => {
  const oppDesc = makeDescriptor('Opportunity');
  const bundle = await buildLeadArchiveBundle(
    [oppDesc],
    {
      camp_1: {
        name: 'Global FinTech Enterprise ICP',
        industry: 'Financial Services',
        revenue_motion: 'Digital Solution Selling',
        created_by: 'should-be-scrubbed',
        org_id: 'should-be-scrubbed'
      } as any
    },
    '2026-12-14T01:00:00.000Z'
  );

  assert.equal(bundle.format, LEAD_ARCHIVE_FORMAT);
  assert.equal(bundle.schemaVersion, LEAD_ARCHIVE_SCHEMA_VERSION);
  assert.match(bundle.checksumSha256, /^[0-9a-f]{64}$/);
  assert.equal(bundle.leads.length, 1);

  const exportedLead = bundle.leads[0].data.lead;
  assert.equal(exportedLead.id, undefined);
  assert.equal(exportedLead.campaign_id, undefined);
  assert.equal(exportedLead.created_by, undefined);
  assert.equal(exportedLead.org_id, undefined);
  assert.equal(exportedLead.owner_membership_id, undefined);
  assert.equal(exportedLead.organizational_unit_id, undefined);
  assert.equal(exportedLead.tenant_id, undefined);

  assert.equal(
    bundle.leads[0].data.mql_qualification_result?.recommendations?.handover_ticket?.lead_id,
    null
  );
  assert.equal(bundle.leads[0].data.sql_assessments[0]._ref_key, 'asmt_1');
  assert.equal(bundle.leads[0].data.sql_evidence_records[0]._assessment_ref, 'asmt_1');
  assert.equal(bundle.leads[0].data.opportunity_qualification_sessions[0]._ref_key, 'sess_1');
  assert.equal(bundle.leads[0].data.opportunity_qualification_evidence[0]._session_ref, 'sess_1');

  const parsed = await parseAndVerifyLeadArchive(JSON.stringify(bundle));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.bundle.leads.length, 1);
    assert.equal(parsed.bundle.leads[0].summary.stage, 'Opportunity');
    assert.equal(parsed.bundle.campaigns.camp_1.name, 'Global FinTech Enterprise ICP');
    assert.equal((parsed.bundle.campaigns.camp_1 as any).created_by, undefined);
  }
});

test('parseAndVerifyLeadArchive rejects empty, malformed, unsupported format, and tampered payloads', async () => {
  const emptyRes = await parseAndVerifyLeadArchive('   ');
  assert.equal(emptyRes.ok, false);

  const badJsonRes = await parseAndVerifyLeadArchive('{not-valid-json');
  assert.equal(badJsonRes.ok, false);

  const wrongFormatRes = await parseAndVerifyLeadArchive(
    JSON.stringify({
      format: 'revos-pipeline-archive',
      schemaVersion: 1,
      leads: [{}],
      checksumSha256: 'a'.repeat(64)
    })
  );
  assert.equal(wrongFormatRes.ok, false);

  const bundle = await buildLeadArchiveBundle([makeDescriptor('Lead')]);
  const tampered = {
    ...bundle,
    leads: [
      {
        ...bundle.leads[0],
        data: {
          ...bundle.leads[0].data,
          lead: {
            ...bundle.leads[0].data.lead,
            company_name: 'Tampered Corp'
          }
        }
      }
    ]
  };
  const tamperedRes = await parseAndVerifyLeadArchive(JSON.stringify(tampered));
  assert.equal(tamperedRes.ok, false);
  if (!tamperedRes.ok) {
    assert.match(tamperedRes.error, /checksum mismatch/i);
  }
});

test('scrubLeadArchiveGraph strips identity fields and foreign keys across nested tables', () => {
  const dirty = makeDescriptor('Opportunity').data;
  const cleaned = scrubLeadArchiveGraph(dirty);

  assert.equal(cleaned.lead.id, undefined);
  assert.equal(cleaned.lead.created_by, undefined);
  assert.equal(cleaned.mql_sql_promotions[0].lead_id, undefined);
  assert.equal(cleaned.mql_sql_promotions[0].opportunity_id, undefined);
  assert.equal(cleaned.mql_sql_promotions[0].promoted_by, undefined);
  assert.equal(cleaned.opportunity?.mql_reference_id, undefined);
  assert.equal(cleaned.opportunity?.org_id, undefined);
  assert.equal(cleaned.sql_assessments[0].opportunity_id, undefined);
  assert.equal(cleaned.sql_assessments[0]._ref_key, 'asmt_1');
  assert.equal(cleaned.sql_evidence_records[0].assessment_id, undefined);
  assert.equal(cleaned.sql_evidence_records[0]._assessment_ref, 'asmt_1');
  assert.equal(cleaned.opportunity_qualification_evidence[0].session_id, undefined);
  assert.equal(cleaned.opportunity_qualification_evidence[0]._session_ref, 'sess_1');
  assert.equal(cleaned.sql_opportunity_promotions[0].lead_id, undefined);
  assert.equal(cleaned.sql_opportunity_promotions[0].opportunity_id, undefined);
});

test('classifyLeadEntryStages & countLeadArchiveColumnDeltas compute progressive 4-column deltas accurately', async () => {
  const bundle = await buildLeadArchiveBundle([
    makeDescriptor('Lead'),
    makeDescriptor('MQL'),
    makeDescriptor('SQL'),
    makeDescriptor('Opportunity')
  ]);

  assert.deepEqual(classifyLeadEntryStages(bundle.leads[0]), {
    isLead: true,
    isMql: false,
    isSql: false,
    isOpportunity: false,
    stage: 'Lead'
  });
  assert.deepEqual(classifyLeadEntryStages(bundle.leads[1]), {
    isLead: true,
    isMql: true,
    isSql: false,
    isOpportunity: false,
    stage: 'MQL'
  });
  assert.deepEqual(classifyLeadEntryStages(bundle.leads[2]), {
    isLead: true,
    isMql: true,
    isSql: true,
    isOpportunity: false,
    stage: 'SQL'
  });
  assert.deepEqual(classifyLeadEntryStages(bundle.leads[3]), {
    isLead: true,
    isMql: true,
    isSql: true,
    isOpportunity: true,
    stage: 'Opportunity'
  });

  // 4 leads total:
  // Lead col = 4 (Lead, MQL, SQL, Opportunity)
  // MQL col = 3 (MQL, SQL, Opportunity)
  // SQL col = 2 (SQL, Opportunity)
  // Opportunity col = 1 (Opportunity)
  assert.deepEqual(countLeadArchiveColumnDeltas(bundle.leads), {
    leadDelta: 4,
    mqlDelta: 3,
    sqlDelta: 2,
    oppDelta: 1
  });
});

test('resolveCampaignRestorePlan matches existing workspace ICP campaigns or plans restoration cleanly', () => {
  assert.equal(
    normalizeCampaignMatchKey({
      name: '  Global FinTech  ',
      industry: 'Financial Services ',
      revenue_motion: 'DIGITAL SOLUTION SELLING'
    }),
    'global fintech||financial services||digital solution selling'
  );

  const archiveCampaigns: Record<string, LeadArchiveCampaignSnapshot> = {
    camp_match: {
      name: 'Existing ICP Campaign',
      industry: 'SaaS',
      revenue_motion: 'Digital Solution Selling'
    },
    camp_new: {
      name: 'Healthcare AI Expansion',
      industry: 'Healthcare',
      revenue_motion: 'Enterprise Direct'
    }
  };

  const existingWorkspace: MQLCampaign[] = [
    {
      id: 'existing-camp-uuid-1',
      name: 'existing icp campaign',
      industry: 'saas',
      revenue_motion: 'digital solution selling',
      objective: 'Grow ARR',
      target_market: 'US Mid-Market',
      icp_definition: 'VP Sales',
      created_at: '2026-12-01T00:00:00Z'
    }
  ];

  const entries: LeadArchiveEntry[] = [
    {
      campaign_ref_key: 'camp_match',
      summary: makeDescriptor('Lead').summary,
      data: makeDescriptor('Lead').data
    },
    {
      campaign_ref_key: 'camp_match',
      summary: makeDescriptor('MQL').summary,
      data: makeDescriptor('MQL').data
    },
    {
      campaign_ref_key: 'camp_new',
      summary: makeDescriptor('SQL').summary,
      data: makeDescriptor('SQL').data
    }
  ];

  const plan = resolveCampaignRestorePlan(entries, archiveCampaigns, existingWorkspace);
  assert.equal(plan.length, 2);

  const reused = plan.find((p) => p.refKey === 'camp_match');
  assert.equal(reused?.action, 'reuse');
  assert.equal(reused?.existingCampaignId, 'existing-camp-uuid-1');
  assert.equal(reused?.leadCount, 2);

  const restored = plan.find((p) => p.refKey === 'camp_new');
  assert.equal(restored?.action, 'restore');
  assert.equal(restored?.existingCampaignId, undefined);
  assert.equal(restored?.leadCount, 1);
});

test('buildLeadArchiveFilename creates single-lead and batch .revos-lead filenames', () => {
  const fixedDate = new Date('2026-12-14T10:00:00Z');
  assert.equal(
    buildLeadArchiveFilename([{ companyName: 'Global FinTech Holdings' }], fixedDate),
    'revos-lead-global-fintech-holdings-2026-12-14.revos-lead'
  );
  assert.equal(
    buildLeadArchiveFilename([{ companyName: 'A' }, { companyName: 'B' }, { companyName: 'C' }], fixedDate),
    'revos-leads-3-leads-2026-12-14.revos-lead'
  );
});

test('UI placement keeps Lead Canvas header, Leads Roster header, and Import/Export modals wired while preserving CSV tools', () => {
  const canvasSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/components/LeadCanvas.tsx'),
    'utf8'
  );
  assert.match(canvasSrc, /onOpenExportArchive/);
  assert.match(canvasSrc, /onOpenImportArchive/);
  assert.match(canvasSrc, /title="Export Lead Qualification \(\.revos-lead\) archive"/);
  assert.match(canvasSrc, /title="Import Lead Qualification \(\.revos-lead\) archive"/);
  assert.match(canvasSrc, /useEffect[\s\S]*\}, \[org\?\.id, leads\]\);/);

  const moduleSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/MQLModule.tsx'),
    'utf8'
  );
  assert.match(moduleSrc, /<LeadExportArchiveModal/);
  assert.match(moduleSrc, /<LeadImportArchiveModal/);
  assert.match(moduleSrc, /Export CSV/);
  assert.match(moduleSrc, /<CsvImportModal/);
  assert.match(moduleSrc, /Import Opportunities \(\.revos-lead\)/);
  assert.match(moduleSrc, /Import \.revos-lead Archive/);

  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/components/LeadArchiveModal.tsx'),
    'utf8'
  );
  assert.match(modalSrc, /Import &amp; Restore/);
  assert.match(modalSrc, /Original ICP Campaign\(s\) Mapping/);
  assert.match(modalSrc, /Match Existing ICP/);
  assert.match(modalSrc, /Restore Original ICP/);
  assert.match(modalSrc, /<LeadQuotaExceededModal/);
});

test('Backend lead-qualification edge function enforces auth, ownership, 4-column + pipeline quota, trigger safety, and rollback', () => {
  const edgeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/lead-qualification/index.ts'),
    'utf8'
  );
  assert.match(edgeSrc, /if \(action === 'export-lead-archive'\)/);
  assert.match(edgeSrc, /if \(action === 'import-lead-archive'\)/);
  assert.match(edgeSrc, /if \(action === 'archive-remove-lead-archive'\)/);
  assert.match(edgeSrc, /verifyRevosAuthorizationChain\(supabase, callerUserId, 'lead_qualification'/);
  assert.match(edgeSrc, /assertOwnedMqlLead\(supabase, leadId, callerUserId, 'view'/);
  assert.match(edgeSrc, /assertOwnedMqlLead\(supabase, lid, callerUserId, 'delete'/);
  assert.match(edgeSrc, /uoam_can_insert_in_org/);
  assert.match(edgeSrc, /key: 'lead_column'/);
  assert.match(edgeSrc, /key: 'mql_column'/);
  assert.match(edgeSrc, /key: 'sql_column'/);
  assert.match(edgeSrc, /key: 'opp_column'/);
  assert.match(edgeSrc, /check_revos_quantity_quota/);
  assert.match(edgeSrc, /safeInitialStatus/);
  assert.match(edgeSrc, /is_opportunity: true/);
  assert.match(edgeSrc, /rollbackAllCreated/);
  assert.match(edgeSrc, /refresh_revos_engine_quantities_used/);
  assert.doesNotMatch(edgeSrc, /created_by:\s*authCheck\.email/);
  assert.doesNotMatch(edgeSrc, /promoted_by:\s*authCheck\.email/);
});

test('leadArchiveService intercepts "leadId is required" and missing edge function actions with direct client fallback', () => {
  const serviceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/services/leadArchiveService.ts'),
    'utf8'
  );
  assert.match(serviceSrc, /isEdgeFunctionMissingActionError/);
  assert.match(serviceSrc, /msg\.includes\('leadid is required'\)/);
  assert.match(serviceSrc, /exportLeadsDirectlyFromClient/);
  assert.match(serviceSrc, /importLeadArchiveDirectlyFromClient/);
  assert.match(serviceSrc, /archiveRemoveLeadsDirectlyFromClient/);
});

test('mql_leads client import avoids INSERT RETURNING * RLS snapshot failure and enforces full UOAM ownership', () => {
  const serviceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/leads/services/leadArchiveService.ts'),
    'utf8'
  );
  assert.match(serviceSrc, /returnMinimal:\s*true/);
  assert.match(serviceSrc, /generateClientUuid/);
  assert.match(serviceSrc, /from\('revos_profiles'\)/);
  assert.match(serviceSrc, /from\('organization_memberships'\)/);
  assert.match(serviceSrc, /'opportunity_promotions'[\s\S]*created_by:\s*userId/);

  const migrationSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261226_fix_mql_leads_insert_returning_rls.sql'),
    'utf8'
  );
  assert.match(migrationSrc, /CREATE OR REPLACE FUNCTION public\.uoam_can_access_mql_lead_row/);
  assert.match(migrationSrc, /CREATE POLICY "UOAM select mql_leads"/);
  assert.match(migrationSrc, /CREATE POLICY "UOAM update mql_leads"/);
  const fnBody = migrationSrc.slice(
    migrationSrc.indexOf('CREATE OR REPLACE FUNCTION public.uoam_can_access_mql_lead_row'),
    migrationSrc.indexOf('CREATE POLICY "UOAM select mql_leads"')
  );
  assert.doesNotMatch(fnBody, /FROM public\.mql_leads/);
});


