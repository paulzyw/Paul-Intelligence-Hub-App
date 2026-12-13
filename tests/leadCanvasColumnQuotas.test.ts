import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getRevOSRoleDisplayLabel } from '../src/lib/roleLabels';

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('SQL migration 20261221_lead_canvas_column_quotas enforces peak-column metrics, 4 column gates, and dual pipeline gate', () => {
  const sql = readRepoFile('supabase/migrations/20261221_lead_canvas_column_quotas.sql');

  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.compute_revos_lead_canvas_column_counts/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.refresh_revos_engine_quantities_used/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.check_revos_quantity_quota/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.enforce_revos_entity_quantity_quota/);

  // Verifies all 4 column keys + dual opportunity/pipeline gate
  assert.match(sql, /'lead_column'/);
  assert.match(sql, /'mql_column'/);
  assert.match(sql, /'sql_column'/);
  assert.match(sql, /'opportunity_column'/);
  assert.match(sql, /'promote_to_opportunity'/);
  assert.match(sql, /PIPELINE_DEALS_QUOTA_EXCEEDED/);
  assert.match(sql, /max_count/);

  // Verifies all 6 entity tables handled inside enforce_revos_entity_quantity_quota + triggers wired
  assert.match(sql, /TG_TABLE_NAME = 'mql_leads'/);
  assert.match(sql, /ON public\.mql_qualification_results/);
  assert.match(sql, /ON public\.mql_sql_promotions/);
  assert.match(sql, /ON public\.sql_opportunity_promotions/);
  assert.match(sql, /TG_TABLE_NAME = 'pipeline_opportunities'/);
  assert.match(sql, /TG_TABLE_NAME = 'revos_gtmos_strategies'/);
});

test('Edge functions and frontend telemetry expose column counts and dual promote-sql-to-opportunity gate', () => {
  const authAdminSrc = readRepoFile('supabase/functions/revos-auth-admin/index.ts');
  assert.match(authAdminSrc, /action === ['"]check-quantity-quota['"]/);
  assert.match(authAdminSrc, /action === ['"]get-lead-canvas-column-counts['"]/);
  assert.match(authAdminSrc, /compute_revos_lead_canvas_column_counts/);

  const leadQualSrc = readRepoFile('supabase/functions/lead-qualification/index.ts');
  assert.match(leadQualSrc, /promote-sql-to-opportunity/);
  assert.match(leadQualSrc, /'opportunity_column'/);

  const usageSvcSrc = readRepoFile('src/apps/revos/dashboard/services/geminiUsageService.ts');
  assert.match(usageSvcSrc, /fetchLeadCanvasColumnCountsBackend/);
  assert.match(usageSvcSrc, /leadCanvasColumns\.max_count/);

  const monitorSrc = readRepoFile('src/apps/revos/dashboard/components/FloatingUsageMonitor.tsx');
  assert.match(monitorSrc, /Leads \(Peak Stage\)/);
  assert.match(monitorSrc, /L:\s*\$\{/);
});

test('Lead Canvas progression components enforce Cases a-e without silent quota swallowing or premature optimistic caches', () => {
  const promoSvc = readRepoFile('src/apps/revos/leads/services/promotionDataService.ts');
  assert.match(promoSvc, /QUANTITY_QUOTA_EXCEEDED\|PIPELINE_DEALS_QUOTA_EXCEEDED/);
  // Verify promoteLead checks Supabase BEFORE writing mql_promotion_date_ to localStorage
  const promoteLeadFn = promoSvc.slice(promoSvc.indexOf('static async promoteLead('), promoSvc.indexOf('static async unpromoteLead('));
  assert.ok(
    promoteLeadFn.indexOf("from('mql_sql_promotions')") < promoteLeadFn.indexOf('mql_promotion_date_'),
    'promoteLead must confirm Supabase write before persisting local cache'
  );

  // Case a: Lead Intake Column gates
  const mqlModule = readRepoFile('src/apps/revos/leads/MQLModule.tsx');
  assert.match(mqlModule, /fetchLeadCanvasColumnCountsBackend/);
  assert.match(mqlModule, /isLeadColumnFull/);
  assert.match(mqlModule, /<LeadQuotaExceededModal/);
  assert.match(mqlModule, /isLeadQuotaFull=\{isLeadColumnFull\}/);

  const campaignForm = readRepoFile('src/apps/revos/leads/components/CampaignForm.tsx');
  assert.match(campaignForm, /isLeadQuotaFull/);

  const csvModal = readRepoFile('src/apps/revos/leads/components/CsvImportModal.tsx');
  assert.match(csvModal, /<LeadQuotaExceededModal/);

  // Case b: MQL Column Sales Handover gate
  const mqlResult = readRepoFile('src/apps/revos/leads/components/MQL_QualificationResult.tsx');
  assert.match(mqlResult, /checkRevosQuantityQuotaBackend\('mql_column'/);
  assert.match(mqlResult, /isMqlColumnFull/);
  assert.match(mqlResult, /stage="mql"/);
  const handoverFn = mqlResult.slice(mqlResult.indexOf('handleConfirmHandover'), mqlResult.indexOf('handleUnlockHandover'));
  assert.ok(
    handoverFn.indexOf("from('mql_qualification_results')") < handoverFn.indexOf('setIsHandedOver(true)'),
    'handleConfirmHandover must persist to Supabase before setting isHandedOver(true)'
  );

  // Case c: SQL Column Promote to SQL gate
  const sqlResult = readRepoFile('src/apps/revos/leads/components/SQL_QualificationResult.tsx');
  assert.match(sqlResult, /checkRevosQuantityQuotaBackend\('sql_column'/);
  assert.match(sqlResult, /isSqlColumnFull/);
  assert.match(sqlResult, /stage="sql"/);

  const detailsPage = readRepoFile('src/apps/revos/leads/components/MQLToSQLDetailsPage.tsx');
  assert.match(detailsPage, /QUANTITY_QUOTA_EXCEEDED/);

  // Case d & e: Dual Opportunity Column + Pipeline Active Deals gate
  const oppResult = readRepoFile('src/apps/revos/leads/components/Opportunity_QualificaitonResult.tsx');
  assert.match(oppResult, /checkRevosQuantityQuotaBackend\('opportunity_column'/);
  assert.match(oppResult, /isOppColumnFull/);
  assert.match(oppResult, /isPipelineFull/);
  assert.match(oppResult, /PIPELINE_DEALS_QUOTA_EXCEEDED/);
  assert.match(oppResult, /<LeadQuotaExceededModal/);

  const sqlToOpp = readRepoFile('src/apps/revos/leads/components/SQLtoOpportunity.tsx');
  assert.match(sqlToOpp, /throw e;/);
});

test('Cross-engine quota banners and Elite role label remain intact', () => {
  assert.equal(getRevOSRoleDisplayLabel('super_paid_user'), 'Elite');

  const gtmos = readRepoFile('src/apps/revos/gtmos/GTMOSModule.tsx');
  assert.match(gtmos, /Upgrade to \$\{nextTier\}/);
  assert.match(gtmos, /\/product\/revos\/settings/);

  const oppForm = readRepoFile('src/apps/revos/pipeline/components/OpportunityCreationForm.tsx');
  assert.match(oppForm, /checkRevosQuantityQuotaBackend\(\s*'pipeline_opportunities_quantity'/);
  assert.match(oppForm, /Closed Won/);

  const toast = readRepoFile('src/apps/revos/components/GeminiQuotaNoticeToast.tsx');
  assert.match(toast, /resolveNextAiTierLabel/);
  assert.match(toast, /\/product\/revos\/settings/);
});
