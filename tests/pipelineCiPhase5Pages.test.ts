import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveAssessmentCiState,
  resolveRecordCiAttribution
} from '../src/apps/revos/pipeline/components/ci/ciAttribution';
import {
  extractCiEvidenceHygieneAudit,
  formatCiConfidenceLabel,
  resolveCiProfileDimension
} from '../src/apps/revos/pipeline/components/ci/ciStyles';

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
  assert.ok(comparison.includes('Company Weights:'));
  assert.ok(comparison.includes('Solution Weights:'));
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
  assert.ok(winStrategy.includes('Executive Win Thesis'));
  assert.ok(winStrategy.includes('Prioritized Execution Playbook'));
  assert.ok(winStrategy.includes('Competitive Analysis Readiness Summary'));
  assert.ok(winStrategy.includes('CiCompetitiveSwotPanel'));
  assert.ok(winStrategy.includes('competitive_positioning_breakdown'));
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

test('CI Competitor Profiles tab aligns with CI-P02 nested 10D profile & CI-P03 evidence hygiene audit contracts', () => {
  // Confidence formatting must distinguish 1-5 scale from 0-1 decimals
  assert.equal(formatCiConfidenceLabel(1), '1/5');
  assert.equal(formatCiConfidenceLabel(3), '3/5');
  assert.equal(formatCiConfidenceLabel(5), '5/5');
  assert.equal(formatCiConfidenceLabel(0.75), '75%');
  assert.equal(formatCiConfidenceLabel(null), null);

  // Nested backend CI-P02 structure under profile_dimensions
  const nestedProfile = {
    competitor_overview: 'Established legacy vendor with strong incumbent ties.',
    intelligence_completeness: 'Partial',
    overall_confidence: 3,
    profile_dimensions: {
      company_positioning: {
        summary: 'Strong enterprise brand presence.',
        supported_findings: ['Active in Fortune 500 banking'],
        evidence_references: ['ev-1'],
        evidence_classification: 'Customer Confirmed',
        confidence: 4,
        information_gaps: ['Regional channel coverage']
      }
    }
  };
  const resolvedNested = resolveCiProfileDimension(nestedProfile, 'company_positioning');
  assert.equal(resolvedNested.summary, 'Strong enterprise brand presence.');
  assert.deepEqual(resolvedNested.supportedFindings, ['Active in Fortune 500 banking']);
  assert.deepEqual(resolvedNested.evidenceReferences, ['ev-1']);
  assert.equal(resolvedNested.evidenceClassification, 'Customer Confirmed');
  assert.equal(resolvedNested.confidenceLabel, '4/5');
  assert.deepEqual(resolvedNested.informationGaps, ['Regional channel coverage']);

  // Legacy flat structure still supported
  const legacyProfile = {
    products_solutions: {
      summary: 'Broad suite coverage.',
      strengths: ['Integrated ERP'],
      unknown_gaps: ['API latency'],
      confidence: 0.8
    }
  };
  const resolvedLegacy = resolveCiProfileDimension(legacyProfile, 'products_solutions');
  assert.equal(resolvedLegacy.summary, 'Broad suite coverage.');
  assert.deepEqual(resolvedLegacy.strengths, ['Integrated ERP']);
  assert.deepEqual(resolvedLegacy.informationGaps, ['API latency']);
  assert.equal(resolvedLegacy.confidenceLabel, '80%');

  // Persisted CI-P03 evidence hygiene audit inside metadata.ai_hygiene_audit
  assert.equal(extractCiEvidenceHygieneAudit({}), null);
  const audit = extractCiEvidenceHygieneAudit({
    ai_hygiene_audit: {
      recommended_tier: 'E2',
      credibility_assessment: 4,
      contradiction_risk: 'Low — corroborated by procurement note.',
      validation_next_step: 'Confirm renewal date directly with CFO.',
      evaluated_at: '2026-12-30T01:00:00Z'
    }
  });
  assert.ok(audit);
  assert.equal(audit.recommended_tier, 'E2');
  assert.equal(audit.credibility_assessment, 4);
  assert.equal(audit.contradiction_risk, 'Low — corroborated by procurement note.');
  assert.equal(audit.validation_next_step, 'Confirm renewal date directly with CFO.');

  // Verify UI wiring in CiProfilesTab & CompetitiveIntelligenceSection
  const profiles = read('src/apps/revos/pipeline/components/ci/CiProfilesTab.tsx');
  assert.ok(profiles.includes('resolveCiProfileDimension'));
  assert.ok(profiles.includes('extractCiEvidenceHygieneAudit'));
  assert.ok(profiles.includes('Profile Synthesis Overview'));
  assert.ok(profiles.includes('AI Evidence Hygiene Audit'));

  const section = read('src/apps/revos/pipeline/components/ci/CompetitiveIntelligenceSection.tsx');
  assert.ok(section.includes('evidenceEvaluation={evidenceEvaluation}'));
  assert.ok(section.includes('ledger_hygiene_summary'));
});

test('CI & Battlecard 6-item regression checks (badge, timeout, portals, PA gate, sync refresh, CI-P07 strategy)', () => {
  // Item 1: Folded badge displays green "On" when active, "Off" when inactive
  const section = read('src/apps/revos/pipeline/components/ci/CompetitiveIntelligenceSection.tsx');
  assert.ok(section.includes("'On' : 'Off'"));
  assert.ok(!section.includes("'Active' : 'Off'"));

  // Item 2: AI Scoring Assist avoids signal abort via larger timeout, slim payload, and disableThinking
  const edgeFn = read('supabase/functions/pipeline-assessment/index.ts');
  assert.ok(edgeFn.includes('disableThinking: true'));
  assert.ok(edgeFn.includes('timeoutMs: 52000'));
  assert.ok(edgeFn.includes('AI analysis timed out after'));

  // Item 3: Battlecards & CI deactivation modals portal to document.body with high z-index and Escape close
  const battlecards = read('src/apps/revos/pipeline/components/ci/CiBattlecardsTab.tsx');
  assert.ok(battlecards.includes('createPortal'));
  assert.ok(battlecards.includes('z-[99999]'));
  assert.ok(battlecards.includes("e.key === 'Escape'"));
  assert.ok(section.includes('createPortal'));
  assert.ok(section.includes('z-[99999]'));

  // Item 4: PA Integration Gate handles both eligible/reason and included/exclusion_reason aliases
  const winStrategy = read('src/apps/revos/pipeline/components/ci/CiWinStrategyTab.tsx');
  assert.ok(winStrategy.includes('eligibility?.eligible ?? eligibility?.included'));
  assert.ok(winStrategy.includes('eligibility?.reason || eligibility?.exclusion_reason'));
  assert.ok(winStrategy.includes('Requires Update'));
  assert.ok(edgeFn.includes('eligible: false'));
  assert.ok(edgeFn.includes('eligible: true'));

  // Item 5: Sync Actions to Pipeline checks insertErr, surfaces synced list, and triggers workspace refresh
  assert.ok(edgeFn.includes('error: insertErr'));
  assert.ok(section.includes('onActionsSynced'));
  assert.ok(winStrategy.includes('lastSyncedActions'));
  const oppToPipeline = read('src/apps/revos/pipeline/components/opportunity-to-pipeline.tsx');
  assert.ok(oppToPipeline.includes('ciActionsSyncTick'));
  assert.ok(oppToPipeline.includes('refreshActionsTick={ciActionsSyncTick}'));
  const workspace = read('src/apps/revos/pipeline/components/PipelineIntelligenceWorkspace.tsx');
  assert.ok(workspace.includes('refreshActionsTick'));

  // Item 6: Win Strategy renders canonical CI-P07 fields
  assert.ok(winStrategy.includes('competitive_win_strategy_summary'));
  assert.ok(winStrategy.includes('competitive_situation'));
  assert.ok(winStrategy.includes('primary_competitive_threat'));
  assert.ok(winStrategy.includes('recommended_sales_actions'));
});

test('CI folded header hydrates workspace activation state immediately on open without waiting for unfold', () => {
  const section = read('src/apps/revos/pipeline/components/ci/CompetitiveIntelligenceSection.tsx');
  assert.ok(section.includes('void loadWorkspace({ background: !expanded });'));
  assert.ok(section.includes('activePipelineIdRef.current !== targetPipelineId'));
  // Ensure workspace hydration is not blocked by !expanded, while FUIM VIEW tracking remains gated on expanded
  assert.ok(!section.includes('// Lazy load only when unfolded'));
});
