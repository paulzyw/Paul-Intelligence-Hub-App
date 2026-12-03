import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isCreatedOpportunitySource,
  isSyntheticShadowPipelineOpportunity,
  resolveOpportunitySourceCategory
} from '../src/apps/revos/pipeline/utils/sourceCategory.ts';

test('isCreatedOpportunitySource and resolveOpportunitySourceCategory prioritize direct-creation provenance over defaulted Inherited column values', () => {
  // Case 1: DB source column defaulted to 'Inherited', but source_system proves Direct Creation
  assert.equal(
    isCreatedOpportunitySource({
      opportunity: {
        pipeline_id: 'PIPE_DIRECT_123',
        source: 'Inherited',
        source_system: 'RevOS_Pipeline_Direct_Creation'
      }
    }),
    true
  );
  assert.equal(
    resolveOpportunitySourceCategory({
      opportunity: {
        pipeline_id: 'PIPE_DIRECT_123',
        source: 'Inherited',
        source_system: 'RevOS_Pipeline_Direct_Creation'
      }
    }),
    'Created'
  );

  // Case 2: metadata.creation_origin proves Direct Creation even when source is 'Inherited'
  assert.equal(
    resolveOpportunitySourceCategory({
      opportunity: {
        pipeline_id: 'PIPE_CUSTOM_456',
        source: 'Inherited',
        metadata: { creation_origin: 'RevOS_Pipeline_Direct_Creation' }
      }
    }),
    'Created'
  );

  // Case 3: Handover detail marks CREATED lifecycle even when opportunity.source is empty/Inherited
  assert.equal(
    resolveOpportunitySourceCategory({
      opportunity: {
        pipeline_id: 'PIPE_789',
        source: 'Inherited'
      },
      handoverDetail: {
        source_module: 'RevOS_Pipeline_Direct_Creation',
        handover_lifecycle_state: 'CREATED',
        framework_version: 'DIRECT_CREATION_v1.0'
      }
    }),
    'Created'
  );

  // Case 4: PIPE_DIRECT_ prefix with no upstream opportunity_id/lead_id identifies Created
  assert.equal(
    resolveOpportunitySourceCategory({
      opportunity: {
        pipeline_id: 'PIPE_DIRECT_999',
        source: 'Inherited',
        opportunity_id: null,
        lead_id: null
      }
    }),
    'Created'
  );

  // Case 5: Inherited opportunity from OQ/SQL resolves strictly to 'Inherited'
  assert.equal(
    isCreatedOpportunitySource({
      opportunity: {
        pipeline_id: 'PIPE_INHERITED_1',
        opportunity_id: 'OPP-001',
        lead_id: 'LEAD-001',
        source: 'Inherited',
        source_system: 'RevOS_Opportunity_Qualification'
      }
    }),
    false
  );
  assert.equal(
    resolveOpportunitySourceCategory({
      opportunity: {
        pipeline_id: 'PIPE_INHERITED_1',
        opportunity_id: 'OPP-001',
        lead_id: 'LEAD-001',
        source: 'Inherited',
        source_system: 'RevOS_Opportunity_Qualification'
      }
    }),
    'Inherited'
  );
});

test('PipelineDataService strictly separates Created creation-context hydration from Inherited upstream OQ/SQL retrieval', () => {
  const serviceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/services/PipelineDataService.ts'),
    'utf8'
  );

  // Handover sync never overwrites Created deals with Inherited OQ payload
  assert.ok(
    serviceSrc.includes("isCreatedOpportunitySource({ opportunity })") &&
      serviceSrc.includes("source: 'Created'") &&
      serviceSrc.includes("handover_lifecycle_state: 'CREATED'"),
    'getOrSyncOpportunityHandoverDetail protects Created opportunities from INHERITED overwrite'
  );

  // getPipelineFormData skips upstream OQ/SQL queries when isCreatedSource is true
  assert.ok(
    serviceSrc.includes('const needsUpstreamContext =') &&
      serviceSrc.includes('!isCreatedSource &&'),
    'getPipelineFormData gates upstream OQ/SQL database queries behind !isCreatedSource'
  );

  // Created deals hydrate from createdInitialCtx / initial_opportunity_context
  assert.ok(
    serviceSrc.includes('const createdInitialCtx: Record<string, any> = isCreatedSource') &&
      serviceSrc.includes('dbPipeRow as any)?.initial_context') &&
      serviceSrc.includes('resolvedHandover as any)?.initial_opportunity_context') &&
      serviceSrc.includes('const resolvedSource = resolveOpportunitySourceCategory({'),
    'getPipelineFormData hydrates Created deals from creation context tables'
  );

  // saveCreatedOpportunity keeps source: Created in retry fallbacks
  assert.ok(
    serviceSrc.includes("const retryCoreHandover = await supabase") &&
      serviceSrc.includes("source: 'Created'"),
    'saveCreatedOpportunity preserves source = Created even in schema fallback retry'
  );
});

test('OpportunityToPipeline workspace and PipelineForm branch cleanly between Created and Inherited', () => {
  const workspaceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/components/opportunity-to-pipeline.tsx'),
    'utf8'
  );
  const pipelineFormSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/components/PipelineForm.tsx'),
    'utf8'
  );
  const loaderSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/services/pipelinePortfolioLoader.ts'),
    'utf8'
  );

  assert.ok(
    workspaceSrc.includes('isCreatedOpportunitySource({ opportunity: opp, handoverDetail: handover })') &&
      workspaceSrc.includes('PipelineDataService.getInitialOpportunityContextSummaryStatus('),
    'OpportunityToPipeline uses authoritative source check and hydrates summary if handoverDetail reveals Created source'
  );

  assert.ok(
    pipelineFormSrc.includes('isCreatedOpportunitySource({ opportunity, handoverDetail })') &&
      pipelineFormSrc.includes('Retrieved from Pipeline Opportunity Creation form') &&
      pipelineFormSrc.includes('Creation Form Locked') &&
      pipelineFormSrc.includes('OQ Module Locked'),
    'PipelineForm adapts provenance helper copy cleanly for Created vs Inherited deals'
  );

  assert.ok(
    loaderSrc.includes('resolveOpportunitySourceCategory('),
    'pipelinePortfolioLoader uses authoritative Created vs Inherited classification'
  );
});

test('Backfill migration 20261202 repairs defaulted Inherited source on Created records while preserving strict RLS', () => {
  const sqlPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261202_fix_created_source_and_handover_owner.sql'
  );
  const sqlSrc = fs.readFileSync(sqlPath, 'utf8');

  assert.ok(
    sqlSrc.includes("UPDATE public.pipeline_opportunities") &&
      sqlSrc.includes("SET source = 'Created'") &&
      sqlSrc.includes("UPDATE public.pipeline_opportunity_handover_details") &&
      sqlSrc.includes("UPDATE public.pipeline_form_records") &&
      sqlSrc.includes('REVOKE ALL ON TABLE public.pipeline_opportunities FROM anon;') &&
      sqlSrc.includes('REVOKE ALL ON TABLE public.pipeline_opportunity_handover_details FROM anon;') &&
      sqlSrc.includes('REVOKE ALL ON TABLE public.pipeline_form_records FROM anon;'),
    'Migration repairs Created source & created_by while revoking anon access per strict RLS'
  );
});

test('isSyntheticShadowPipelineOpportunity identifies synthetic shadow rows without misclassifying real Created or Inherited records', () => {
  // Synthetic shadow row from screenshot pattern: PIPE_PIPEDIRE_* pointing to PIPE_DIRECT_*
  assert.equal(
    isSyntheticShadowPipelineOpportunity({
      pipeline_id: 'PIPE_PIPEDIRE_1770000000000',
      opportunity_id: 'PIPE_DIRECT_amd_123',
      lead_id: 'PIPE_DIRECT_amd_123',
      customer_name: 'Enterprise Customer',
      opportunity_name: 'Enterprise Customer Opportunity',
      deal_value: 150000,
      source: 'Inherited',
      source_system: 'RevOS_Opportunity_Qualification'
    }),
    true
  );

  // Real Created opportunity must never be flagged even if source column was defaulted
  assert.equal(
    isSyntheticShadowPipelineOpportunity({
      pipeline_id: 'PIPE_DIRECT_amd_123',
      opportunity_id: null,
      lead_id: null,
      customer_name: 'AMD Petrochemical',
      opportunity_name: 'AMD Enterprise Deal',
      source: 'Created',
      source_system: 'RevOS_Pipeline_Direct_Creation'
    }),
    false
  );

  // Real Inherited opportunity with UUID opportunity_id must never be flagged
  assert.equal(
    isSyntheticShadowPipelineOpportunity({
      pipeline_id: 'PIPE_26d27a7e_1770000000000',
      opportunity_id: '26d27a7e-1111-2222-3333-444455556666',
      lead_id: '98a11223-1111-2222-3333-444455556666',
      customer_name: 'Enterprise Customer',
      opportunity_name: 'Enterprise Customer Opportunity',
      source: 'Inherited',
      source_system: 'RevOS_Opportunity_Qualification'
    }),
    false
  );
});

test('PipelineDataService prioritizes exact pipeline_id match, rejects PIPE_* Step 4 fallthrough, and filters synthetic shadow rows', () => {
  const serviceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/services/PipelineDataService.ts'),
    'utf8'
  );
  const loaderSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/apps/revos/pipeline/services/pipelinePortfolioLoader.ts'),
    'utf8'
  );

  assert.ok(
    serviceSrc.includes(".eq('pipeline_id', primaryId)") &&
      serviceSrc.includes("if (exactPipeErr) {") &&
      serviceSrc.includes("isSyntheticShadowPipelineOpportunity(row)") &&
      serviceSrc.includes("if (primaryId.startsWith('PIPE_')) {") &&
      serviceSrc.includes("Upstream Opportunity or Lead record"),
    'executeGetOrCreatePipelineOpportunity prioritizes exact pipeline_id and prevents synthetic shadow row creation'
  );

  assert.ok(
    loaderSrc.includes("rawPipeList.filter((p) => !isSyntheticShadowPipelineOpportunity(p))") &&
      loaderSrc.includes("const candidateId = isCreatedRecord ? p.pipeline_id : p.opportunity_id || p.pipeline_id;"),
    'pipelinePortfolioLoader filters synthetic shadow rows and uses p.pipeline_id for Created deals'
  );
});

test('Cleanup migration 20261203 safely removes synthetic shadow rows while protecting real records and strict RLS', () => {
  const sqlPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261203_cleanup_synthetic_shadow_pipeline_rows.sql'
  );
  const sqlSrc = fs.readFileSync(sqlPath, 'utf8');

  assert.ok(
    sqlSrc.includes('DELETE FROM public.pipeline_opportunities AS po') &&
      sqlSrc.includes("COALESCE(po.source_system, '') <> 'RevOS_Pipeline_Direct_Creation'") &&
      sqlSrc.includes('FROM public.pipeline_assessments AS pa') &&
      sqlSrc.includes('FROM public.pipeline_evidence AS pe') &&
      sqlSrc.includes('REVOKE ALL ON TABLE public.pipeline_opportunities FROM anon;'),
    'Cleanup migration deletes synthetic shadow rows with Created/assessment/evidence safety guards and strict RLS'
  );
});

