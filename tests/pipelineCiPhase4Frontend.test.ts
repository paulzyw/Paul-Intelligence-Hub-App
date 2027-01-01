import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');

test('WP4 pipeline.ts exposes 4 orthogonal reasoning modes and CI provenance/entity types', () => {
  const src = read('src/apps/revos/types/pipeline.ts');

  for (const mode of [
    "'standard'",
    "'business_case_enhanced'",
    "'competitive_enhanced'",
    "'bci_and_competitive_enhanced'"
  ]) {
    assert.ok(src.includes(mode), `Missing PipelineReasoningMode member: ${mode}`);
  }

  for (const typeName of [
    'CiWorkspaceRecord',
    'CiCompetitorRecord',
    'CiEvidenceRecord',
    'CiComparisonCriterionRecord',
    'CiComparisonScoreRecord',
    'CiBattlecardRecord',
    'CiWinStrategyRecord',
    'CiSnapshotRecord',
    'CiProvenanceSummary',
    'CiComparisonSummary',
    'CiGetWorkspaceResponse'
  ]) {
    assert.ok(src.includes(`export interface ${typeName}`), `Missing interface: ${typeName}`);
  }

  for (const field of [
    'ci_used?: boolean',
    'competitive_intelligence_used?: boolean',
    'ci_snapshot_id?: string | null',
    'ci_provenance?: CiProvenanceSummary | null'
  ]) {
    assert.ok(src.includes(field), `Missing PipelineAssessment CI field: ${field}`);
  }

  for (const cls of [
    'Direct Competitor',
    'Indirect / Substitute Solution',
    'Incumbent Vendor',
    'Status Quo / No Decision',
    'Internal / Build-in-House Alternative',
    'Emerging / Disruptive Entrant'
  ]) {
    assert.ok(src.includes(cls), `Missing competitor classification: ${cls}`);
  }
});

test('WP4 CompetitiveIntelligenceService wraps all 16 ci-* actions with assertOwnedPipeline', () => {
  const src = read('src/apps/revos/pipeline/services/CompetitiveIntelligenceService.ts');

  assert.ok(src.includes('public static async assertOwnedPipeline'));
  assert.ok(src.includes('await this.assertOwnedPipeline(pipelineId, accessMode)'));
  assert.ok(src.includes('resolveAuthenticatedRevOSUserId'));
  assert.ok(src.includes('getActiveRevOSOrganizationId'));
  assert.ok(src.includes('PipelineDataService.canAccessPipelineRecord'));

  const expectedActions = [
    'ci-get-workspace',
    'ci-toggle-activation',
    'ci-save-competitor',
    'ci-delete-competitor',
    'ci-save-evidence',
    'ci-delete-evidence',
    'ci-save-comparison',
    'ci-approve-artifact',
    'ci-discover-landscape',
    'ci-synthesize-profile',
    'ci-evaluate-evidence',
    'ci-score-comparison',
    'ci-generate-battlecard',
    'ci-refresh-stale-battlecards',
    'ci-generate-win-strategy',
    'ci-sync-pa-integration'
  ];

  for (const action of expectedActions) {
    assert.ok(src.includes(`'${action}'`), `Missing Edge Function action wrapper: ${action}`);
  }
});

test('WP4 opportunity-to-pipeline mounts CompetitiveIntelligenceSection strictly between BCI and PipelineForm', () => {
  const src = read('src/apps/revos/pipeline/components/opportunity-to-pipeline.tsx');

  const bciIdx = src.indexOf('<BusinessCaseIntelligenceSection');
  const ciIdx = src.indexOf('<CompetitiveIntelligenceSection');
  const formIdx = src.indexOf('<PipelineForm');

  assert.ok(bciIdx !== -1, 'BusinessCaseIntelligenceSection missing');
  assert.ok(ciIdx !== -1, 'CompetitiveIntelligenceSection missing');
  assert.ok(formIdx !== -1, 'PipelineForm missing');
  assert.ok(
    bciIdx < ciIdx && ciIdx < formIdx,
    'CompetitiveIntelligenceSection must be positioned strictly between BusinessCaseIntelligenceSection and PipelineForm'
  );
});

test('WP4 CompetitiveIntelligenceSection satisfies shell, gating, modal, scrollbar, and 5-tab contracts', () => {
  const shell = read('src/apps/revos/pipeline/components/ci/CompetitiveIntelligenceSection.tsx');
  const bcTab = read('src/apps/revos/pipeline/components/ci/CiBattlecardsTab.tsx');

  // Default collapsed/folded
  assert.ok(shell.includes('const [expanded, setExpanded] = useState(false);'));
  // Paid+ gate via useFeatureAccess('PIPE-007' / CI_FEATURE_ID)
  assert.ok(shell.includes('useFeatureAccess(CI_FEATURE_ID)'));
  // Exact activation label
  assert.ok(shell.includes('Use Competitive Intelligence for this opportunity'));
  // Custom deactivation confirmation modal (no window.confirm / window.alert)
  assert.ok(shell.includes('Deactivate Competitive Intelligence?'));
  assert.ok(shell.includes('preserved safely'));
  assert.ok(shell.includes('excluded from future Pipeline Assessment AI reasoning runs'));
  assert.ok(!shell.includes('window.confirm'));
  assert.ok(!shell.includes('window.alert'));
  // Single horizontal nav bar with neutral scrollbar class
  assert.ok(shell.includes('custom-scrollbar-horizontal-neutral'));
  // All 6 tab labels with 'Our Company & Solution' strictly before 'Competitive Landscape'
  for (const label of [
    'Our Company & Solution',
    'Competitive Landscape',
    'Competitor Profiles',
    'Competitive Comparison',
    'Battlecards',
    'Competitive Win Strategy'
  ]) {
    assert.ok(shell.includes(label), `Missing CI tab label: ${label}`);
  }
  const ourProfilesTabIdx = shell.indexOf("label: 'Our Company & Solution'");
  const landscapeTabIdx = shell.indexOf("label: 'Competitive Landscape'");
  assert.ok(
    ourProfilesTabIdx !== -1 && landscapeTabIdx !== -1 && ourProfilesTabIdx < landscapeTabIdx,
    'Our Company & Solution tab must appear strictly before Competitive Landscape'
  );
  // Competitive Landscape tab must not render Our Company/Solution profiles
  const landscapeTab = read('src/apps/revos/pipeline/components/ci/CiLandscapeTab.tsx');
  assert.ok(!landscapeTab.includes('CiOurProfilesPanel'), 'CiLandscapeTab must not import or render CiOurProfilesPanel');
  // Our Company/Solution panel exposes editable dimension inputs, clear action, and forwards profile_dimensions
  const ourPanel = read('src/apps/revos/pipeline/components/ci/CiOurProfilesPanel.tsx');
  assert.ok(ourPanel.includes('profile_dimensions'), 'CiOurProfilesPanel must send profile_dimensions in save/autofill payloads');
  assert.ok(ourPanel.includes('Clear'), 'CiOurProfilesPanel must provide a Clear control per dimension');
  assert.ok(ourPanel.includes('AI Filled (Protected)'), 'CiOurProfilesPanel must indicate protected AI-filled dimensions');
  // VE 12-sector / 80-segment cascading taxonomy dropdowns & Solution Category rename
  assert.ok(ourPanel.includes('customer-business-segment.json'), 'CiOurProfilesPanel must load VE customer-business-segment taxonomy');
  assert.ok(!ourPanel.includes('Solution Category (VE Taxonomy)'), 'Label must be renamed to Solution Category');
  assert.ok(ourPanel.includes('Select Target Industry first…'), 'Customer Segment dropdown must require Target Industry first');
  assert.ok(ourPanel.includes('custom-scrollbar-vertical rounded-xl border border-border'), 'Taxonomy dropdown listboxes must apply Primary Scrolling Bar style');
  assert.ok(ourPanel.includes('ci-solution-category-dropdown'));
  assert.ok(ourPanel.includes('ci-target-industry-dropdown'));
  assert.ok(ourPanel.includes('ci-customer-segment-dropdown'));
  // Status summary badges on folded header
  assert.ok(shell.includes('Needs Update'));
  assert.ok(shell.includes('Battlecard'));
  // Special framing panels in Battlecards
  assert.ok(bcTab.includes('Cost of Inaction Framing'));
  assert.ok(bcTab.includes('Build vs. Buy Framing'));
});
