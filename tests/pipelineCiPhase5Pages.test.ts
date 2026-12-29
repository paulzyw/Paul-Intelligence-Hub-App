import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveAssessmentCiState,
  resolveRecordCiAttribution
} from '../src/apps/revos/pipeline/components/ci/ciAttribution';

const read = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');

test('WP5 Page 1-5 scrollbar, matrix, framing, staleness, and print/copy contracts', () => {
  const landscape = read('src/apps/revos/pipeline/components/ci/CiLandscapeTab.tsx');
  assert.ok(landscape.includes('Threat Priority Matrix (Likelihood × Impact)'));
  assert.ok(landscape.includes('Confirmed Competitors'));
  assert.ok(landscape.includes('onToggleConfirmCompetitor'));

  const profiles = read('src/apps/revos/pipeline/components/ci/CiProfilesTab.tsx');
  assert.ok(profiles.includes('custom-scrollbar-vertical'));
  assert.ok(profiles.includes('onToggleCustomerConfirmed'));
  assert.ok(profiles.includes('Evidence Ledger (E1–E5 Metadata)'));

  const comparison = read('src/apps/revos/pipeline/components/ci/CiComparisonTab.tsx');
  assert.ok(comparison.includes('Weights Total:'));
  assert.ok(comparison.includes('bg-accent'));
  assert.ok(comparison.includes('custom-scrollbar-horizontal-neutral'));
  assert.ok(comparison.includes('Top Dimension Advantages'));
  assert.ok(comparison.includes('Key Competitive Gaps'));
  assert.ok(comparison.includes('Approve Scores'));

  const battlecards = read('src/apps/revos/pipeline/components/ci/CiBattlecardsTab.tsx');
  assert.ok(battlecards.includes('Requires Update — Underlying Intelligence Changed'));
  assert.ok(battlecards.includes('Overwrite saved user edits'));
  assert.ok(battlecards.includes('window.print()'));
  assert.ok(battlecards.includes('navigator.clipboard.writeText'));
  assert.ok(battlecards.includes('Proof Points &amp; Evidence Links'));
  assert.ok(!battlecards.includes('window.confirm'));
  assert.ok(!battlecards.includes('window.open'));

  const winStrategy = read('src/apps/revos/pipeline/components/ci/CiWinStrategyTab.tsx');
  assert.ok(winStrategy.includes('Win Strategy Requires Update'));
  assert.ok(winStrategy.includes('Consolidated Multi-Competitor Win Thesis'));
  assert.ok(winStrategy.includes('Buyer-Priority & Stakeholder Counter-Strategy'));
  assert.ok(winStrategy.includes('Concrete Next Actions'));
  assert.ok(winStrategy.includes('custom-scrollbar-vertical'));
});

test('WP5 Downstream CI provenance keeps historical non-CI assessments visually clean', () => {
  const nonCiState = resolveAssessmentCiState({
    assessment_id: 'A1',
    pipeline_id: 'P1',
    assessment_sequence: 1,
    assessment_status: 'COMPLETED',
    trigger_type: 'INITIAL_ASSESSMENT',
    base_winability: 70,
    risk_adjusted_winability: 65,
    pipeline_health: 'HEALTHY',
    assessment_confidence: 80,
    configuration_version: '1',
    evidence_kb_version: '1',
    rules_version: '1',
    reasoning_prompt_version: '1',
    model_identifier: 'gemini',
    reasoning_mode: 'standard',
    ci_used: false
  });
  assert.equal(nonCiState.ciActive, false);
  assert.equal(nonCiState.badgeLabel, null);
  assert.equal(resolveRecordCiAttribution({ source_attribution: 'PA Evidence' }, false), null);

  const ciOnlyState = resolveAssessmentCiState({
    assessment_id: 'A2',
    pipeline_id: 'P1',
    assessment_sequence: 2,
    assessment_status: 'COMPLETED',
    trigger_type: 'REASSESSMENT',
    base_winability: 70,
    risk_adjusted_winability: 66,
    pipeline_health: 'HEALTHY',
    assessment_confidence: 82,
    configuration_version: '1',
    evidence_kb_version: '1',
    rules_version: '1',
    reasoning_prompt_version: '1',
    model_identifier: 'gemini',
    reasoning_mode: 'competitive_enhanced',
    competitive_intelligence_used: true,
    ci_snapshot_id: 'snap-12345678-abcd',
    ci_provenance: {
      ci_used: true,
      prompt_module_version: 'PA-CI-INTEGRATION-01@v1',
      workspace_status: 'Ready'
    }
  });
  assert.equal(ciOnlyState.ciActive, true);
  assert.equal(ciOnlyState.badgeLabel, 'CI Enhanced');
  assert.equal(ciOnlyState.snapshotId, 'snap-12345678-abcd');
  assert.equal(
    resolveRecordCiAttribution({ source_attribution: 'Competitive Intelligence' }, true),
    'Competitive Intelligence'
  );

  const combinedState = resolveAssessmentCiState({
    assessment_id: 'A3',
    pipeline_id: 'P1',
    assessment_sequence: 3,
    assessment_status: 'COMPLETED',
    trigger_type: 'REASSESSMENT',
    base_winability: 70,
    risk_adjusted_winability: 68,
    pipeline_health: 'HEALTHY',
    assessment_confidence: 85,
    configuration_version: '1',
    evidence_kb_version: '1',
    rules_version: '1',
    reasoning_prompt_version: '1',
    model_identifier: 'gemini',
    reasoning_mode: 'bci_and_competitive_enhanced',
    business_case_used: true,
    ci_used: true
  });
  assert.equal(combinedState.ciActive, true);
  assert.equal(combinedState.isCombinedWithBci, true);
  assert.equal(combinedState.badgeLabel, 'BCI + CI Enhanced');

  // Ensure downstream components mount CI provenance helpers
  const workspace = read('src/apps/revos/pipeline/components/PipelineIntelligenceWorkspace.tsx');
  assert.ok(workspace.includes('CiProvenanceBadge'));
  assert.ok(workspace.includes('ciState={ciState}'));

  const wsView = read('src/apps/revos/pipeline/components/WinningStrategyView.tsx');
  assert.ok(wsView.includes('CiProvenanceBadge'));
  assert.ok(wsView.includes('CiSourceAttributionChip'));

  const swot = read('src/apps/revos/pipeline/components/SWOTIntelligenceBoard.tsx');
  assert.ok(swot.includes('CiSourceAttributionChip'));

  const tows = read('src/apps/revos/pipeline/components/TOWSStrategyCanvas.tsx');
  assert.ok(tows.includes('CiSourceAttributionChip'));
});
